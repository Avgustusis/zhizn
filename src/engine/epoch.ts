/**
 * «Итог мира» (концепция, «Конец партии „Родословная“ и Итог мира»; этап 7г, 14.12): финальная карта подсчёта — не
 * игроки, а мир, который они оставили. Индекс эпохи складывается из событий партии; сначала проверяются особые эпохи,
 * ни одна не подошла — эпоху решает индекс. Пороги особых эпох даны на 10 мировых ходов. Числа — черновик концепции
 * («до симуляции»); строки «Родословной» (прерванный род, вымершие виды) в одной жизни не считаются.
 */
import type { Content, GameState, Player } from './types.ts'

export interface EpochLine { what: string; n: number; each: number; total: number }
export interface Epoch {
  name: string
  quote: string
  index: number
  /** Особая эпоха (а не по индексу) и почему. */
  special?: string
  lines: EpochLine[]
  lives: { withMeaning: number; without: number; all: number }
  calm: number
  worldTurns: number
  /** Смены власти по странам (id страны → сколько раз). */
  coups: Record<number, number>
}

/** Карты «Мир»: спокойные годы и местные беды. Война и мировая война считаются по началу войны, чистка — отдельно. */
const CALM = new Set(['мир.01', 'мир.02', 'мир.03', 'мир.04', 'мир.05', 'мир.06', 'мир.07', 'мир.08', 'мир.09'])
const LOCAL = new Set(['мир.12', 'мир.13', 'мир.14', 'мир.15', 'мир.16', 'мир.17', 'мир.20', 'мир.о2', 'мир.о3'])
const PANDEMIC = 'мир.18'
const PURGE = 'мир.11'

const SPECIAL: [string, string][] = [
  ['Эпоха пепла', 'Карты перерисовали. Половину городов — по памяти.'],
  ['Эпоха страха', 'Соседи снова знают, кто есть кто. Лучше бы не знали.'],
  ['Эпоха переворотов', 'Портреты в учреждениях вешают на один гвоздь, чтобы было проще менять.'],
  ['Эпоха серых пальто', 'Войны не было. Смысла тоже.'],
  ['Эпоха смыслов', 'Люди снова пишут письма. Некоторые даже отправляют.'],
  ['Эпоха чудес', 'Наука разводит руками. Небесная канцелярия просит не беспокоить.'],
]
const BY_INDEX: [number, string, string][] = [
  [15, 'Золотой век', 'Потом это время назовут золотым. Сейчас его называют просто «нормально».'],
  [6, 'Тёплые годы', 'Очередей стало меньше. Ворчать стали больше.'],
  [-5, 'Межвременье', 'Ничего не кончилось, ничего не началось. Перепись продолжается.'],
  [-14, 'Железный век', 'Детям рассказывают, что раньше было хуже. Дети не верят.'],
  [-Infinity, 'Новая Последняя война', 'Её тоже назовут последней.'],
]

/** Серость — жизнь «как у людей», не найденный смысл: в жизни со смыслом не идёт никогда. */
const grey = (c: Content, p: Player): boolean => p.meaning?.from === 'серость' || c.meanings.find((m) => m.id === p.meaning?.id)?.deck === 'Серость'

export function epochOf(s: GameState, c: Content): Epoch {
  let calm = 0, local = 0, wars = 0, worldWars = 0, pandemics = 0, purges = 0
  const coups = new Map<number, number>()
  let last: { card: string; calm: boolean } | undefined
  const drawn: { card: string; calm: boolean }[] = []
  for (const ev of s.log) {
    if (ev.t !== 'мир') continue
    if (ev.kind === 'карта' && ev.card && ev.text.startsWith('«Мир»:')) { last = { card: ev.card, calm: false }; drawn.push(last) }
    else if (ev.kind === 'карта' && last && ev.card === last.card && ev.text.startsWith('подходящей страны нет')) last.calm = true
    else if (ev.kind === 'власть' && /смена (власти|режима)/.test(ev.text)) coups.set(ev.c ?? -1, (coups.get(ev.c ?? -1) ?? 0) + 1)
    else if (ev.kind === 'война' && /^мировая война:/.test(ev.text)) worldWars++
    else if (ev.kind === 'война' && /^война:/.test(ev.text)) wars++
    else if (ev.kind === 'война' && /^геноцид:/.test(ev.text)) purges++
  }
  for (const d of drawn) {
    if (d.calm || CALM.has(d.card)) calm++
    else if (LOCAL.has(d.card)) local++
    else if (d.card === PANDEMIC) pandemics++
    else if (d.card === PURGE) purges++
  }
  const people = [...s.graves, ...s.players]
  const withMeaning = people.filter((p) => p.happiness >= 7 && !grey(c, p)).length
  const without = people.filter((p) => p.happiness <= 3).length
  const miracles = people.reduce((n, p) => n + (p.counters['чудо'] ?? 0), 0)
  const donations = people.reduce((n, p) => n + p.donations, 0)
  const clean = people.filter((p) => !p.flags['За чертой']).length
  const stable = s.world.countries.filter((x) => x.stability >= 8).length
  const shaky = s.world.countries.filter((x) => x.stability <= 2).length
  const powerChanges = [...coups.values()].reduce((a, b) => a + b, 0)
  const raw: [string, number, number][] = [
    ['Спокойные годы', calm, 1],
    ['Местные бедствия, голод, эпидемии', local, -1],
    ['Войны', wars, -2],
    ['Чистки, геноцид, пандемии, мировые войны', purges + pandemics + worldWars, -3],
    ['Смены власти', powerChanges, -1],
    ['Жизни со смыслом (счастье 7+, не Серость)', withMeaning, 2],
    ['Жизни без смысла (счастье 3 и ниже)', without, -1],
    ['Чудеса', miracles, 1],
    ['Страны в конце: стабильность 8+', stable, 1],
    ['Страны в конце: стабильность 2 и ниже', shaky, -1],
    ['Благотворительность: каждые 5 пожертвований', Math.floor(donations / 5), 1],
    ['Жизни без черты (ни разу ниже −5)', clean, 1],
  ]
  const lines = raw.filter(([, n]) => n > 0).map(([what, n, each]) => ({ what, n, each, total: n * each }))
  const index = lines.reduce((a, l) => a + l.total, 0)
  const turns = Math.max(1, s.worldTurns)
  const k = Math.max(1, turns / 10)
  const maxCoups = Math.max(0, ...coups.values())
  const checks: [boolean, string][] = [
    [pandemics + worldWars >= 2 * k, `${pandemics + worldWars} глобальных события`],
    [purges >= 2 * k, `${purges} чистки`],
    [maxCoups >= 4 * k, `${maxCoups} смены власти в одной стране`],
    [calm >= turns / 2 && without > withMeaning, `спокойных лет ${calm} из ${turns}, жизней без смысла больше`],
    [people.length > 0 && withMeaning >= 0.6 * people.length, `жизней со смыслом ${withMeaning} из ${people.length}`],
    [miracles >= 7 * k, `${miracles} чудес`],
  ]
  const hit = checks.findIndex(([ok]) => ok)
  const base = { index, lines, lives: { withMeaning, without, all: people.length }, calm, worldTurns: s.worldTurns, coups: Object.fromEntries(coups) }
  if (hit >= 0) return { ...base, name: SPECIAL[hit][0], quote: SPECIAL[hit][1], special: checks[hit][1] }
  const [, name, quote] = BY_INDEX.find(([from]) => index >= from)!
  return { ...base, name, quote }
}
