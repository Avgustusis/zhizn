/**
 * Наборщик семи письменностей (Август, 10.12: статьи «Вестника Академии» письмом каждой культуры). Писарь (script.ts)
 * пишет слово; наборщик раскладывает статью по полю страницы: строки, разделы, перенос на следующую страницу.
 *
 * - Слева направо, строками сверху вниз: Карвенцы, Тамирцы, Олейцы, Сарды. Справа налево, строками сверху вниз: Эшвины
 *   (строка прижата к правому краю).
 * - Сверху вниз: Веллийцы (картуши) и Хаддры (хребты). «Азбука» говорит о слове: картуши и колонки идут справа налево.
 *   В длинном тексте слова стоят друг под другом в колонке (у Хаддров разрыв хребта — пробел), колонки — справа налево.
 * - Каждый блок (название, подзаголовок, вводка, раздел, абзац) — с новой строки или новой колонки. Заглавных и знаков
 *   препинания в письменностях нет, поэтому название — крупнее, название и разделы — цветом.
 * - Дефис не пишут («Азбука»): «очки-щели» — два слова.
 */
import type { Culture } from '../../engine/types.ts'
import { CULTURES } from '../../data/schema.ts'
import { drawing, lettersOf, VERTICAL, write, type Scripts, type Written } from './script.ts'

export type BlockKind = 'название' | 'подзаголовок' | 'вводка' | 'раздел' | 'абзац'
export interface Block { kind: BlockKind; text: string }
export interface Article { culture: Culture; blocks: Block[] }

/** Слова для письма: только буквы, дефис — граница слов. */
export const wordsOf = (text: string): string[] => text.split(/[\s\-‐–—]+/).map((w) => lettersOf(w).join('')).filter(Boolean)

/**
 * Статьи из снимка «Вестника» (reference/lore/vestnik_ru.md): «## культура» — название, «### …» — подзаголовок,
 * «> …» — вводка, «#### …» — раздел, остальное — абзацы. Другие страницы журнала («## От редакции», «## Таблица I · …»)
 * статьями не считаются.
 */
export function parseArticles(md: string): Article[] {
  const out: Article[] = []
  let cur: Article | undefined
  for (const raw of md.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const h = /^(#{2,4}) (.+)$/.exec(line)
    if (h && h[1] === '##') {
      cur = (CULTURES as readonly string[]).includes(h[2]) ? { culture: h[2] as Culture, blocks: [{ kind: 'название', text: h[2] }] } : undefined
      if (cur) out.push(cur)
      continue
    }
    if (!cur) continue
    if (h) cur.blocks.push({ kind: h[1] === '###' ? 'подзаголовок' : 'раздел', text: h[2] })
    else if (line.startsWith('> ')) cur.blocks.push({ kind: 'вводка', text: line.slice(2) })
    else cur.blocks.push({ kind: 'абзац', text: line })
  }
  return out
}

/** Кегль блока (к основному) и отступ перед ним (в шагах строки или колонки основного кегля). */
const LOOK: Record<BlockKind, { k: number; before: number; accent: boolean }> = {
  'название': { k: 1.7, before: 0, accent: true },
  'подзаголовок': { k: 1.25, before: 0.15, accent: false },
  'вводка': { k: 1, before: 0.55, accent: false },
  'раздел': { k: 1, before: 0.75, accent: true },
  'абзац': { k: 1, before: 0.1, accent: false },
}

/** Пробел между словами, просвет между строками (колонками) и шаг строки — в единицах знака. */
const GAP: Record<Culture, number> = { 'Карвенцы': 0.9, 'Тамирцы': 0.95, 'Олейцы': 0.55, 'Сарды': 0.55, 'Эшвины': 0.45, 'Веллийцы': 0.35, 'Хаддры': 0.9 }
const LEAD: Record<Culture, number> = { 'Карвенцы': 0.45, 'Тамирцы': 0.45, 'Олейцы': 0.4, 'Сарды': 0.4, 'Эшвины': 0.3, 'Веллийцы': 0.32, 'Хаддры': 0.3 }

/** Слово на странице: что написано, где (левый верх рамки слова, px), во сколько раз крупнее основного, цветом ли. */
export interface Set1 { w: Written; x: number; y: number; scale: number; accent: boolean }
export interface Layout { culture: Culture; unit: number; width: number; height: number; pages: Set1[][] }

/** Написанные слова — один раз на письмо: подбор кегля набирает статью десятки раз. */
const memo = new WeakMap<Scripts, Map<string, Written>>()
function written(scripts: Scripts, c: Culture, word: string): Written {
  let m = memo.get(scripts)
  if (!m) { m = new Map(); memo.set(scripts, m) }
  const key = `${c}|${word}`
  let w = m.get(key)
  if (!w) { w = write(scripts, c, word); m.set(key, w) }
  return w
}

/** Поперечник письма: общая полоса строки (или колонки) по всем словам — чтобы слова стояли на одной линии. */
function band(ws: Written[], vertical: boolean): [number, number] {
  let a = Infinity, b = -Infinity
  for (const w of ws) { a = Math.min(a, vertical ? w.box[0] : w.box[1]); b = Math.max(b, vertical ? w.box[2] : w.box[3]) }
  return [a, b]
}

/**
 * Набрать статью: unit — пикселей на единицу знака основного кегля, поле width × height. Возвращает страницы со словами.
 */
export function typeset(scripts: Scripts, a: Article, unit: number, width: number, height: number): Layout {
  const c = a.culture
  const vertical = VERTICAL.has(c)
  const rtl = c === 'Эшвины'
  const blocks = a.blocks.map((b) => ({ b, ws: wordsOf(b.text).map((w) => written(scripts, c, w)) }))
  const [lo, hi] = band(blocks.flatMap((x) => x.ws), vertical)
  const pitch = hi - lo + LEAD[c]
  const pages: Set1[][] = [[]]
  const page = () => pages[pages.length - 1]
  const newPage = () => { pages.push([]) }
  if (!vertical) {
    let y = 0
    let first = true
    for (const { b, ws } of blocks) {
      const look = LOOK[b.kind]
      const s = unit * look.k
      const line = pitch * s
      if (!first) y += look.before * pitch * unit
      if (y + line > height + 1e-6 && page().length) { newPage(); y = 0 }
      first = false
      let x = 0
      for (const w of ws) {
        const len = (w.box[2] - w.box[0]) * s
        if (x > 0 && x + len > width + 1e-6) {
          x = 0
          y += line
          if (y + line > height + 1e-6) { newPage(); y = 0 }
        }
        // Левый верх рамки слова: по горизонтали — его рамка, по вертикали — общая полоса строки.
        const left = rtl ? width - x - len : x
        page().push({ w, x: left, y: y + (w.box[1] - lo) * s, scale: s, accent: look.accent })
        x += len + GAP[c] * s
      }
      y += line
    }
  } else {
    let right = width
    let first = true
    for (const { b, ws } of blocks) {
      const look = LOOK[b.kind]
      const s = unit * look.k
      const col = pitch * s
      if (!first) right -= look.before * pitch * unit
      if (right - col < -1e-6 && page().length) { newPage(); right = width }
      first = false
      let y = 0
      for (const w of ws) {
        const len = (w.box[3] - w.box[1]) * s
        if (y > 0 && y + len > height + 1e-6) {
          y = 0
          right -= col
          if (right - col < -1e-6) { newPage(); right = width }
        }
        page().push({ w, x: right - col + (w.box[0] - lo) * s, y, scale: s, accent: look.accent })
        y += len + GAP[c] * s
      }
      right -= col
    }
  }
  return { culture: c, unit, width, height, pages: pages.filter((p) => p.length) }
}

/** Самый крупный кегль (пикселей на единицу знака, с шагом 0,1), при котором статья встаёт не больше чем на n страниц. */
export function fitUnit(scripts: Scripts, a: Article, n: number, width: number, height: number): number {
  let lo = 2, hi = 80
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (typeset(scripts, a, mid, width, height).pages.length <= n) lo = mid
    else hi = mid
  }
  return Math.floor(lo * 10) / 10
}

const r2 = (x: number) => Math.round(x * 100) / 100

/** Страница набора — SVG поля width × height с прозрачным фоном: основной текст ink, название и разделы — accent. */
export function pageSvg(page: Set1[], width: number, height: number, ink: string, accent: string): string {
  const body = page.map((it) => {
    const d = drawing(it.w, 1, it.accent ? accent : ink)
    const tx = r2(it.x - it.w.box[0] * it.scale), ty = r2(it.y - it.w.box[1] * it.scale)
    const paths = d.paths.map((p) => `<path d="${p.d}"${p.transform ? ` transform="${p.transform}"` : ''} fill="${p.fill}" stroke="${p.stroke}"${p.sw ? ` stroke-width="${p.sw}"` : ''} stroke-linecap="${p.cap}" stroke-linejoin="${p.join}"/>`).join('')
    return `<g transform="translate(${tx} ${ty}) scale(${r2(it.scale)})">${paths}</g>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>`
}
