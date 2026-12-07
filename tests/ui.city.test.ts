import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { renderCond } from '../src/data/render.ts'
import { Engine } from '../src/engine/engine.ts'
import { rings } from '../src/engine/market.ts'
import type { Action, Option, Request } from '../src/engine/types.ts'
import {
  budgetOf, buildingOfPlace, BUSINESS_WORK, cheapest, DECOR, isMarket, isMeetPick, lawRisk, LEGEND, LEGEND_NOTE, MAP, missingWhy, noteWithoutCost, PLACES,
  priceSpan, refusal, RINGS, shortLabel, SIGN, stallOfAction, stallsOf, TILE, TILES, tileSlots, tileState, tileTicket, warning, WORK_IDS, workplace, workTile,
  YOUTH, type Stall,
} from '../src/ui/game/city.ts'
import { CULTURES } from '../src/data/schema.ts'

const content = loadContent()

type Rect = { x: number; y: number; w: number; h: number }
const tileRect = (t: { x: number; y: number }): Rect => ({ x: t.x, y: t.y, w: TILE.w, h: TILE.h })
const inside = (a: Rect, b: Rect) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h
const cross = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** Партия до первого вопроса рынка (первый открытый вариант на всё прочее). */
function toMarket(seed: number): Engine {
  const e = new Engine(content, { span: 'one', start: 'dice', seed, seats: [{ name: '№ 100 «Игрок»' }] }, { checkpoints: false })
  for (let n = 0; e.pending && !isMarket(e.pending) && n < 50000; n++) e.answer(e.pending.options.find((o) => !o.off)!.id)
  if (!e.pending) throw new Error(`зерно ${seed}: рынка не было`)
  return e
}
const stall = (over: Partial<Stall>): Stall => ({ id: 'Больница', options: [], missing: [], ...over })
const opt = (over: Partial<Option>): Option => ({ id: 'больница', label: 'Больница: → +2 физ.', ...over })

describe('Рынок картой Города (5в-5): поле', () => {
  it('лавки — на поле, не налезают друг на друга и на город между ними', () => {
    const all = TILES.map(tileRect)
    for (const [i, a] of all.entries()) {
      expect(inside(a, { x: 0, y: 0, w: MAP.w, h: MAP.h }), TILES[i].id).toBe(true)
      for (const [j, b] of all.entries()) if (i < j) expect(cross(a, b), `${TILES[i].id} × ${TILES[j].id}`).toBe(false)
      for (const d of DECOR) expect(cross(a, d), `${TILES[i].id} × ${d.name}`).toBe(false)
    }
  })

  it('каждая лавка — в своём кольце, как на поле настолки (окраина, середина, центр; заповедник — за городом)', () => {
    const [out, mid, core] = RINGS
    for (const t of TILES) {
      const r = tileRect(t)
      const ring = PLACES.find((x) => x.id === t.id)!.ring
      if (ring === 'центр') expect(inside(r, core), t.id).toBe(true)
      if (ring === 'середина') expect(inside(r, mid) && !cross(r, core), t.id).toBe(true)
      if (ring === 'окраина' || ring === 'за городом') expect(inside(r, out) && !cross(r, mid), t.id).toBe(true)
    }
  })

  it('все здания Города и «Контора» — на поле; каждое место рынка ведёт к лавке или на Рынок молодости', () => {
    expect(TILES.map((t) => t.id).sort()).toEqual(PLACES.map((x) => x.id).sort())
    expect(PLACES.length).toBe(content.buildings.length + 1)
    for (const a of content.actions) {
      if (a.id === 'знакомство') continue
      const to = a.place === YOUTH ? YOUTH : buildingOfPlace(a.place)
      expect(to === YOUTH || TILES.some((t) => t.id === to), `${a.id} (${a.place})`).toBe(true)
    }
  })

  it('легенда — слово в слово с блоком «Ход на рынке» на поле соавтора: ■ стоит одно действие ▲', () => {
    const board = readFileSync('reference/components/City.dc.html', 'utf8')
    for (const [, text] of LEGEND) expect(board, text).toContain(text)
    expect(board).toContain(LEGEND_NOTE)
    expect(LEGEND[0]).toEqual(['■', 'Работа или Дело (стоит одно действие ▲) — не больше раза за ход'])
  })
})

describe('Рынок (5в-5): лавки из вопроса движка', () => {
  it('каждый вариант рынка лежит в лавке; скупка — на Барахолке; остаток хода — в вопросе', () => {
    for (const seed of [3, 8, 21]) {
      const e = toMarket(seed)
      const req = e.pending!
      const p = e.state.players[req.player]
      const stalls = stallsOf(req, e.g, p)
      const placed = [...stalls.values()].flatMap((st) => st.options.map((o) => o.id)).sort()
      expect(placed).toEqual(req.options.map((o) => o.id).filter((id) => id !== 'конец' && id !== 'знакомство').sort())
      if (req.options.some((o) => o.id === 'скупка')) expect(stalls.get('Барахолка')!.options.some((o) => o.id === 'скупка')).toBe(true)
      expect(req.budget).toBeDefined()
      expect(req.text).toContain(`Действий осталось: ${req.budget!.acts}`)
      for (const o of req.options) if (o.id !== 'конец' && o.id !== 'скупка') expect(o.cost, o.id).toBeDefined()
    }
  })

  it('знакомство — в каждом здании с колодой; кольца закрыты по статусу страны — с причиной', () => {
    const e = toMarket(8)
    const req = e.pending!
    const p = e.state.players[req.player]
    const open = rings(e.g, p)
    const base = req.options.find((o) => o.id === 'знакомство')
    expect(base).toBeDefined()
    const stalls = stallsOf(req, e.g, p)
    for (const b of content.buildings) {
      const meet = stalls.get(b.id)?.meet
      if (!b.deck?.length) { expect(meet, b.id).toBeUndefined(); continue }
      expect(meet, b.id).toBeDefined()
      if (!open.includes(b.ring)) expect(meet!.off, b.id).toMatch(/не по статусу страны/)
      expect(!!meet!.ring, b.id).toBe(!open.includes(b.ring))
    }
    // периферия — только окраина
    e.state.world.countries[p.country].pos = 'периферия'
    p.cls = 'Народ'
    const peri = stallsOf(req, e.g, p)
    expect(peri.get('Бордель')!.meet!.off).toBe('знакомства в середине — не по статусу страны')
    expect(peri.get('Офисы')!.meet!.off).toBe('знакомства в центре — не по статусу страны')
  })

  it('чего нет в вопросе (работа уже была, ▲▲ при одном действии) — в лавке с причиной', () => {
    const a = (slots: Action['slots']) => ({ id: 'x', label: 'x', slots }) as Action
    expect(missingWhy(a(['■']), { acts: 1, work: 0, youth: 0 })).toMatch(/работа уже была/)
    expect(missingWhy(a(['▲', '▲']), { acts: 1, work: 1, youth: 0 })).toMatch(/нужны оба действия хода, осталось 1/)
    expect(missingWhy(a(['▲']), { acts: 0, work: 0, youth: 1 })).toBe('действия этого хода кончились')
    expect(missingWhy(a(['◆']), { acts: 0, work: 0, youth: 0 })).toBeUndefined()
    expect(missingWhy(a(['▲']), { acts: 2, work: 1, youth: 0 })).toBeUndefined()
    // На настоящем вопросе: работа сделана — плитка места работы героя закрыта с причиной
    const e = toMarket(3)
    const req: Request = { ...e.pending!, budget: { acts: 1, work: 0, youth: 0 } }
    req.options = req.options.filter((o) => actionById(o.id)?.slots.join('') !== '■' && actionById(o.id)?.slots.length !== 2)
    const p = e.state.players[req.player]
    const st = stallsOf(req, e.g, p).get(workplace(p))!
    expect(st.options.filter((o) => WORK_IDS.has(o.id))).toEqual([])
    expect(st.missing.map((m) => m.id).filter((id) => WORK_IDS.has(id)).sort()).toEqual(['переработка', 'подработка', 'работа'])
  })

  it('выбор здания для знакомства распознаётся; главный вопрос — по «закончить ход»', () => {
    const pick: Request = { n: 2, player: 0, type: 'действие', text: 'Куда идёшь знакомиться?', options: [{ id: 'Завод', label: 'Завод (окраина)' }, { id: 'Бордель', label: 'Бордель (середина)' }] }
    expect(isMeetPick(pick)).toBe(true)
    expect(isMarket(pick)).toBe(false)
    expect(isMeetPick({ ...pick, options: [{ id: 'семья', label: 'x' }] })).toBe(false)
  })
})

describe('Рынок (5в-5): плитки и цены', () => {
  it('состояние плитки: открыто, нет денег, закрыто, пусто', () => {
    expect(tileState(undefined)).toBe('пусто')
    expect(tileState(stall({ options: [opt({}), opt({ off: 'нет денег' })] }))).toBe('открыто')
    expect(tileState(stall({ options: [opt({ off: 'нет денег' }), opt({ off: 'нужно: физ. −4 и выше' })] }))).toBe('нет денег')
    expect(tileState(stall({ options: [opt({ off: 'нужно: физ. −4 и выше' })] }))).toBe('закрыто')
    expect(tileState(stall({ meet: { open: true } }))).toBe('открыто')
    expect(tileState(stall({ missing: [{ id: 'работа', label: 'Работа', slots: ['■'], why: 'работа уже была' }] }))).toBe('закрыто')
  })

  it('значки и цена на плитке', () => {
    const st = stall({ options: [opt({ cost: { slots: ['▲'], price: 2 } }), opt({ id: 'б', cost: { slots: ['▲', '▲'], price: 5 } }), opt({ id: 'в', cost: { slots: ['▲'], price: 0 } })], meet: { open: true } })
    expect(tileSlots(st)).toEqual(['▲', '▲▲'])
    expect(cheapest(st)).toBe(0)
    expect(priceSpan(st)).toBe('0–5 возм.')
    expect(priceSpan(stall({ options: [opt({ cost: { slots: ['▲'], price: 0 } })] }))).toBe('даром')
    expect(priceSpan(stall({ options: [opt({ cost: { slots: ['▲'], price: 3 } })] }))).toBe('3 возм.')
    expect(priceSpan(stall({ meet: { open: true } }))).toBe('')
  })

  it('подпись без цены и слотов — они уже значками; имя места убрано — оно в заголовке лавки', () => {
    expect(noteWithoutCost('▲ · 2 возм. · ⚠ шанс 50%: d6 4–6 (Мера) · d6 1–2 — −1 физ.', { slots: ['▲'], price: 2 })).toBe('⚠ шанс 50%: d6 4–6 (Мера) · d6 1–2 — −1 физ.')
    expect(noteWithoutCost('■', { slots: ['■'], price: 0 })).toBeUndefined()
    expect(noteWithoutCost('бесплатно', undefined)).toBe('бесплатно')
    expect(shortLabel({ id: 'бар', label: 'Бар: −1 возм. → +2 псих.' }, 'Пивная')).toBe('−1 возм. → +2 псих.')
    expect(shortLabel({ id: 'притон@знакомство', label: 'Притон: −2 возм. → +4 псих. — по знакомству, без риска' }, 'Притон')).toBe('−2 возм. → +4 псих. — по знакомству, без риска')
    expect(shortLabel({ id: 'знакомство@Завод', label: 'Знакомство' }, 'Завод')).toBe('Знакомство')
    // На Вокзале «Путешествие» — не лишнее слово (Август 07.12: без него путешествие на карте было не узнать).
    const trip = content.actions.find((a) => a.place === 'Путешествие')!
    expect(shortLabel({ id: trip.id, label: trip.label }, 'Вокзал')).toBe(trip.label)
    expect(trip.label.startsWith('Путешествие')).toBe(true)
  })

  it('остаток хода из старых сохранений — по тексту вопроса', () => {
    const r = (text: string): Request => ({ n: 1, player: 0, type: 'действие', text, options: [] })
    expect(budgetOf(r('Что делаешь? Действий осталось: 2'))).toEqual({ acts: 2, work: 1, youth: 0 })
    expect(budgetOf(r('Что делаешь? Действий осталось: 1 (работа уже была); ещё ◆ рынок молодости'))).toEqual({ acts: 1, work: 0, youth: 1 })
    expect(budgetOf({ ...r('x'), budget: { acts: 0, work: 0, youth: 2 } })).toEqual({ acts: 0, work: 0, youth: 2 })
  })
})

describe('Рынок (5в-5): квитанции', () => {
  const e = toMarket(8)
  const p = e.state.players[0]

  it('отказ — заголовком по причине движка', () => {
    const title = (off: string, price?: number) => refusal(e.g, p, 'Больница', off, price).title
    p.vozm = -5
    expect(refusal(e.g, p, 'Лотерея', 'нет денег', 1).lines).toEqual(['Нужно: 1 возм. · у вас: −5'])
    expect(title('нет денег')).toBe('У вас недостаточно возможностей')
    expect(title('нужно: возм. +3 и выше')).toBe('У вас недостаточно возможностей')
    expect(title('знакомства в центре — не по статусу страны')).toBe('Знакомства — не по статусу страны')
    expect(title('нельзя, если действует правило «срыв»')).toBe('Срыв: рынок закрыт')
    expect(title('нельзя, если действует правило «карантин»')).toBe('Карантин')
    expect(title('нельзя, если действует правило «студент»')).toBe('Не положено: правило «студент»')
    expect(title('нужно: псих. −4 и выше')).toBe('У вас недостаточно психического здоровья')
    expect(title('нужно: физ. −4 и выше')).toBe('У вас недостаточно физического здоровья')
    expect(title('Это против твоих убеждений (Мера сильно)')).toBe('Против ваших убеждений')
    expect(title('нужно: гражданин страны')).toBe('Только для граждан страны')
    expect(title('нельзя, если есть «Без документов»')).toBe('Нет документов')
    expect(title('нельзя, если идеология: Теократия или Вольница')).toBe('Запрещено в вашей стране')
    expect(title('нужно: идеология: Социал-демократия или Технократия')).toBe('Не положено в вашей стране')
    expect(title('нельзя, если страна: периферия')).toBe('Не по статусу страны')
    expect(title('уже было в этом отрезке')).toBe('Уже было в этом отрезке')
    expect(title('нельзя, если есть «Судимость»')).toBe('Отказ по учёту')
    expect(title('нужно: отрезок: Старость или Древность')).toBe('Не по возрасту')
    expect(title('нужно: есть «Печатный станок»')).toBe('Нужно: «Печатный станок»')
    expect(title('нужно: «Взрывчатка» есть на складе')).toBe('Нет в продаже')
    expect(title('нужно: Мудрость +3 и выше')).toBe('Не хватает: Мудрость')
    expect(title('работа уже была в этом ходу: ■ — не чаще раза за ход')).toBe('Работа уже была в этом ходу')
    expect(title('что-то новое')).toBe('Отказ в обслуживании')
  })

  it('квитанция плитки: деньги — «от N», ниже — каждый вариант со своей причиной', () => {
    const st = stall({ options: [opt({ off: 'нет денег', cost: { slots: ['▲'], price: 2 } }), opt({ id: 'больница-большой', label: 'Больница, большой обмен: → +4 физ.', off: 'нет денег', cost: { slots: ['▲', '▲'], price: 5 } })], meet: { open: false, off: 'в этом отрезке здесь уже знакомство было' } })
    const t = tileTicket(e.g, p, st)
    expect(t.title).toBe('У вас недостаточно возможностей')
    expect(t.lines[0]).toMatch(/^Нужно: от 2 возм\./)
    expect(t.rows?.map((r) => r.why)).toEqual(['нет денег: нужно 2 возм.', 'нет денег: нужно 5 возм.', 'в этом отрезке здесь уже знакомство было'])
  })

  it('предупреждение: характер у двери и облава там, где ловушка незаконна', () => {
    const c = e.state.world.countries[p.country]
    const bar = content.actions.find((a) => a.id === 'бар')!
    const den = content.actions.find((a) => a.id === 'притон')!
    c.pos = 'ядро'
    c.ideology = 'Полицейское государство'
    expect(lawRisk(e.g, p, bar.effect)).toEqual({ range: '3', faces: 1 })
    expect(lawRisk(e.g, p, den.effect)).toEqual({ range: '3–4', faces: 2 })
    c.ideology = 'Либеральная демократия'
    expect(lawRisk(e.g, p, bar.effect)).toBeUndefined()
    c.pos = 'периферия'
    expect(lawRisk(e.g, p, den.effect)).toBeUndefined()
    c.pos = 'ядро'
    const w = warning(e.g, p, 'Притон', { id: 'притон', label: den.label, note: '▲ · 2 возм. · ⚠ шанс 50%: d6 4–6 (Мера)' })
    expect(w?.lines).toEqual(['Характер (Мера): шанс дойти до двери 50% — d6 4–6', 'Облава: d6 3–4 — 33%. Штраф −3 возм., второй раз за отрезок — тюрьма'])
    expect(warning(e.g, p, 'Притон', { id: 'притон@знакомство', label: den.label })).toBeUndefined()
    expect(warning(e.g, p, 'Больница', { id: 'больница', label: 'x', note: '▲ · 2 возм.' })).toBeUndefined()
  })
})

describe('Тексты движка: причины на рынке', () => {
  it('условие «есть на складе» — словами, без кода', () => {
    expect(renderCond({ stock: 'Взрывчатка' })).toBe('«Взрывчатка» есть на складе')
    for (const seed of [2, 5]) {
      const e = new Engine(content, { span: 'one', seed, seats: [{ name: '№ 100 «А»' }, { name: '№ 201 «Б»' }] }, { checkpoints: false })
      for (let n = 0; e.pending && n < 100000; n++) {
        if (isMarket(e.pending)) for (const o of e.pending.options) expect(o.off ?? '', o.id).not.toMatch(/[{}"]/)
        const open = e.pending.options.filter((o) => !o.off)
        e.answer(open[n % open.length].id)
      }
    }
  })
})

function actionById(id: string) { return content.actions.find((a) => a.id === id) }

describe('Город (5г-7): вывески письмом и место работы', () => {
  it('у каждой лавки — вывеска письмом одной из семи культур, как на поле соавтора; на поле — все семь', () => {
    expect(Object.keys(SIGN).sort()).toEqual(TILES.map((t) => t.id).sort())
    for (const c of Object.values(SIGN)) expect(CULTURES, c).toContain(c)
    expect(new Set(Object.values(SIGN)).size).toBe(7)
    // Снято с поля: Завод — квадраты Карвенцев, Пивная — Сарды, Двор — колонки Хаддров, Больница — овалы Олейцев.
    expect([SIGN['Завод'], SIGN['Пивная'], SIGN['Двор'], SIGN['Больница']]).toEqual(['Карвенцы', 'Сарды', 'Хаддры', 'Олейцы'])
  })

  it('место работы — по классу; диплом, документы и «учит молодых» уточняют; интеллигенция — по сильной стороне', () => {
    const e = toMarket(3)
    const p = structuredClone(e.state.players[0])
    const as = (patch: Partial<typeof p>, items: string[] = []) => workplace({ ...p, ...patch, items: items.map((name, uid) => ({ uid: 9000 + uid, name })), rules: { ...(patch.rules ?? {}) } } as typeof p)
    const stats = (int: number, wis: number, cha: number) => ({ ...p.stats, Интеллект: int, Мудрость: wis, Харизма: cha })
    expect(as({ cls: 'Народ' })).toBe('Завод')
    expect(as({ cls: 'Народ' }, ['Диплом'])).toBe('Офисы')
    expect(as({ cls: 'Народ' }, ['Без документов'])).toBe('Порт и склады')
    expect(as({ cls: 'Армия' })).toBe('Военная часть')
    expect(as({ cls: 'Полиция' })).toBe('Отделение полиции')
    expect(as({ cls: 'Мафия' })).toBe('Порт и склады')
    expect(as({ cls: 'Олигархи' })).toBe('Банк и Биржа')
    expect(as({ cls: 'Интеллигенция', stats: stats(2, 1, 0) }, ['Диплом'])).toBe('Институт')
    expect(as({ cls: 'Интеллигенция', stats: stats(0, 2, 1) }, ['Диплом'])).toBe('Больница')
    expect(as({ cls: 'Интеллигенция', stats: stats(0, 1, 2) }, ['Престижный диплом'])).toBe('Галерея')
    expect(as({ cls: 'Интеллигенция', stats: stats(2, 0, 0) })).toBe('Галерея')
    expect(as({ cls: 'Народ', rules: { 'учит молодых': {} } })).toBe('Институт')
  })

  it('своё дело — в здании по роду дела; каждое дело каталога и каждое здание — настоящие', () => {
    const deals = content.items.filter((i) => i.kind === 'дело').map((i) => i.name).sort()
    expect(Object.keys(BUSINESS_WORK).sort()).toEqual(deals)
    for (const b of Object.values(BUSINESS_WORK)) expect(TILES.some((t) => t.id === b), b).toBe(true)
    const e = toMarket(3)
    const p = e.state.players[0]
    expect(workTile(e.g, p)).toBe(workplace(p))
    const withBiz = { ...p, items: [...p.items, { uid: 9999, name: 'Частная лаборатория' }] }
    expect(workTile(e.g, withBiz)).toBe('Институт')
    const delo = content.actions.find((a) => a.id === 'дело')!
    expect(stallOfAction(e.g, withBiz, delo)).toBe('Институт')
    expect(stallOfAction(e.g, p, delo)).toBe('Барахолка')
  })

  it('на настоящем вопросе рынка работы лежат в лавке места работы героя, а не на Заводе', () => {
    for (const seed of [3, 8, 21]) {
      const e = toMarket(seed)
      const req = e.pending!
      const p = e.state.players[req.player]
      for (const cls of ['Армия', 'Интеллигенция', 'Народ'] as const) {
        p.cls = cls
        const stalls = stallsOf(req, e.g, p)
        const at = workplace(p)
        const work = req.options.filter((o) => WORK_IDS.has(o.id)).map((o) => o.id).sort()
        expect(stalls.get(at)?.options.filter((o) => WORK_IDS.has(o.id)).map((o) => o.id).sort() ?? [], `${seed} ${cls}`).toEqual(work)
        if (at !== 'Завод') expect(stalls.get('Завод')?.options.some((o) => WORK_IDS.has(o.id)) ?? false, `${seed} ${cls}`).toBe(false)
      }
    }
  })
})
