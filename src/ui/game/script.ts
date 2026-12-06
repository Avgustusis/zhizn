/**
 * Писарь семи письменностей (этап 5г-5, Август 06.12: машинная строка паспорта — письмом культуры страны).
 * Знаки — линии «Азбуки семи письменностей» (src/data/scripts.json, tools/azbuka-glyphs.py), в единицах знака;
 * здесь — как из знаков складывается слово по правилам «Азбуки»:
 *
 * - Карвенцы, Тамирцы — слоговое письмо: блок = согласная + гласная; согласная без гласной — с «пустой гласной»,
 *   гласная без согласной — с «пустой согласной»; мягкий и твёрдый знаки — метка в том же блоке; между словами — пустая клетка.
 * - Олейцы — овалы слева направо.
 * - Сарды — знаки висят на общей черте слова (у соседних букв черта сливается).
 * - Веллийцы — сверху вниз внутри картуша с чертой под ним; картуши справа налево.
 * - Хаддры — сверху вниз на общем хребте; слова — колонками справа налево.
 * - Эшвины — справа налево, слово — одна линия: «хвост» каждой буквы подходит к началу предыдущей.
 *
 * Заглавных, знаков препинания и цифр в этих письменностях нет — пишутся только русские буквы.
 */
import type { Country, Culture } from '../../engine/types.ts'

/** Путь знака: d — линии (M L C Z), f — заливка, w — толщина, c — концы (b — срезанные, s — квадратные; иначе круглые). */
export interface GlyphPath { d: string; f?: 1; w?: number; c?: 'b' | 's' }
export interface ScriptData { ink: string; glyphs: Record<string, GlyphPath[]> }
export type Scripts = Record<Culture, ScriptData>

/** Знак на месте: пути буквы (или её половины) со сдвигом. */
export interface Placed { dx: number; dy: number; paths: GlyphPath[] }
/** Написанное: знаки, рамки (картуш), рамка всего в единицах знака. */
export interface Written { culture: Culture; placed: Placed[]; frames: GlyphPath[]; box: [number, number, number, number]; vertical: boolean }

/** Письменности, что пишут сверху вниз: в паспорте их строка — справа, а не снизу (Август, 06.12). */
export const VERTICAL: ReadonlySet<Culture> = new Set<Culture>(['Веллийцы', 'Хаддры'])

const VOWELS = new Set('аоуэыиеёюя')
const SIGNS = new Set('ьъ')
const num = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g

/** Рамка пути: по точкам (опорные точки кривых — с запасом, для раскладки этого хватает). */
export function pathBox(d: string): [number, number, number, number] {
  const v = (d.match(num) ?? []).map(Number)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i + 1 < v.length; i += 2) {
    x0 = Math.min(x0, v[i]); x1 = Math.max(x1, v[i]); y0 = Math.min(y0, v[i + 1]); y1 = Math.max(y1, v[i + 1])
  }
  return [x0, y0, x1, y1]
}
const cx = (p: GlyphPath) => { const b = pathBox(p.d); return (b[0] + b[2]) / 2 }

/** Только буквы, строчные; ё — своя буква. */
export const lettersOf = (word: string): string[] => [...word.toLowerCase()].filter((c) => /[а-яё]/.test(c))

/** Слоговые блоки: согласная, мягкий или твёрдый знак, гласная — что есть. */
interface Syllable { c?: string; v?: string; sign?: string }
export function syllables(word: string): Syllable[] {
  const out: Syllable[] = []
  let cur: Syllable | undefined
  for (const ch of lettersOf(word)) {
    if (VOWELS.has(ch)) {
      if (cur && !cur.v) cur.v = ch
      else { cur = { v: ch }; out.push(cur) }
    } else if (SIGNS.has(ch)) {
      if (cur && !cur.v && !cur.sign) cur.sign = ch
      else { cur = { sign: ch }; out.push(cur) }
    } else {
      cur = { c: ch }
      out.push(cur)
    }
  }
  return out
}

/** Слоговой блок: согласная слева (Карвенцы) или справа (Тамирцы) от черты split, гласная — с другой стороны. */
function block(s: ScriptData, sy: Syllable, split: number, vowelLeft: boolean): GlyphPath[] {
  const g = s.glyphs
  const paths: GlyphPath[] = []
  if (sy.c && sy.v) {
    const consonant = g[sy.c].filter((p) => (vowelLeft ? cx(p) >= split : cx(p) < split))
    const vowel = g[sy.v].filter((p) => (vowelLeft ? cx(p) < split : cx(p) >= split))
    paths.push(...consonant, ...vowel)
  } else if (sy.c) paths.push(...g[sy.c])
  else if (sy.v) paths.push(...g[sy.v])
  if (sy.sign) paths.push(...g[sy.sign])
  return paths
}

/** Рамка написанного: по путям знаков и рамкам, с запасом на толщину линии. */
function frame(placed: Placed[], frames: GlyphPath[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  const add = (b: [number, number, number, number], pad: number) => {
    x0 = Math.min(x0, b[0] - pad); y0 = Math.min(y0, b[1] - pad); x1 = Math.max(x1, b[2] + pad); y1 = Math.max(y1, b[3] + pad)
  }
  for (const pl of placed) for (const p of pl.paths) { const b = pathBox(p.d); add([b[0] + pl.dx, b[1] + pl.dy, b[2] + pl.dx, b[3] + pl.dy], (p.w ?? 0) / 2 + 0.02) }
  for (const p of frames) add(pathBox(p.d), (p.w ?? 0) / 2 + 0.02)
  return Number.isFinite(x0) ? [x0, y0, x1, y1] : [0, 0, 1, 1]
}

const r2 = (x: number) => Math.round(x * 1000) / 1000

/** Написать слова (через пробел) письмом культуры. */
export function write(scripts: Scripts, culture: Culture, text: string): Written {
  const s = scripts[culture]
  const words = text.split(/\s+/).map(lettersOf).filter((w) => w.length).map((w) => w.join(''))
  const placed: Placed[] = []
  const frames: GlyphPath[] = []
  switch (culture) {
    case 'Карвенцы':
    case 'Тамирцы': {
      // Слоговые: блоки слева направо; между словами — пустая клетка.
      const tam = culture === 'Тамирцы'
      const step = tam ? 1.3 : 1.2
      let x = 0
      for (const w of words) {
        for (const sy of syllables(w)) { placed.push({ dx: x, dy: 0, paths: block(s, sy, tam ? 0.21 : 0.5, tam) }); x += step }
        x += step * 0.75
      }
      break
    }
    case 'Олейцы': {
      let x = 0
      for (const w of words) {
        for (const ch of w) { placed.push({ dx: x, dy: 0, paths: s.glyphs[ch] }); x += 0.9 }
        x += 0.55
      }
      break
    }
    case 'Сарды': {
      // Черта буквы — от −0,1 до 0,8: с шагом 0,9 черты соседних букв сливаются в одну черту слова.
      let x = 0
      for (const w of words) {
        for (const ch of w) { placed.push({ dx: x, dy: 0, paths: s.glyphs[ch] }); x += 0.9 }
        x += 0.55
      }
      break
    }
    case 'Эшвины': {
      // Справа налево: «хвост» буквы (правый конец — 1,85) подходит к началу предыдущей (левый край её линии).
      let right = 0
      for (const w of words) {
        let at = right
        for (const ch of w) {
          const g = s.glyphs[ch]
          placed.push({ dx: at, dy: 0, paths: g })
          const left = Math.min(...g.filter((p) => !p.f).map((p) => pathBox(p.d)[0]))
          at += left - 1.85
        }
        right = at - 0.45
      }
      break
    }
    case 'Веллийцы': {
      // Картуш: знаки сверху вниз, рамка со скруглением и черта под ней; картуши справа налево.
      let x = 0
      for (const w of words) {
        w.split('').forEach((ch, i) => placed.push({ dx: x, dy: i * 1.0, paths: s.glyphs[ch] }))
        const h = w.length * 1.0
        const x0 = x + 0.02, x1 = x + 1.1
        const rx = 0.3
        frames.push({ d: `M${r2(x0 + rx)} -0.1L${r2(x1 - rx)} -0.1Q${r2(x1)} -0.1 ${r2(x1)} ${r2(-0.1 + rx)}L${r2(x1)} ${r2(h + 0.02 - rx)}Q${r2(x1)} ${r2(h + 0.02)} ${r2(x1 - rx)} ${r2(h + 0.02)}L${r2(x0 + rx)} ${r2(h + 0.02)}Q${r2(x0)} ${r2(h + 0.02)} ${r2(x0)} ${r2(h + 0.02 - rx)}L${r2(x0)} ${r2(-0.1 + rx)}Q${r2(x0)} -0.1 ${r2(x0 + rx)} -0.1Z`, w: 0.065 })
        frames.push({ d: `M${r2(x0 - 0.04)} ${r2(h + 0.2)}L${r2(x1 + 0.04)} ${r2(h + 0.2)}`, w: 0.065 })
        x -= 1.4
      }
      break
    }
    case 'Хаддры': {
      // Хребет буквы — от −0,1 до 0,85: с шагом 0,95 хребты сливаются; слова — колонками справа налево.
      let x = 0
      for (const w of words) {
        w.split('').forEach((ch, i) => placed.push({ dx: x, dy: i * 0.95, paths: s.glyphs[ch] }))
        x -= 1.1
      }
      break
    }
  }
  return { culture, placed, frames, box: frame(placed, frames), vertical: VERTICAL.has(culture) }
}

/** Слово на куски не длиннее max знаков, как можно ровнее: «больница» по 5 → «боль», «ница». */
export function chunks(word: string, max: number): string[] {
  const n = Math.ceil(word.length / max)
  const size = Math.ceil(word.length / n)
  return Array.from({ length: n }, (_, i) => word.slice(i * size, (i + 1) * size)).filter(Boolean)
}

/**
 * Вывеска лавки на поле «Город» (Август, 06.12: «рядом с плакатами лавок — их названия одним из типов письменности»):
 * название столбиком в узкой полосе справа от картинки, как на поле соавтора. Карвенцы и Тамирцы — по слогу в строке
 * (длинное название — по два), Олейцы — кусками до 4 знаков, Сарды и Эшвины — до 3 (в узкой полосе иначе мелко);
 * Веллийцы — картушами по 4 знака, Хаддры — колонками по 5, справа налево.
 */
export function sign(scripts: Scripts, culture: Culture, name: string): Written {
  const words = name.split(/\s+/).map((w) => lettersOf(w).join('')).filter(Boolean)
  if (VERTICAL.has(culture)) return write(scripts, culture, words.flatMap((w) => chunks(w, culture === 'Веллийцы' ? 4 : 5)).join(' '))
  let lines: string[]
  if (culture === 'Карвенцы' || culture === 'Тамирцы') {
    const bits = words.map((w) => syllables(w).map((sy) => (sy.c ?? '') + (sy.sign ?? '') + (sy.v ?? '')))
    const per = bits.flat().length > 6 ? 2 : 1
    lines = bits.flatMap((b) => Array.from({ length: Math.ceil(b.length / per) }, (_, i) => b.slice(i * per, (i + 1) * per).join('')))
  } else lines = words.flatMap((w) => chunks(w, culture === 'Олейцы' ? 4 : 3))
  // Строки одна под другой, каждая — по середине столбика.
  const placed: Placed[] = []
  let y = 0
  for (const line of lines) {
    const w = write(scripts, culture, line)
    const [x0, y0, x1, y1] = w.box
    const dx = -(x0 + x1) / 2
    for (const pl of w.placed) placed.push({ dx: pl.dx + dx, dy: pl.dy + y - y0, paths: pl.paths })
    y += y1 - y0 + 0.4
  }
  return { culture, placed, frames: [], box: frame(placed, []), vertical: false }
}

/** Что рисовать: рамка просмотра, размер в пикселях при scale пикселей на единицу знака и пути со сдвигами. */
export interface Drawing {
  viewBox: string
  width: number
  height: number
  paths: { d: string; transform?: string; fill: string; stroke: string; sw?: number; cap: 'round' | 'butt' | 'square'; join: 'round' | 'miter' }[]
}
export function drawing(w: Written, scale: number, ink: string): Drawing {
  const [x0, y0, x1, y1] = w.box
  const one = (p: GlyphPath, dx: number, dy: number) => ({
    d: p.d,
    ...(dx || dy ? { transform: `translate(${r2(dx)} ${r2(dy)})` } : {}),
    fill: p.f ? ink : 'none',
    stroke: p.w ? ink : 'none',
    ...(p.w ? { sw: p.w } : {}),
    cap: p.c === 'b' ? 'butt' as const : p.c === 's' ? 'square' as const : 'round' as const,
    join: p.c ? 'miter' as const : 'round' as const,
  })
  return {
    viewBox: `${r2(x0)} ${r2(y0)} ${r2(x1 - x0)} ${r2(y1 - y0)}`,
    width: Math.round((x1 - x0) * scale * 10) / 10,
    height: Math.round((y1 - y0) * scale * 10) / 10,
    paths: [...w.placed.flatMap((pl) => pl.paths.map((p) => one(p, pl.dx, pl.dy))), ...w.frames.map((p) => one(p, 0, 0))],
  }
}

/** Строка SVG (для проверок и печати без React). */
export function svgString(d: Drawing): string {
  const body = d.paths.map((p) => `<path d="${p.d}"${p.transform ? ` transform="${p.transform}"` : ''} fill="${p.fill}" stroke="${p.stroke}"${p.sw ? ` stroke-width="${p.sw}"` : ''} stroke-linecap="${p.cap}" stroke-linejoin="${p.join}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${d.viewBox}" width="${d.width}" height="${d.height}">${body}</svg>`
}

// ── Машинная строка паспорта (Mrz.tsx) ────────────────────────────────

/** Каким письмом паспорт: основная культура страны — своя, если она среди основных, иначе первая из них. */
export function passportCulture(issuer: Country | undefined, own: (Culture | undefined)[]): Culture | undefined {
  if (!issuer) return undefined
  return own.find((c): c is Culture => !!c && issuer.mainCultures.includes(c)) ?? issuer.mainCultures[0]
}

export type Token = { word: string } | { digits: string } | { fill: string }

/** Строки кода: тип и страна, имя; номер, страна, год рождения. */
export function mrzTokens(code: string, call: string, no: string | undefined, year: number): [Token[], Token[]] {
  const names = call.split(/[^А-Яа-яЁё]+/).map((w) => lettersOf(w).join('')).filter(Boolean)
  const line1: Token[] = [{ word: 'п' }, { fill: '<' }, { word: code }, { fill: '<<' }]
  names.forEach((w, i) => { if (i) line1.push({ fill: '<' }); line1.push({ word: w }) })
  const line2: Token[] = [...(no ? [{ digits: no }] : []), { fill: '<' }, { word: code }, { fill: '<' }, { digits: String(year) }]
  return [line1, line2]
}

