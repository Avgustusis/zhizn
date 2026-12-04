/**
 * Значки хода на рынке (этап 5в-5) — как на поле «Город» соавтора, блок «Ход на рынке»:
 * зелёный квадрат ■ — работа или дело, жёлтый треугольник ▲ — действие, фиолетовый ромб ◆ — рынок молодости.
 * Рисуются SVG: символы шрифтов разной высоты и в разных телефонах выглядят по-разному.
 */
import type { Slot } from '../../engine/types.ts'

const SLOT_COLOR: Record<Slot, string> = { '■': '#2E6B3A', '▲': '#E8B04A', '◆': '#5E5470' }
const SLOT_WORD: Record<Slot, string> = { '■': 'работа', '▲': 'действие', '◆': 'рынок молодости' }

/** Один значок; hollow — потраченный (контур). */
export function SlotIcon({ s, size = 12, hollow }: { s: Slot; size?: number; hollow?: boolean }) {
  const c = SLOT_COLOR[s]
  const shape = s === '■' ? <rect x="1.5" y="1.5" width="9" height="9" />
    : s === '▲' ? <path d="M6 1.2 L11 10.8 L1 10.8 Z" />
    : <path d="M6 .8 L11.2 6 L6 11.2 L.8 6 Z" />
  return (
    <svg className="g-slot" width={size} height={size} viewBox="0 0 12 12" role="img" aria-label={SLOT_WORD[s] + (hollow ? ' (потрачено)' : '')}>
      <g fill={hollow ? 'none' : c} stroke={c} strokeWidth={hollow ? 1.4 : .6} strokeLinejoin="round">{shape}</g>
    </svg>
  )
}

/** Цена варианта значками: слоты хода и Возможности («▲▲ 3 возм.»). */
export function CostChips({ cost, size = 12 }: { cost: { slots: Slot[]; price: number }; size?: number }) {
  return (
    <span className="g-cost" aria-label={`стоит: ${cost.slots.join('')}${cost.price ? `, ${cost.price} возм.` : ''}`}>
      {cost.slots.map((s, i) => <SlotIcon key={i} s={s} size={size} />)}
      {cost.price > 0 && <b>{cost.price} возм.</b>}
    </span>
  )
}
