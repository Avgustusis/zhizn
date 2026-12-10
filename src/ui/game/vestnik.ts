/**
 * «Вестник Академии · спецвыпуск» в шкафу Бюро (Август, 10.12): страницы журнала из снимка reference/lore/vestnik_ru.md
 * (собирает tools/vestnik-snapshot.py). Статьи письмами культур игра набирает сама (typeset.ts), картинки — public/art/vestnik.
 */
import { CULTURES } from '../../data/schema.ts'
import type { Culture } from '../../engine/types.ts'

/** Цвет культуры — как на страницах журнала (--acc); у речных олейцев своя таблица, красная. */
export const ACCENT: Record<Culture, string> = { 'Сарды': '#2E93AE', 'Эшвины': '#8A6418', 'Карвенцы': '#7B5EA7', 'Олейцы': '#2F6FA8', 'Тамирцы': '#34497A', 'Хаддры': '#C25A1E', 'Веллийцы': '#B0306A' }
export const ACCENT_RIVER = '#A8322B'
/** Цвет редакции (обложка, «От редакции», карта родин). */
export const ACCENT_ED = '#4E6B4A'
export const INK = '#22211f'
/** «письмом сардов» */
export const GEN: Record<Culture, string> = { 'Сарды': 'сардов', 'Эшвины': 'эшвинов', 'Карвенцы': 'карвенцев', 'Олейцы': 'олейцев', 'Тамирцы': 'тамирцев', 'Хаддры': 'хаддров', 'Веллийцы': 'веллийцев' }

export type VBlock =
  | { t: 'h'; text: string }
  | { t: 'p'; text: string }
  | { t: 'sig'; text: string }
  | { t: 'img'; img: string; caption: string }
  | { t: 'list'; ordered: boolean; items: string[] }

export type VKind = 'обложка' | 'редакция' | 'карта' | 'статья' | 'письмом' | 'таблица'
export interface VPage {
  kind: VKind
  title: string
  sub?: string
  lead?: string
  culture?: Culture
  /** Номер статьи римскими цифрами (I…VII) — рубрика «Народы Обитаемых земель · I». */
  no?: string
  accent: string
  blocks: VBlock[]
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
const cultureIn = (s: string): Culture | undefined => CULTURES.find((c) => s.includes(c))

function kindOf(title: string): VKind {
  if (title === 'Обложка') return 'обложка'
  if (title === 'От редакции') return 'редакция'
  if (title.startsWith('Письмом ')) return 'письмом'
  if (title.startsWith('Таблица ')) return 'таблица'
  if ((CULTURES as readonly string[]).includes(title)) return 'статья'
  return 'карта'
}

/** Страницы журнала по порядку. */
export function parseVestnik(md: string): VPage[] {
  const out: VPage[] = []
  let cur: VPage | undefined
  let last: Culture | undefined
  let n = 0
  const add = (b: VBlock) => {
    if (!cur) return
    const prev = cur.blocks[cur.blocks.length - 1]
    if (b.t === 'list' && prev?.t === 'list' && prev.ordered === b.ordered) prev.items.push(...b.items)
    else cur.blocks.push(b)
  }
  for (const raw of md.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const h = /^(#{2,4}) (.+)$/.exec(line)
    if (h?.[1] === '##') {
      const title = h[2]
      const kind = kindOf(title)
      const culture = kind === 'статья' ? (title as Culture) : kind === 'письмом' ? last : kind === 'таблица' ? cultureIn(title) : undefined
      if (kind === 'статья') { last = culture; n++ }
      const accent = !culture ? ACCENT_ED : title.includes('речные') ? ACCENT_RIVER : ACCENT[culture]
      cur = { kind, title, accent, blocks: [], ...(culture ? { culture } : {}), ...(kind === 'статья' ? { no: ROMAN[n - 1] } : {}) }
      out.push(cur)
      continue
    }
    if (!cur) continue
    if (h?.[1] === '###') { cur.sub = h[2]; continue }
    if (h) { add({ t: 'h', text: h[2] }); continue }
    if (line.startsWith('> ')) { cur.lead = line.slice(2); continue }
    const ill = /^\[илл\. ([^\s\]]+)(?: — (.+))?\]$/.exec(line)
    if (ill) { add({ t: 'img', img: ill[1], caption: ill[2] ?? '' }); continue }
    const li = /^(- |\d+\. )(.+)$/.exec(line)
    if (li) { add({ t: 'list', ordered: li[1] !== '- ', items: [li[2]] }); continue }
    const sig = /^\*([^*].*)\*$/.exec(line)
    if (sig) { add({ t: 'sig', text: sig[1] }); continue }
    add({ t: 'p', text: line })
  }
  return out
}

/**
 * Гравюры таблиц по культурам — без снимка журнала, чтобы «Паспорт» не грузил его ради картинки. Порядок таблиц —
 * tools/vestnik-snapshot.py (E1…E8); тест сверяет со снимком.
 */
export const ENGRAVINGS: Record<Culture, { img: string; label: string }[]> = {
  'Сарды': [{ img: 'vestnik/E1', label: 'Таблица I' }],
  'Эшвины': [{ img: 'vestnik/E2', label: 'Таблица II' }],
  'Карвенцы': [{ img: 'vestnik/E3', label: 'Таблица III' }],
  'Олейцы': [{ img: 'vestnik/E4', label: 'Таблица IV·1 · озёрные' }, { img: 'vestnik/E5', label: 'Таблица IV·2 · речные' }],
  'Тамирцы': [{ img: 'vestnik/E6', label: 'Таблица V' }],
  'Хаддры': [{ img: 'vestnik/E7', label: 'Таблица VI' }],
  'Веллийцы': [{ img: 'vestnik/E8', label: 'Таблица VII' }],
}
