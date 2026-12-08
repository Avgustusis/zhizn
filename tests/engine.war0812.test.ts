import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { aiAnswer } from '../src/engine/ai/index.ts'
import { Engine } from '../src/engine/engine.ts'
import { sideOf } from '../src/engine/war.ts'
import type { GameState, Player } from '../src/engine/types.ts'
import { frontCell, isFrontOrder, sealRing, trayOf } from '../src/ui/game/tray.ts'

const content = loadContent()
const human = (e: Engine, seat: number) => !e.state.config.seats[seat]?.ai
const ai = (e: Engine) => e.answer(aiAnswer(e.g, e.pending!, e.state.config.seats[e.pending!.player]?.ai ?? 'normal'))

/** Пролог режима «Война», как на экране: всё до первого вопроса человеку в Молодости — ИИ. */
function prologue(e: Engine): void {
  for (let i = 0; i < 60000 && e.pending; i++) {
    const r = e.pending
    if (human(e, r.player) && e.state.players[r.player].seg >= 2) return
    ai(e)
  }
}

function warGame(seed = 7): Engine {
  const e = new Engine(content, { span: 'one', start: 'dice', seed, scenario: 'война', tapDice: true, seats: [{ name: 'Игрок' }, { name: 'ИИ', ai: 'normal' }] })
  prologue(e)
  for (let k = 0; k < 400 && e.pending && !e.pending.text.startsWith('Повестка'); k++) ai(e)
  return e
}

describe('Режим «Война» (Август, 08.12)', () => {
  it('детство и юность — за ИИ; в первый ход Молодости — повестка: страна воюет, герой — на фронт рядовым или офицером', () => {
    const e = warGame()
    const r = e.pending!
    expect(r.type).toBe('фронт')
    expect(r.text).toMatch(/^Повестка: .* воюет против /)
    expect(r.options.map((o) => o.id)).toEqual(['рядовым', 'офицером'])
    const p = e.state.players[0]
    expect(p.seg).toBe(2)
    e.answer('офицером')
    expect(p.inst?.kind).toBe('фронт')
    expect(p.items.some((h) => h.name === 'Офицерское звание')).toBe(true)
    const w = e.state.war!
    expect(w.over).toBeUndefined()
    expect(sideOf(w, p.country)).toBe(p.inst!.side)
    expect(e.state.log.some((ev) => ev.t === 'мир' && ev.kind === 'война' && ev.text.includes('метка «Фронта» на 0'))).toBe(true)
  })

  it('на фронте кости человека — касанием: атака d6, шаги d4, событие клетки d10; тактика — вопрос «фронт»', () => {
    const e = warGame()
    e.answer('рядовым')
    const sides = new Set<number>()
    let orders = 0
    for (let k = 0; k < 3000 && e.pending && orders < 6; k++) {
      const r = e.pending
      if (!human(e, r.player)) { ai(e); continue }
      if (isFrontOrder(r)) { orders++; e.answer('атака'); continue }
      if (r.type === 'бросок' && r.roll?.kind === 'кость') {
        expect(r.roll.what).toMatch(/^Фронт: /)
        sides.add(r.roll.dice[0])
        e.answer(String(r.roll.dice[0] === 6 ? 5 : 1)) // атака всегда удаётся, шаги и событие — 1
        continue
      }
      ai(e)
    }
    expect(orders).toBeGreaterThan(0)
    expect([...sides].sort((a, b) => a - b)).toEqual([4, 6, 10])
    // Заверенные броски записаны в журнал как брошенные человеком.
    expect(e.state.log.some((ev) => ev.t === 'бросок' && ev.why === 'событие фронта' && ev.tap)).toBe(true)
  })

  it('вне режима повестки нет: та же партия без scenario идёт обычной жизнью', () => {
    const e = new Engine(content, { span: 'one', start: 'dice', seed: 7, tapDice: true, seats: [{ name: 'Игрок' }, { name: 'ИИ', ai: 'normal' }] })
    prologue(e)
    for (let k = 0; k < 200 && e.pending; k++) { expect(e.pending.text.startsWith('Повестка: Игрок')).toBe(false); ai(e) }
  })
})

describe('Рынок молодости: кость бросает сам игрок (08.12)', () => {
  it('решение Рынка молодости — вопрос «бросок» одной костью D6; заверенная грань идёт в таблицу исходов', () => {
    const e = new Engine(content, { span: 'one', start: 'dice', seed: 11, tapDice: true, seats: [{ name: 'Игрок' }, { name: 'ИИ', ai: 'normal' }] })
    let asked = false
    for (let k = 0; k < 60000 && e.pending; k++) {
      const r = e.pending
      const youth = human(e, r.player) && r.type === 'действие' ? r.options.find((o) => o.id.startsWith('молодость-') && !o.off && o.id !== 'молодость-армия' && o.id !== 'молодость-заработки') : undefined
      if (youth) {
        e.answer(youth.id)
        // До кости могут быть вопросы самого действия (выбор класса и т. п.) — их решает ИИ.
        for (let j = 0; j < 20 && e.pending && e.pending.type !== 'бросок'; j++) ai(e)
        const q = e.pending!
        expect(q.type).toBe('бросок')
        expect(q.roll).toMatchObject({ kind: 'кость', dice: [6] })
        expect(q.roll!.what).toMatch(/^Рынок молодости: /)
        e.answer('5')
        const ev = [...e.state.log].reverse().find((x) => x.t === 'бросок' && x.why === 'рынок молодости')
        expect(ev).toMatchObject({ value: 5, tap: true })
        asked = true
        break
      }
      ai(e)
    }
    expect(asked).toBe(true)
  })
})

describe('На чём лежат кости и чья печать (08.12)', () => {
  const st = (mark: number, side: 0 | 1, front = true): { s: GameState; p: Player } => {
    const p = { seat: 0, inst: front ? { kind: 'фронт', war: 1, side, turn: 1 } : undefined } as unknown as Player
    const s = { war: { n: 1, mark }, players: [p] } as unknown as GameState
    return { s, p }
  }
  it('наступаем (+2 и дальше) — портсигар; на линии — банка; отступаем (−2 и ниже) — тарелка из гильзы; дома — нарды', () => {
    expect(trayOf(st(3, 0).s, st(3, 0).p)).toBe('портсигар')
    expect(trayOf(st(-3, 1).s, st(-3, 1).p)).toBe('портсигар') // вторая сторона читает трек с другого края
    expect(trayOf(st(1, 0).s, st(1, 0).p)).toBe('банка')
    expect(trayOf(st(-1, 0).s, st(-1, 0).p)).toBe('банка')
    expect(trayOf(st(-2, 0).s, st(-2, 0).p)).toBe('гильза')
    const home = st(0, 0, false)
    expect(trayOf(home.s, home.p)).toBe('нарды')
    expect(frontCell(home.s, home.p)).toBeUndefined()
    expect(sealRing('банка')[0]).toBe('ПОЛЕВАЯ ПОЧТА')
    expect(sealRing('нарды')[0]).toBe('БЮРО ПЕРЕПИСИ')
  })
})
