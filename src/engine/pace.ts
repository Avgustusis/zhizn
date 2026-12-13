/**
 * Течение жизни (Август, 13.12): «Обычная» — ход на D6, 50 кругов, мировой ход раз в 5; «Насыщенная» — ход на D4,
 * 70 кругов, мировой ход раз в 7 (те же 10 мировых ходов, событий на треть больше). Числа — tables.moveDie, tables.rich.
 */
import type { Tables } from '../data/tables.ts'
import type { GameConfig } from './types.ts'

type Cfg = Pick<GameConfig, 'pace' | 'rounds' | 'span' | 'scenario'>

/** Насыщенная — только в «Были» и «Сказке»: у «Фронта» свои правила. */
export const isRich = (c: Cfg): boolean => c.pace === 'насыщенная' && !c.scenario
export const moveDieOf = (t: Tables, c: Cfg): number => (isRich(c) ? t.rich.moveDie : t.moveDie)
export const roundsPerWorldTurnOf = (t: Tables, c: Cfg): number => (isRich(c) ? t.rich.roundsPerWorldTurn : t.world.roundsPerWorldTurn)
/** Кругов в партии: задано в настройке — столько, иначе мировые ходы × круги на мировой ход. */
export const totalRounds = (t: Tables, c: Cfg): number => c.rounds ?? t.world.worldTurns[c.span] * roundsPerWorldTurnOf(t, c)
