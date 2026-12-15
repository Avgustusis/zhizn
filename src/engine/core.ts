/** Основа движка: генератор случайных чисел с зерном, кубики, журнал, справочники содержания. */
import type { Card, Item, Meaning } from '../data/schema.ts'
import type { Content, Country, GameState, LogEvent, Option, Player, Request, RollAsk, Seg } from './types.ts'
import { SEGMENTS } from '../data/schema.ts'

/** Партия в работе: состояние, содержание и справочники, собранные из содержания один раз. */
export interface G {
  s: GameState
  c: Content
  cards: Map<string, { card: Card; deck: string }>
  items: Map<string, Item>
  /** Стопка людей → имена карт. */
  groups: Map<string, string[]>
  meanings: Map<string, Meaning>
  /** Все условия «соб.» всех карт смысла: ключ JSON → условие. Движок следит за ними с рождения. */
  watch: Map<string, import('../data/schema.ts').Cond>
}

export function makeG(s: GameState, c: Content): G {
  const cards = new Map<string, { card: Card; deck: string }>()
  for (const [deck, list] of Object.entries(c.decks)) for (const card of list) cards.set(card.id, { card, deck })
  // События «Фронта» — не карты, но показываются так же: заголовок, текст, эффект.
  for (const e of c.front?.events ?? []) cards.set(e.id, { card: { id: e.id, n: e.n, title: e.title, text: e.text, src: e.src, kind: 'Б', tags: e.tags, effect: e.effect } as unknown as Card, deck: 'фронт' })
  const items = new Map(c.items.map((i) => [i.name, i]))
  const groups = new Map<string, string[]>()
  for (const i of c.items) if (i.group) groups.set(i.group, [...(groups.get(i.group) ?? []), i.name])
  const watch: G['watch'] = new Map()
  for (const m of c.meanings) for (const k of m.conds) if (k.kind === 'соб.') watch.set(JSON.stringify(k.cond), k.cond)
  for (const h of c.heirs) for (const k of h.meaning.conds) if (k.kind === 'соб.') watch.set(JSON.stringify(k.cond), k.cond)
  return { s, c, cards, items, groups, meanings: new Map(c.meanings.map((m) => [m.id, m])), watch }
}

// ── Случайность: sfc32, состояние лежит в state.rng ─────────────────────

export function seedRng(seed: number): [number, number, number, number] {
  // splitmix32 разворачивает одно число в четыре слова состояния
  let h = seed >>> 0
  const next = () => {
    h = (h + 0x9e3779b9) >>> 0
    let z = h
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b)
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35)
    return (z ^ (z >>> 16)) >>> 0
  }
  const st: [number, number, number, number] = [next(), next(), next(), next()]
  for (let i = 0; i < 12; i++) u32(st)
  return st
}

function u32(st: [number, number, number, number]): number {
  const t = (((st[0] + st[1]) >>> 0) + st[3]) >>> 0
  st[3] = (st[3] + 1) >>> 0
  st[0] = st[1] ^ (st[1] >>> 9)
  st[1] = (st[2] + (st[2] << 3)) >>> 0
  st[2] = ((st[2] << 21) | (st[2] >>> 11)) >>> 0
  st[2] = (st[2] + t) >>> 0
  return t
}

/** Целое от 0 до n − 1, без перекоса. */
export function rnd(g: G, n: number): number {
  if (n <= 1) return 0
  const lim = Math.floor(0x100000000 / n) * n
  let x = u32(g.s.rng)
  while (x >= lim) x = u32(g.s.rng)
  return x % n
}

/** Кубик dN. */
export const die = (g: G, n: number): number => rnd(g, n) + 1
export const pick = <T>(g: G, list: readonly T[]): T => list[rnd(g, list.length)]
export function shuffle<T>(g: G, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = rnd(g, i + 1)
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

/** 3d6; adv > 0 — преимущество (4d6, низший прочь), adv < 0 — помеха (высший прочь). */
export function roll3(g: G, adv = 0): { dice: number[]; sum: number } {
  const dice = Array.from({ length: adv === 0 ? 3 : 4 }, () => die(g, 6))
  let sum = dice.reduce((a, b) => a + b, 0)
  if (adv > 0) sum -= Math.min(...dice)
  if (adv < 0) sum -= Math.max(...dice)
  return { dice, sum }
}

// ── Кости касанием (Август, 06.12) ──────────────────────────────────────

/**
 * Бросает ли игрок кости сам: человек в партии «кости касанием» (config.tapDice — экран «Игра»). При рождении (подготовка)
 * кости бросает генератор, как раньше: итог поиска смысла показывает заведённое личное дело.
 */
export const tapsDice = (g: G, p: Player): boolean => !!g.s.config.tapDice && g.s.phase !== 'подготовка' && !g.s.config.seats[p.seat]?.ai

/** Подходит ли ответ к вопросу «бросок»: столько граней, сколько костей, каждая — от 1 до числа граней своей кости. */
export function rollAnswerOk(roll: RollAsk, answer: string): boolean {
  const v = answer.split(',')
  return v.length === roll.dice.length && v.every((x, i) => /^\d+$/.test(x) && Number(x) >= 1 && Number(x) <= roll.dice[i])
}

/**
 * Кости игрока. У человека в партии «кости касанием» — вопрос «бросок» экрану: грани там бегут по случайным
 * последовательностям, значение решает момент печати «Заверено». Ответ «бросок» («Ход за ИИ») — кости бросает генератор
 * партии. У ИИ, в пробной партии и в симуляциях — генератор, как раньше (порядок бросков тот же).
 */
export function* tapRoll(g: G, p: Player, roll: RollAsk, card?: string): Flow<{ dice: number[]; tap?: true }> {
  if (tapsDice(g, p)) {
    const what = roll.kind === 'ход' ? `Ход: D${roll.dice[0]}` : `${roll.what ?? roll.stat ?? 'Проверка'}${roll.dc ? `, нужно ${roll.dc}` : ''}`
    const req: Request = { n: ++g.s.asked, player: p.seat, type: 'бросок', text: `${what}: брось кости`, options: [{ id: 'бросок', label: 'бросить кости' }], roll }
    if (card) req.card = card
    const a: string = yield req
    if (a !== 'бросок') return { dice: a.split(',').map(Number), tap: true }
  }
  return { dice: roll.dice.map((n) => die(g, n)) }
}

/** Пометка события журнала: кости бросил сам человек (экран не крутит их второй раз). */
export const tapped = (r: { tap?: true }): { tap?: true } => (r.tap ? { tap: true } : {})

/** 3d6 проверки (преимущество — 4d6 без худшей, помеха — без лучшей); у человека в партии «кости касанием» — касанием. */
export function* checkDice(g: G, p: Player, adv: number, look: Omit<RollAsk, 'kind' | 'dice' | 'adv'>, card?: string): Flow<{ dice: number[]; sum: number; tap?: true }> {
  const r = yield* tapRoll(g, p, { kind: 'проверка', dice: Array.from({ length: adv === 0 ? 3 : 4 }, () => 6), adv, ...look }, card)
  let sum = r.dice.reduce((a, b) => a + b, 0)
  if (adv > 0) sum -= Math.min(...r.dice)
  if (adv < 0) sum -= Math.max(...r.dice)
  return { dice: r.dice, sum, ...(r.tap ? { tap: true as const } : {}) }
}

// ── Журнал и вопросы ────────────────────────────────────────────────────

export function emit(g: G, ev: LogEvent): void {
  if (g.s.config.keepLog !== false) g.s.log.push(ev)
}
export const say = (g: G, p: Player, text: string): void => emit(g, { t: 'текст', p: p.seat, text })

/** Правило этапа 3, которое ещё не написано: не молчим, а считаем. */
export function todo(g: G, p: Player, rule: string): void {
  g.s.todo[rule] = (g.s.todo[rule] ?? 0) + 1
  emit(g, { t: 'этап3', p: p.seat, rule })
}

/** Шаг правил: генератор, который задаёт вопросы и получает id выбранного варианта. */
export type Flow<T = void> = Generator<Request, T, string>

/** Задать вопрос. Если открытый вариант один, вопрос всё равно задаётся только при force. */
export function* ask(g: G, p: Player, type: Request['type'], text: string, options: Option[], extra: { card?: string; force?: boolean; budget?: Request['budget']; why?: string } = {}): Flow<string> {
  const open = options.filter((o) => !o.off)
  if (open.length === 0) throw new Error(`вопрос без вариантов: ${text}`)
  if (open.length === 1 && !extra.force) return open[0].id
  const req: Request = { n: ++g.s.asked, player: p.seat, type, text, options }
  if (extra.card) req.card = extra.card
  if (extra.budget) req.budget = extra.budget
  if (extra.why) req.why = extra.why
  return yield req
}

// ── Мелкие справки ──────────────────────────────────────────────────────

export const segName = (p: Player): Seg => SEGMENTS[p.seg]
export const countryOf = (g: G, p: Player): Country => g.s.world.countries[p.country]
export const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x))
/** Ступенчатая таблица: [[верхняя граница, значение], …]. */
export const step = (table: [number, number][], x: number): number => (table.find(([hi]) => x <= hi) ?? table[table.length - 1])[1]
