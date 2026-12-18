import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import type { LogEvent } from '../src/engine/types.ts'
import { closeAt, notices, view, type Act } from '../src/ui/game/beats.ts'
import { pickMoment } from '../src/ui/game/idle.ts'
import { instNote, turnsWord } from '../src/ui/game/inst.ts'
import { seamless, setMusic, sfxAllowed, sfxFiles, VARIANTS, type Sfx } from '../src/ui/game/sfx.ts'

const content = loadContent()

describe('Звуки стола (Август, 17.12)', () => {
  it('у каждого звука есть записи в public/sfx; лицензии CC0 описаны рядом', () => {
    for (const k of Object.keys(VARIANTS) as Sfx[]) for (const f of sfxFiles(k)) expect(existsSync(`public/sfx/${f}.mp3`), f).toBe(true)
    expect(existsSync('public/sfx/market.mp3')).toBe(true)
    expect(sfxFiles('page')).toEqual(['page-1', 'page-2', 'page-3', 'page-4'])
    expect(sfxFiles('lamp')).toEqual(['lamp'])
    const lic = readFileSync('public/sfx/LICENSES.md', 'utf8')
    expect(lic).toMatch(/CC0 1\.0/)
    expect(lic).toMatch(/Kenney/)
    expect(lic).toMatch(/Ben Burnes/)
  })

  it('пока играет радио или пластинка — звуки молчат', () => {
    expect(sfxAllowed()).toBe(true)
    setMusic('radio', true)
    expect(sfxAllowed()).toBe(false)
    setMusic('radio', false)
    setMusic('vinyl', true)
    expect(sfxAllowed()).toBe(false)
    setMusic('vinyl', false)
    expect(sfxAllowed()).toBe(true)
  })

  it('петля гомона: тишина кодера срезана, хвост вплетён в начало — шва нет', () => {
    const body = Float32Array.from({ length: 1000 }, (_, i) => 0.5 * Math.cos((2 * Math.PI * i) / 50))
    const padded = new Float32Array(30 + body.length + 20)
    padded.set(body, 30)
    const [out] = seamless([padded], 1000)
    expect(out.length).toBe(750) // сшивка — четверть, не больше 0,3 с
    expect(out[0]).toBeCloseTo(body[750], 5) // начало петли — прямое продолжение её конца
    const step = Math.max(...Array.from(out.slice(1), (x, i) => Math.abs(x - out[i])))
    expect(Math.abs(out[0] - out[out.length - 1])).toBeLessThanOrEqual(step + 1e-6)
  })
})

describe('Карточка тюрьмы, психбольницы, кабалы (17.12)', () => {
  const human = (seat: number | undefined) => seat === 0
  const log: LogEvent[] = [
    { t: 'ход', p: 0, round: 1 },
    { t: 'карта', p: 0, id: 'страна.10', title: 'Облава', deck: 'страна' },
    { t: 'институт', p: 0, kind: 'тюрьма', how: 'вход', turns: 3 },
    { t: 'текст', p: 0, text: 'обыск: чисто' },
    { t: 'ход', p: 1, round: 1 },
    { t: 'институт', p: 1, kind: 'психбольница', how: 'вход', turns: 2 },
    { t: 'ход', p: 0, round: 2 },
    { t: 'институт', p: 0, kind: 'тюрьма', how: 'выход' },
    { t: 'предмет', p: 0, name: 'Судимость', how: 'получен' },
    { t: 'ход', p: 1, round: 2 },
  ]
  const base = { log, human, acks: new Set<number>(), acts: [] as Act[], items: content.items }

  it('попал в тюрьму картой — карточка ложится, когда карту убрали; ИИ — только в журнале; выход — своя карточка', () => {
    const v = view({ ...base, seen: 0 })
    expect(v.card).toMatchObject({ at: 1, end: 4 })
    const afterCard = closeAt(log, 1, 4, human)
    expect(afterCard).toBe(2)
    const n = view({ ...base, seen: afterCard }).notice!
    expect(n).toMatchObject({ kind: 'институт', at: 2, end: 4, ids: [2, 3], inst: { place: 'тюрьма', how: 'вход', turns: 3 } })
    expect(closeAt(log, n.at, n.end, human)).toBe(4)
    const out = view({ ...base, seen: 4 }).notice!
    expect(out).toMatchObject({ at: 7, ids: [7, 8], inst: { place: 'тюрьма', how: 'выход' } })
    expect(notices({ ...base, seen: 0 }).filter((x) => x.kind === 'институт').map((x) => x.who)).toEqual([0, 0])
  })

  it('слова карточки — в роде героя, срок словами', () => {
    expect([1, 3, 5, 11, 22, 14].map(turnsWord)).toEqual(['1 ход', '3 хода', '5 ходов', '11 ходов', '22 хода', '14 ходов'])
    const her = instNote('тюрьма', 'вход', true, 3)
    expect(her.stamp).toEqual(['Взята', 'под стражу'])
    expect(her.text).toMatch(/Срок — 3 хода\./)
    expect(instNote('тюрьма', 'выход', false).stamp).toEqual(['Освобождён'])
    expect(instNote('психбольница', 'выход', true).stamp).toEqual(['Выписана'])
    expect(instNote('кабала', 'выход', false)).toMatchObject({ title: 'Из кабалы', stamp: ['Отпущен'] })
  })
})

describe('Простой игрока (17.12)', () => {
  it('на столе не повторяется одно и то же подряд; лампа выключена — только затяжка и глоток', () => {
    const rands = Array.from({ length: 50 }, (_, i) => i / 50)
    for (const r of rands) expect(pickMoment(() => r, 'lamp', true)).not.toBe('lamp')
    for (const r of rands) expect(['drag', 'sip']).toContain(pickMoment(() => r, undefined, false))
    expect(new Set(rands.map((r) => pickMoment(() => r, undefined, true)))).toEqual(new Set(['lamp', 'drag', 'sip']))
  })
})
