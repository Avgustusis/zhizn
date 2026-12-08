/**
 * На чём лежат кости (Август, 08.12): дома — поле в рамке нард; на фронте — по положению участка: наступаем (метка +2 и
 * дальше) — раскрытый трофейный портсигар; стоим на линии (−1…+1) — пустая консервная банка из пайка; отступаем (−2 и
 * ниже) — тарелка, выбитая из донца артиллерийской гильзы. Печать на фронте — «Полевая почта».
 */
import { createContext } from 'react'
import type { GameState, Player } from '../../engine/types.ts'

export type Tray = 'нарды' | 'портсигар' | 'банка' | 'гильза'

export const TrayContext = createContext<Tray>('нарды')

/** Клетка трека со своего края: +7 — своя «ПОБЕДА!», −7 — «Разгром» (как cellFor в движке). */
export const frontCell = (s: GameState, p: Player): number | undefined => {
  const w = s.war
  if (!w || p.inst?.kind !== 'фронт' || p.inst.war !== w.n || p.inst.side === undefined) return undefined
  return p.inst.side === 0 ? w.mark : -w.mark
}

export function trayOf(s: GameState, p: Player | undefined): Tray {
  const c = p ? frontCell(s, p) : undefined
  if (c === undefined) return 'нарды'
  return c >= 2 ? 'портсигар' : c <= -2 ? 'гильза' : 'банка'
}

/** Вопрос «Тактика?» солдата — его ведёт лист приказа (Front.tsx). */
export const isFrontOrder = (req: { type: string; options: { id: string }[] } | null): boolean => !!req && req.type === 'фронт' && req.options.some((o) => o.id === 'атака')

/** Чья печать на листе броска: Бюро переписи — дома, полевая почта — на фронте. */
export const sealRing = (t: Tray): [string, string] => (t === 'нарды' ? ['БЮРО ПЕРЕПИСИ', 'БРОСОК ЗАВЕРЕН'] : ['ПОЛЕВАЯ ПОЧТА', 'БРОСОК ЗАВЕРЕН'])
