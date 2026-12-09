import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { aiAnswer } from '../src/engine/ai/index.ts'
import { Engine } from '../src/engine/engine.ts'
import { sideOf } from '../src/engine/war.ts'
import type { GameState, Player } from '../src/engine/types.ts'
import { SEGMENTS } from '../src/data/schema.ts'
import { frontCell, isFrontOrder, sealRing, trayOf } from '../src/ui/game/tray.ts'

const content = loadContent()
const human = (e: Engine, seat: number) => !e.state.config.seats[seat]?.ai
const ai = (e: Engine) => e.answer(aiAnswer(e.g, e.pending!, e.state.config.seats[e.pending!.player]?.ai ?? 'normal'))

/** Пролог режима «Фронт», как на экране: первый ход героя (смысл, клетка, рынок) — ИИ, ход — только кубиком. */
function prologue(e: Engine): void {
  for (let i = 0; i < 5000 && e.pending && !(e.pending.type === 'фронт' && /^Повестка/.test(e.pending.text)); i++) e.answer(e.pending.type === 'ход' ? 'бросок' : aiAnswer(e.g, e.pending, 'normal'))
}

function warGame(preset: 'призывник' | 'ветеран' | 'лейтенант' | 'комбриг' = 'призывник', seed = 1): Engine {
  const e = new Engine(content, { span: 'one', start: 'dice', seed, scenario: 'война', preset, tapDice: true, seats: [{ name: '№ 1 «Игрок»' }] })
  prologue(e)
  return e
}

describe('Режим «Фронт» (Август, 08.12): пресеты, мир, повестка, конец', () => {
  it('мир — военная диктатура, госсоциализм, национализм, теократия и пятый строй; один игрок', () => {
    const e = warGame()
    const ideos = e.state.world.countries.map((c) => c.ideology)
    for (const x of ['Военная диктатура', 'Госсоциализм', 'Национализм', 'Теократия']) expect(ideos).toContain(x)
    expect(new Set(ideos).size).toBe(5)
    expect(e.state.players).toHaveLength(1)
  })

  it.each([
    ['призывник', 'Ориды', 'м', 'Молодость', 'Народ', 'рядовым', []],
    ['ветеран', 'Тальвы', 'м', 'Зрелость', 'Армия', 'рядовым', ['Присяга', 'Боевые друзья', 'Земляк']],
    ['лейтенант', 'Сэйны', 'ж', 'Молодость', 'Армия', 'офицером', ['Присяга', 'Офицерское звание']],
    ['комбриг', 'Лирены', 'ж', 'Зрелость', 'Армия', 'офицером', ['Присяга', 'Офицерское звание', 'Боевые друзья', 'Старый друг']],
  ] as const)('%s: %s, %s, с отрезка «%s», класс %s; до повестки — смысл, карта, рынок; повестка — без выбора звания', (preset, race, sex, seg, cls, rank, items) => {
    const e = warGame(preset)
    const p = e.state.players[0]
    expect([p.race, p.sex, p.cls]).toEqual([race, sex, cls])
    expect(SEGMENTS[p.seg]).toBe(seg)
    for (const n of items) expect(p.items.map((h) => h.name)).toContain(n)
    expect(p.items.some((h) => ['Ружьё охотника'].includes(h.name))).toBe(false) // оружия нет: на фронте вещи не работают
    const mine = e.state.log.filter((ev) => 'p' in ev && ev.p === 0)
    const at = (pred: (ev: (typeof mine)[number]) => boolean) => mine.findIndex(pred)
    const entry = at((ev) => ev.t === 'отрезок' && ev.seg === seg)
    const meaning = at((ev) => ev.t === 'проверка' && ev.what === 'поиск смысла')
    const card = at((ev) => ev.t === 'карта')
    expect(entry).toBeGreaterThanOrEqual(0)
    expect(meaning).toBeGreaterThan(entry)
    expect(card).toBeGreaterThan(meaning)
    const r = e.pending!
    expect(r.text).toMatch(/^Повестка: .* воюет против /)
    expect(r.options.map((o) => o.id)).toEqual([rank])
    e.answer(rank)
    expect(p.inst?.kind).toBe('фронт')
    expect(sideOf(e.state.war!, p.country)).toBe(p.inst!.side)
  })

  it('на фронте кости человека — касанием: атака d6, шаги d4, событие клетки d10', () => {
    const e = warGame('лейтенант', 3)
    e.answer('офицером')
    const sides = new Set<number>()
    let orders = 0
    for (let k = 0; k < 3000 && e.pending && orders < 6; k++) {
      const r = e.pending
      if (isFrontOrder(r)) { orders++; e.answer('атака'); continue }
      if (r.type === 'бросок' && r.roll?.kind === 'кость') {
        expect(r.roll.what).toMatch(/^Фронт: /)
        sides.add(r.roll.dice[0])
        e.answer(String(r.roll.dice[0] === 6 ? 5 : 1))
        continue
      }
      ai(e)
    }
    expect(orders).toBeGreaterThan(0)
    expect([...sides].sort((a, b) => a - b)).toEqual([4, 6, 10])
    expect(e.state.log.some((ev) => ev.t === 'бросок' && ev.why === 'событие фронта' && ev.tap)).toBe(true)
  })

  it.each([1, 2, 5])('партия кончается вместе с войной героя (зерно %i): мир, победа, разгром или выбыл — других войн нет', (seed) => {
    const e = warGame('призывник', seed)
    let k = 0
    for (; k < 4000 && e.pending; k++) {
      const r = e.pending
      e.answer(r.type === 'бросок' && r.roll ? r.roll.dice.map(() => '3').join(',') : isFrontOrder(r) ? 'атака' : (r.options.find((o) => !o.off) ?? r.options[0]).id)
    }
    expect(e.over).toBe(true)
    const n = Number(e.state.players[0].rules['повестка режима']?.arg)
    expect(n).toBeGreaterThan(0)
    // После войны героя новых повесток и новых его уходов на фронт нет.
    expect(e.state.log.filter((ev) => ev.t === 'фронт' && ev.p === 0 && /уходит на «Фронт»/.test(ev.text))).toHaveLength(1)
  })

  it('вне режима повестки нет: обычная партия идёт обычной жизнью', () => {
    const e = new Engine(content, { span: 'one', start: 'dice', seed: 7, tapDice: true, seats: [{ name: 'Игрок' }, { name: 'ИИ', ai: 'normal' }] })
    for (let k = 0; k < 400 && e.pending; k++) { expect(e.pending.text.startsWith('Повестка: Игрок')).toBe(false); ai(e) }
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

describe('Лист броска на фронте не перехватывает нажатия (08.12: игра вставала на «Дальше»)', () => {
  it('украшения папки и планшета (::before, ::after) — pointer-events: none', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync('src/ui/game/game.css', 'utf-8')
    expect(css).toMatch(/\.g-overlay-roll \.g-roll::before, \.g-overlay-roll \.g-roll::after \{ pointer-events: none; \}/)
    expect(css).toMatch(/\.g-overlay-roll \.g-roll-body \{ position: relative; z-index: 1; \}/)
  })
})

describe('Козыри до и после броска (Август, 08.12)', () => {
  /** Человек партии и шаг карты «−4 физ.», выполненный как часть карты (ctx.card). */
  async function lab(items: string[]) {
    const { run } = await import('../src/engine/exec.ts')
    const { newCtx } = await import('../src/engine/cond.ts')
    const e = new Engine(content, { span: 'one', start: 'dice', seed: 4, tapDice: true, seats: [{ name: 'Игрок' }, { name: 'ИИ', ai: 'normal' }] })
    for (let k = 0; k < 400 && e.pending && !(human(e, e.pending.player) && e.pending.type === 'ход'); k++) ai(e)
    const p = e.state.players[0]
    items.forEach((name, i) => p.items.push({ uid: 9000 + i, name }))
    const card = [...e.g.cards.keys()][0]
    const flow = run(e.g, p, [{ add: { 'физ': -4 } }], newCtx('карта', { card }))
    return { e, p, flow, card }
  }

  it('после броска — защитный козырь в миг потери: «Лечение за границей» +5 физ. до того, как −4 сработает', async () => {
    const { p, flow, card } = await lab(['Лечение за границей'])
    const before = p.phys
    const q = flow.next()
    expect(q.done).toBe(false)
    const req = q.value as { type: string; text: string; card?: string; options: { id: string; label: string }[] }
    expect(req.type).toBe('козырь')
    expect(req.card).toBe(card) // вопрос — на листе этой карты
    expect(req.text).toMatch(/Потеря: физ −4/)
    expect(req.options.map((o) => o.label)).toEqual(['«Лечение за границей»: +5 физ.', 'принять потерю'])
    const r = flow.next(req.options[0].id)
    expect(r.done).toBe(true)
    expect(p.phys).toBe(before + 5 - 4)
    expect(p.items.some((h) => h.name === 'Лечение за границей')).toBe(false) // козырь потрачен
  })

  it('нет защитного козыря — вопроса нет; козырь к проверке (+5 после броска) потерю не смягчает', async () => {
    const { p, flow } = await lab(['Знакомый врач'])
    const before = p.phys
    expect(flow.next().done).toBe(true)
    expect(p.phys).toBe(before - 4)
  })

  it('на листе карты — какие козыри подходят: до броска к проверке, после — смягчить потерю', async () => {
    const { cardTrumps } = await import('../src/engine/tricks.ts')
    const { e, p } = await lab(['Знакомый врач', 'Лечение за границей', 'Кофе из горячих теплиц'])
    const card = { tags: ['#здоровье'], effect: [{ check: { stat: 'Выносливость', dc: 12 }, success: [], failure: [{ add: { 'физ': -2, 'псих': -1 } }] }] } as never
    const t = cardTrumps(e.g, p, card)
    expect(t.before).toEqual(['«Знакомый врач» +5'])
    expect(t.after).toEqual(['«Лечение за границей»: +5 физ.', '«Кофе из горячих теплиц»: +2 псих.'])
  })
})
