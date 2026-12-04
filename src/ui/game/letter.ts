/**
 * «Письмо Предшественника» для вкладки «Бюро» (этап 5в-3): разметка снимка reference/lore/letter_ru.md → главы и блоки.
 * Понимает ровно то, что есть в письме: заголовки частей и глав, абзацы, списки, цитаты под грифом, таблицы,
 * «[илл. …]» и заметки «На полях». Снимок обновляется из документа соавтора — экран подхватывает его сам.
 */

export type Block =
  | { t: 'p'; text: string }
  | { t: 'list'; ordered: boolean; items: { text: string; img?: string }[] }
  | { t: 'quote'; head?: string; lines: string[] }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'img'; img?: string; caption: string }
  | { t: 'note'; text: string }

export interface Chapter { part: string; title: string; blocks: Block[] }

/** Иллюстрации, которые есть в public/art: L01–L08 (без L04) — лорбук, R01–R07 — расы. */
const ART = new Set(['L01', 'L02', 'L03', 'L05', 'L06', 'L07', 'L08', 'R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07'])
export function illustration(caption: string): string | undefined {
  const code = /^(L\d\d|R\d\d)\b/.exec(caption)?.[1]
  return code && ART.has(code) ? `${code[0] === 'L' ? 'lore' : 'races'}/${code}` : undefined
}

const unescape = (s: string): string => s.replace(/&#91;/g, '[').replace(/\\\[/g, '[').replace(/\\\]/g, ']').replace(/&#93;/g, ']')
const ILL = /\s*\[илл\.\s*([^\]]+)\]\s*/

/** Строку целиком занимает «[илл. …]» — подпись без скобок. */
const wholeIll = (line: string): string | undefined => /^\[илл\.\s*([^\]]+)\]$/.exec(line.trim())?.[1]

export function parseLetter(md: string): Chapter[] {
  const lines = md.split(/\r?\n/).map(unescape)
  const out: Chapter[] = []
  let part = ''
  let titled = false
  let ch: Chapter | undefined
  let para: string[] = []
  const add = (b: Block) => { if (ch) ch.blocks.push(b) }
  const flush = () => {
    if (!para.length) return
    let text = para.join(' ').trim()
    para = []
    const note = /^\*\[На полях, от руки:\]\s*(.+?)\*?$/.exec(text)
    if (note) return add({ t: 'note', text: note[1].replace(/\*$/, '') })
    // «Образец таблицы прилагаю. [илл. С-2 …]» — у таких иллюстраций нет картинки: подпись выпадает.
    const ill = ILL.exec(text)
    if (ill) text = text.replace(ILL, ' ').trim()
    if (text) add({ t: 'p', text })
    if (ill && illustration(ill[1])) add({ t: 'img', img: illustration(ill[1]), caption: ill[1] })
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^[A-Z][a-z]{2} \d{1,2}, \d{4} · @/.test(line)) continue
    if (line.startsWith('# ')) {
      flush()
      // Первая строка — имя документа («Жизнь — Книга правил: …»), не часть письма.
      if (!titled) { titled = true; continue }
      part = line.slice(2).trim()
      ch = undefined
      continue
    }
    if (line.startsWith('## ')) { flush(); ch = { part, title: line.slice(3).trim(), blocks: [] }; out.push(ch); continue }
    if (!ch) continue
    if (!line.trim()) { flush(); continue }
    const cap = wholeIll(line)
    if (cap) { flush(); add({ t: 'img', img: illustration(cap), caption: cap }); continue }
    if (line.startsWith('>')) {
      flush()
      const q: string[] = []
      for (; i < lines.length && lines[i].startsWith('>'); i++) q.push(lines[i].replace(/^>\s?/, ''))
      i--
      const body = q.filter((x) => x.trim())
      const head = body[0]?.startsWith('**') ? body.shift()!.replace(/\*\*/g, '') : undefined
      add({ t: 'quote', ...(head ? { head } : {}), lines: body })
      continue
    }
    if (line.startsWith('|')) {
      flush()
      const rows: string[][] = []
      for (; i < lines.length && lines[i].startsWith('|'); i++) {
        const cells = lines[i].split('|').slice(1, -1).map((x) => x.trim())
        if (!cells.every((x) => /^-+$/.test(x))) rows.push(cells)
      }
      i--
      add({ t: 'table', head: rows[0] ?? [], rows: rows.slice(1) })
      continue
    }
    const li = /^(-|\d+\.)\s+(.*)$/.exec(line)
    if (li) {
      flush()
      const ordered = li[1] !== '-'
      const items: { text: string; img?: string }[] = []
      for (; i < lines.length; i++) {
        const m = /^(-|\d+\.)\s+(.*)$/.exec(lines[i])
        if (!m || (m[1] !== '-') !== ordered) break
        const ill = ILL.exec(m[2])
        const img = ill ? illustration(ill[1]) : undefined
        items.push({ text: (ill ? m[2].replace(ILL, ' ') : m[2]).trim(), ...(img ? { img } : {}) })
      }
      i--
      add({ t: 'list', ordered, items })
      continue
    }
    para.push(line.trim())
  }
  flush()
  return out.filter((c) => c.blocks.length)
}

/** Разметка внутри строки: **жирный** и *курсив* → куски для отрисовки. */
export function inline(text: string): { b?: true; i?: true; text: string }[] {
  const out: { b?: true; i?: true; text: string }[] = []
  const re = /\*\*([^*]+)\*\*|\*([^*]+)\*/g
  let at = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index) })
    out.push(m[1] !== undefined ? { b: true, text: m[1] } : { i: true, text: m[2] })
    at = m.index + m[0].length
  }
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}
