/**
 * Машинная строка паспорта письмом культуры страны (Август, 06.12): буквы — письмом одной из основных культур страны,
 * гражданином которой герой (если среди них его культура — ею); с новым гражданством — письмо новой страны.
 * Цифр и знаков в семи письменностях нет: номер и год — цифрами Бюро, заполнитель «<» — машинный.
 * Письмо сверху вниз (Веллийцы, Хаддры) — двумя колонками справа, остальные — двумя строками снизу; Эшвины — справа налево.
 */
import { useEffect, useState } from 'react'
import type { Culture, Country } from '../../engine/types.ts'
import { drawing, lettersOf, mrzTokens, passportCulture, VERTICAL, write, type Scripts, type Token } from './script.ts'
// Таблица знаков — отдельным файлом: грузится только при первом открытии паспорта.
import scriptsUrl from '../../data/scripts.json?url'

let cache: Scripts | undefined
let loading: Promise<Scripts> | undefined
/** Таблица знаков грузится только при первом открытии паспорта (180 КБ). */
function useScripts(): Scripts | undefined {
  const [s, setS] = useState(cache)
  useEffect(() => {
    if (cache) return
    loading ??= fetch(scriptsUrl).then((r) => r.json() as Promise<Scripts>).then((x) => (cache = x))
    let live = true
    void loading.then((x) => { if (live) setS(x) })
    return () => { live = false }
  }, [])
  return s
}

/** Масштаб — пикселей на единицу знака: строки письма примерно одной высоты. */
const SCALE: Record<Culture, number> = { 'Карвенцы': 11, 'Тамирцы': 10, 'Олейцы': 11, 'Сарды': 10, 'Эшвины': 6.5, 'Веллийцы': 10, 'Хаддры': 12 }

function Word({ scripts, culture, text }: { scripts: Scripts; culture: Culture; text: string }) {
  const d = drawing(write(scripts, culture, text), SCALE[culture], scripts[culture].ink)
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
  const item = (t: Token, i: number) => ('word' in t ? <Word key={i} scripts={scripts} culture={culture} text={t.word} />
    : 'digits' in t ? <b key={i} className="g-mrz-digits">{t.digits}</b> : <i key={i} className="g-mrz-fill">{t.fill}</i>)
  return (
    <div className={'g-pp-mrz g-mrz-script' + (vertical ? ' vertical' : '') + (culture === 'Эшвины' ? ' rtl' : '')} aria-label={`машинная строка: письмо — ${culture}`} title={`Письмо: ${culture}`}>
      {lines.map((l, i) => <p key={i}>{l.map(item)}<i className="g-mrz-fill rest">{'<'.repeat(40)}</i></p>)}
    </div>
  )
}
