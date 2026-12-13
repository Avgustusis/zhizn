import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { Engine } from '../src/engine/engine.ts'
import { aiAnswer } from '../src/engine/ai/index.ts'
import type { LogEvent, Request } from '../src/engine/types.ts'
import { itemLook, placeArt, placeTitle, RACE_ART, stampLines, youthArt } from '../src/ui/game/art.ts'
import { ageOf, yearOf } from '../src/ui/game/content.ts'
import { askNow, firstBeat, notices, onTable, parsePart, view, type Act } from '../src/ui/game/beats.ts'

const content = loadContent()
const exists = (path: string) => existsSync(`public/art/${path}.webp`)

describe('Экран партии (5б): иллюстрации', () => {
  it('предметы — по порядку в своём виде; партнёр — пара картинок; «Верхи» и «Дно» — носители сведений; стигмы — штамп', () => {
    const look = (name: string, opts = {}) => itemLook(content.items, name, opts)
    expect(look('Сосед по лестнице')).toEqual({ img: 'acquaintances/Z01' })
    expect(look('Радиоприёмник «Общая волна»')).toEqual({ img: 'things/T01' })
    // Пять вещей сверены по картинкам (Август 07.12: у «Надела» было ружьё): каждая картинка вещей — ровно у одной вещи.
    expect(look('Надел на оттаявшей земле')).toEqual({ img: 'things/T17' })
    expect(look('Ружьё охотника')).toEqual({ img: 'things/T16' })
    const things = content.items.filter((i) => i.kind === 'вещь').map((i) => (look(i.name) as { img: string }).img)
    expect(new Set(things).size).toBe(things.length)
    expect(look('Семейные сбережения')).toEqual({ img: 'trumps/K01' })
    expect(look('Знакомый врач')).toEqual({ img: 'trumps/K02' })
    expect(look('Надёжный')).toEqual({ img: 'links/C01' })
    expect(look('Надёжный', { spouse: true })).toEqual({ img: 'links/C02' })
    expect(look('Тихий')).toEqual({ img: 'links/C13' })
    expect(look('Друг детства')).toEqual({ img: 'links/C25' })
    expect(look('Меценат')).toEqual({ img: 'links/C32' })
    expect(look('Присяга')).toEqual({ img: 'statuses/S03' })
    expect(look('Лицензия')).toEqual({ img: 'statuses/S11' })
    expect(look('Точка на рынке')).toEqual({ img: 'places/F01' })
    expect(look('Точка на рынке', { grown: true })).toEqual({ img: 'places/F02' })
    expect(look('Невольничий рынок')).toEqual({ img: 'places/F22' })
    expect('doc' in look('Компромат')).toBe(true)
    expect('doc' in look('Голодовка')).toBe(true)
    expect(look('Долг')).toEqual({ stamp: true })
  })

  it('у каждой картинки предмета, места, решения Рынка молодости и расы есть файл', () => {
    for (const it of content.items) {
      for (const opts of [{}, { spouse: true }, { grown: true }]) {
        const l = itemLook(content.items, it.name, opts)
        if ('img' in l) expect(exists(l.img), `${it.name}: ${l.img}`).toBe(true)
      }
    }
    for (const a of content.actions) {
      const p = placeArt(a.place)
      if (p) expect(exists(p), `${a.place}: ${p}`).toBe(true)
      if (a.id.startsWith('молодость-')) expect(youthArt(a.id) && exists(youthArt(a.id)!), a.id).toBe(true)
    }
    for (const code of Object.values(RACE_ART)) expect(exists(`races/${code}`), code).toBe(true)
  })
})

describe('Экран партии (5б): что показать сейчас', () => {
  const human = (seat: number | undefined) => seat === 0
  const card = (p: number, id = 'возраст.детство.10'): LogEvent => ({ t: 'карта', p, id, title: 'Переезд', deck: 'возраст.детство' })
  const check = (p: number, ok = true): LogEvent => ({ t: 'проверка', p, stat: 'Сила', dice: [3, 4, 5], kept: 12, value: 2, mod: 1, trump: 0, dc: 12, ok, adv: 0, parts: ['раса в моде +1'] })
  const log: LogEvent[] = [
    { t: 'ход', p: 0, round: 1 }, { t: 'бросок', p: 0, die: 6, value: 4, why: 'ход' }, { t: 'клетка', p: 0, seg: 'Детство', n: 5, type: 'возраст' },
    card(0), check(0), { t: 'текст', p: 0, text: 'обошлось' },
    { t: 'ход', p: 1, round: 1 }, card(1, 'отношения.55'), check(1),
    { t: 'ход', p: 0, round: 2 },
  ]
  const base = { log, human, acks: new Set<number>(), acts: [] as Act[], items: content.items }

  it('своя карта — листом до конца такта; бросок внутри такта — поверх; чужие карты и броски — только в журнале', () => {
    const v = view({ ...base, seen: 0 })
    expect(v.card).toMatchObject({ at: 3, end: 6 })
    expect(v.roll?.at).toBe(4)
    expect(view({ ...base, seen: 0, acks: new Set([4]) }).roll).toBeUndefined()
    // Карту закрыли: дальше только ход человека — ни карты ИИ, ни его броска.
    expect(view({ ...base, seen: 6 })).toEqual({})
  })

  it('вопрос показывается, когда на столе нет непрочитанного; вопрос карты — на её листе; общая карта — тоже листом', () => {
    const req = (type: Request['type'], cardId?: string): Request => ({ n: 1, player: 0, type, text: '?', options: [{ id: 'a', label: 'a' }], ...(cardId ? { card: cardId } : {}) })
    const v = view({ ...base, seen: 0, acks: new Set([1, 4]) })
    expect(askNow(v, req('карта', 'возраст.детство.10'))).toBe('card')
    expect(askNow(v, req('ход'))).toBeNull()
    expect(askNow({}, req('ход'))).toBe('bar')
    expect(askNow({}, req('действие'))).toBe('form')
    expect(askNow({}, req('карта', 'мир.03'))).toBe('card')
    expect(askNow(view({ ...base, seen: 0 }), req('карта', 'возраст.детство.10'))).toBeNull()
  })

  it('бросок хода — раньше карты: пока кость не заверена, ни карты, ни вопроса', () => {
    const v = view({ ...base, seen: 0 })
    expect(v.move).toMatchObject({ at: 1, ev: { value: 4 }, cell: { n: 5 } })
    expect(firstBeat(v)).toBe('move')
    expect(askNow(v, { n: 1, player: 0, type: 'карта', text: '?', options: [{ id: 'a', label: 'a' }], card: 'возраст.детство.10' })).toBeNull()
    const after = view({ ...base, seen: 0, acks: new Set([1]) })
    expect(after.move).toBeUndefined()
    expect(firstBeat(after)).toBe('card')
    // Чужой бросок хода не показывается.
    expect(view({ ...base, seen: 6 }).move).toBeUndefined()
  })

  it('на столе дело того, чей лист ещё лежит: пока его не убрали, движок может спрашивать следующего (08.12)', () => {
    expect(onTable(view({ ...base, seen: 0 }))).toBe(0)
    expect(onTable({})).toBeUndefined()
    expect(onTable({ card: { at: 3, end: 5, ev: { t: 'карта', p: 2, id: 'x', title: 'x', deck: 'x' } as never } })).toBe(2)
  })

  it('выбор внутри действия рынка (метка — id действия, а не карты) — бланком, а не пустым листом карты', () => {
    const req: Request = { n: 1, player: 0, type: 'карта', text: 'Что выбираешь?', options: [{ id: '0', label: '+2 возм.' }, { id: '1', label: '+2 псих.' }], card: 'семья' }
    const known = (id: string) => id.includes('.')
    expect(askNow({}, req, known)).toBe('form')
    expect(askNow({}, { ...req, card: 'мир.03' }, known)).toBe('card')
  })

  it('окно рынка — одно действие: до следующего ответа на рынке', () => {
    const l: LogEvent[] = [
      { t: 'ход', p: 0, round: 1 }, { t: 'число', p: 0, param: 'возм', from: 0, to: 1, delta: 1 }, { t: 'проверка', p: 0, stat: 'Сила', dice: [1, 1, 1], kept: 3, value: 0, mod: 0, trump: 0, dc: 12, ok: false, adv: 0 },
      { t: 'предмет', p: 0, name: 'Присяга', how: 'получен' }, { t: 'ход', p: 1, round: 1 },
    ]
    const acts: Act[] = [{ at: 1, label: 'Подработка', p: 0, id: 'подработка' }, { at: 3, label: 'Уйти добровольцем в армию', p: 0, id: 'молодость-армия' }]
    const n = notices({ log: l, seen: 0, human, acks: new Set(), acts, items: content.items })
    expect(n.map((x) => [x.title, x.at, x.end])).toEqual([['Рынок: Подработка', 1, 3], ['Рынок молодости: Уйти добровольцем в армию', 3, 4]])
  })

  it('Рынок молодости: пока движок ждёт кость игрока, окно «Что вышло» не открывается — сначала кость, потом окно с исходом (09.12)', () => {
    const l: LogEvent[] = [{ t: 'ход', p: 0, round: 1 }, { t: 'предмет', p: 0, name: 'Присяга', how: 'получен' }]
    const acts: Act[] = [{ at: 1, label: 'Уйти добровольцем в армию', p: 0, id: 'молодость-армия' }]
    const input = { log: l, seen: 0, human, acks: new Set<number>(), acts, items: content.items }
    const req: Request = { n: 2, player: 0, type: 'бросок', text: 'брось кости', options: [{ id: 'бросок', label: 'бросить кости' }], roll: { kind: 'кость', dice: [6], what: 'Рынок молодости: Уйти добровольцем в армию' } }
    expect(view(input).notice).toBeDefined()
    const waiting = view({ ...input, waiting: 0 })
    expect(waiting.notice).toBeUndefined()
    expect(askNow(waiting, req)).toBe('roll')
    // Кость брошена, исход в журнале — окно открывается целиком.
    const after = [...l, { t: 'бросок', p: 0, die: 6, value: 3, why: 'рынок молодости', tap: true }, { t: 'текст', p: 0, text: 'братство' }] as LogEvent[]
    expect(view({ ...input, log: after }).notice).toMatchObject({ at: 1, end: 4 })
    // Чужой бросок окно не держит.
    expect(view({ ...input, waiting: 1 }).notice).toBeDefined()
  })

  it('печать броска: после касания на её месте — оттиск той же печати, итог рядом; лист итога не въезжает заново (09.12)', () => {
    const tsx = readFileSync('src/ui/game/Sheets.tsx', 'utf-8')
    expect(tsx).not.toContain('g-sealed')
    expect(tsx).toContain('<SealButton pressed label="Бросок заверен" />')
    expect(tsx).toMatch(/<RollSheet still=\{!!ev\.tap\}>/)
    expect(tsx).toMatch(/<RollSheet move still=\{!!ev\.tap\}/)
    const css = readFileSync('src/ui/game/game.css', 'utf-8')
    expect(css).toContain('.g-overlay-roll .g-roll.g-still { animation: none; }')
    expect(css).toMatch(/\.g-seal-row \{ display: grid; grid-template-columns: minmax\(0, 1fr\) 112px minmax\(0, 1fr\)/)
  })

  it('разбор поправки: число в конце строки', () => {
    expect(parsePart('Коллективизм #община +2')).toEqual(['Коллективизм #община', 2])
    expect(parsePart('раса не в моде −1')).toEqual(['раса не в моде', -1])
    expect(parsePart('класс доминирует: преимущество')).toEqual(['класс доминирует: преимущество', null])
  })
})

describe('Экран партии (5в): Счёт, печати, места', () => {
  it('год Счёта идёт с жизнью: 312 + возраст по отрезку и клетке; конец Древности — 432', () => {
    expect(yearOf()).toBe(312)
    expect(yearOf({ seg: 0, cell: 0 })).toBe(312)
    expect(ageOf({ seg: 0, cell: 15 })).toBe(5)
    expect(ageOf({ seg: 1, cell: 0 })).toBe(10)
    expect(ageOf({ seg: 2, cell: 16 })).toBe(27)
    expect(ageOf({ seg: 5, cell: 29 })).toBeLessThan(120)
    expect(yearOf({ seg: 5, cell: 29, finished: true })).toBe(432)
    // Возраст не убывает по ходу жизни.
    let last = -1
    for (let seg = 0; seg < 6; seg++) for (let cell = 0; cell < content.board.segments[seg].cells.length; cell++) {
      const a = ageOf({ seg, cell }); expect(a).toBeGreaterThanOrEqual(last); last = a
    }
  })

  it('печать — не длиннее двух строк, строки как можно ровнее', () => {
    expect(stampLines('Долг')).toEqual(['Долг'])
    expect(stampLines('Без документов')).toEqual(['Без', 'документов'])
    expect(stampLines('Офицерское звание')).toEqual(['Офицерское', 'звание'])
    expect(stampLines('Один два три четыре')).toEqual(['Один два', 'три четыре'])
  })

  it('«Обряд культуры» на экране — «Дом культуры»', () => {
    expect(placeTitle('Обряд культуры')).toBe('Дом культуры')
    expect(placeTitle('Банк')).toBe('Банк')
  })
})

describe('Движок для экрана партии', () => {
  it('проверка пишет поправки по именам: их сумма — поправка броска (или упёрлась в потолок ±3)', () => {
    let withParts = 0
    for (let seed = 1; seed <= 6; seed++) {
      const e = new Engine(content, { span: 'one', seed, seats: [{ name: 'А', ai: 'normal' }, { name: 'Б', ai: 'normal' }] }, { checkpoints: false })
      for (let i = 0; i < 100000 && e.pending; i++) e.answer(aiAnswer(e.g, e.pending))
      for (const ev of e.state.log) {
        if (ev.t !== 'проверка' || !ev.parts) continue
        withParts++
        const nums = ev.parts.map(parsePart).filter(([, n]) => n !== null)
        // Вне потолка ±3 — поправки карты и донос (ctx.penalty).
        const card = nums.filter(([w]) => w.startsWith('карта') || w.startsWith('донос')).reduce((a, [, n]) => a + (n ?? 0), 0)
        const sum = nums.reduce((a, [, n]) => a + (n ?? 0), 0)
        if (sum !== ev.mod) expect(Math.abs(ev.mod - card)).toBe(content.tables.check.situationalCap)
      }
    }
    expect(withParts).toBeGreaterThan(50)
  }, 60000)

  it('«Сказка»: «Ход за ИИ» на вопросе сборки мира у человека не падает', () => {
    const e = new Engine(content, { span: 'one', start: 'tale', seed: 5, seats: [{ name: 'Я' }, { name: 'ИИ', ai: 'normal' }] })
    expect(e.pending?.type).toBe('сборка')
    for (let i = 0; i < 300 && e.pending && e.state.phase === 'подготовка'; i++) e.answer(aiAnswer(e.g, e.pending, 'normal'))
    expect(e.state.phase).toBe('игра')
  })
})
