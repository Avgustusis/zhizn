/** Содержание игры для экрана партии (этап 5б): один раз на модуль, плюс поиск карты по id. */
import { loadContent } from '../../data/content.ts'
import { SEGMENTS, type Card } from '../../data/schema.ts'

export const content = loadContent()

const ALL: Card[] = Object.values(content.decks).flat()

/** Карта колоды или событие «Фронта» в виде карты (клетка трека, d10). */
export function cardById(id: string): Card | undefined {
  const c = ALL.find((x) => x.id === id)
  if (c) return c
  const e = content.front.events.find((x) => x.id === id)
  if (!e) return undefined
  const cell = content.front.cells.find((x) => x.cell === e.cell)?.title ?? ''
  return { id: e.id, n: e.n, title: e.title, text: e.text, src: `Клетка ${e.cell > 0 ? '+' : e.cell < 0 ? '−' : ''}${Math.abs(e.cell)} «${cell}», D10 = ${e.n} · ${e.src}`, kind: 'Б', tags: e.tags, effect: e.effect }
}

/** Действие рынка по id варианта («…@знакомство» — то же действие по знакомству). */
export const actionById = (id: string) => content.actions.find((a) => a.id === id.replace(/@знакомство$/, ''))

/** «№ 279255 «Рыбак Забытых Квитанций»» → номер и позывной; иное имя — целиком в позывной. */
export function splitName(name: string): { no?: string; call: string } {
  const m = name.match(/^№\s*(\d+)\s*«(.+)»\s*$/)
  return m ? { no: m[1], call: m[2] } : { call: name }
}

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

/**
 * Возраст героя по отрезку и клетке (tables.age, Август 04.12): доля пройденных клеток отрезка в его годах.
 * Прошедший финал — конец Древности. Год Счёта — 312 + возраст; до рождения — 312.
 */
export function ageOf(p: { seg: number; cell: number; finished?: boolean }): number {
  const span = content.tables.age.span
  if (p.finished) return span['Древность'][1]
  const [from, to] = span[SEGMENTS[Math.max(0, Math.min(p.seg, SEGMENTS.length - 1))]]
  const cells = content.board.segments[p.seg]?.cells.length ?? 30
  return Math.floor(from + ((to - from) * Math.max(0, p.cell)) / cells)
}
export const yearOf = (p?: { seg: number; cell: number; finished?: boolean }): number => content.tables.age.year + (p ? ageOf(p) : 0)
