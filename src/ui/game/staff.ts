/**
 * Служащий Бюро на обложке дела при передаче хода (Август, 14.12): портрет того, кто держит телефон, — из 16 служебных
 * портретов Бюро (public/art/portraits/bureau, tools/portraits.py). Пол служащего выбирает сам человек на бланке начала
 * («Кто вы?» — переписчица или переписчик улиц), у ИИ — случайно.
 *
 * Служба растёт с мировыми часами (выслуга): переписчик улиц → старший переписчик участка → окружной ревизор →
 * инспектор переписи → главный инспектор страны. Генеральный инспектор Бюро (6) — только в «Роде», во второй половине
 * последней жизни (Август, 14.12); «Рода» пока нет, поэтому в одной жизни потолок — 5. Пока герой этого игрока на
 * фронте, на обложке — боец ударной группы Бюро (7). Агент разведывательно-диверсионной группы (8) — ждёт решения.
 */
import type { GameState, SeatConfig } from '../../engine/types.ts'

const TITLES: [string, string][] = [
  ['Переписчик улиц', 'Переписчица улиц'],
  ['Старший переписчик участка', 'Старшая переписчица участка'],
  ['Окружной ревизор', 'Окружной ревизор'],
  ['Инспектор переписи', 'Инспектор переписи'],
  ['Главный инспектор страны', 'Главный инспектор страны'],
  ['Генеральный инспектор Бюро', 'Генеральный инспектор Бюро'],
  ['Боец ударной группы Бюро', 'Боец ударной группы Бюро'],
  ['Агент разведывательно-диверсионной группы', 'Агент разведывательно-диверсионной группы'],
]

/** Ступень службы по мировым часам: 1…5 в одной жизни (6 — только «Род», см. выше). */
export function staffStep(s: GameState): number {
  const total = s.config.span === 'lineage' ? 20 : 10
  return Math.min(5, 1 + Math.floor((s.worldTurns * 5) / total))
}

export interface Staff { img: string; title: string; step: number }

/** Кто держит дело этого места: портрет и должность. */
export function staffOf(s: GameState, seat: number): Staff | undefined {
  const sex = s.config.seats[seat]?.inspector
  if (!sex) return undefined
  const front = s.players[seat]?.inst?.kind === 'фронт'
  const step = front ? 7 : staffStep(s)
  return { step, img: `portraits/bureau/${String(step).padStart(2, '0')}-${sex === 'ж' ? 'f' : 'm'}`, title: TITLES[step - 1][sex === 'ж' ? 1 : 0] }
}

/** Стартовые портреты для вопроса «Кто вы?» на бланке начала. */
export const STARTERS: { sex: NonNullable<SeatConfig['inspector']>; img: string; title: string }[] = [
  { sex: 'ж', img: 'portraits/bureau/01-f', title: TITLES[0][1] },
  { sex: 'м', img: 'portraits/bureau/01-m', title: TITLES[0][0] },
]
