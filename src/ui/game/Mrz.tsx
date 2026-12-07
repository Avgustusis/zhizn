/**
 * Машинная строка паспорта письмом культуры страны (Август, 06.12): буквы — письмом одной из основных культур страны,
 * гражданином которой герой (если среди них его культура — ею); с новым гражданством — письмо новой страны.
 * Цифр и знаков в семи письменностях нет: номер и год — цифрами Бюро, заполнитель «<» — машинный.
 * Письмо сверху вниз (Веллийцы, Хаддры) — двумя колонками справа, остальные — двумя строками снизу; Эшвины — справа налево.
 */
import type { Culture, Country } from '../../engine/types.ts'
import { drawing, lettersOf, mrzTokens, passportCulture, VERTICAL, write, type Scripts, type Token } from './script.ts'
import { useScripts } from './scriptsData.ts'

/** Масштаб — пикселей на единицу знака: строки письма примерно одной высоты. */
const SCALE: Record<Culture, number> = { 'Карвенцы': 11, 'Тамирцы': 10, 'Олейцы': 11, 'Сарды': 10, 'Эшвины': 6.5, 'Веллийцы': 10, 'Хаддры': 12 }

/**
 * Вертикальная строка (Веллийцы, Хаддры) — столбиком справа: знаки мельче, чтобы самая длинная строка уложилась
 * в высоту страницы (Август 07.12: на телефоне знаки уходили под край паспорта). Высота столбика — VCOLUMN точек.
 */
const VCOLUMN = 270
function verticalScale(scripts: Scripts, culture: Culture, lines: Token[][]): number {
  const units = (l: Token[]) => l.reduce((s, t) => s + ('word' in t ? (() => { const b = write(scripts, culture, t.word).box; return b[3] - b[1] })() : 'digits' in t ? t.digits.length * 0.9 : t.fill.length * 0.8) + 0.4, 0)
  const tallest = Math.max(...lines.map(units))
  return Math.max(4.5, Math.min(SCALE[culture], VCOLUMN / tallest))
}

function Word({ scripts, culture, text, scale }: { scripts: Scripts; culture: Culture; text: string; scale?: number }) {
  const d = drawing(write(scripts, culture, text), scale ?? SCALE[culture], scripts[culture].ink)
  return (
    <svg className="g-mrz-word" viewBox={d.viewBox} width={d.width} height={d.height} aria-hidden>
      {d.paths.map((p, i) => <path key={i} d={p.d} transform={p.transform} fill={p.fill} stroke={p.stroke} strokeWidth={p.sw} strokeLinecap={p.cap} strokeLinejoin={p.join} />)}
    </svg>
  )
}

export function ScriptMrz({ issuer, own, call, no, year, fallback }: { issuer?: Country; own: (Culture | undefined)[]; call: string; no?: string; year: number; fallback: string[] }) {
  const scripts = useScripts()
  const culture = passportCulture(issuer, own)
  if (!culture || !scripts) return <div className="g-pp-mrz" aria-hidden>{fallback.map((l, i) => <p key={i}>{l}</p>)}</div>
  const code = lettersOf(issuer!.name).slice(0, 3).join('')
  const lines = mrzTokens(code, call, no, year)
  const vertical = VERTICAL.has(culture)
  const scale = vertical ? verticalScale(scripts, culture, lines) : undefined
  const item = (t: Token, i: number) => ('word' in t ? <Word key={i} scripts={scripts} culture={culture} text={t.word} scale={scale} />
    : 'digits' in t ? <b key={i} className="g-mrz-digits">{t.digits}</b> : <i key={i} className="g-mrz-fill">{t.fill}</i>)
  return (
    <div className={'g-pp-mrz g-mrz-script' + (vertical ? ' vertical' : '') + (culture === 'Эшвины' ? ' rtl' : '')} aria-label={`машинная строка: письмо — ${culture}`} title={`Письмо: ${culture}`}>
      {lines.map((l, i) => <p key={i}>{l.map(item)}<i className="g-mrz-fill rest">{'<'.repeat(40)}</i></p>)}
    </div>
  )
}
