/**
 * Таблица знаков семи письменностей (src/data/scripts.json, 180 КБ) — отдельным файлом: грузится один раз за сеанс,
 * когда впервые нужна (паспорт — машинная строка, «Город» — вывески лавок).
 */
import { useEffect, useState } from 'react'
import type { Scripts } from './script.ts'
import scriptsUrl from '../../data/scripts.json?url'

let cache: Scripts | undefined
let loading: Promise<Scripts> | undefined

export function useScripts(): Scripts | undefined {
  const [s, setS] = useState(cache)
  useEffect(() => {
    if (cache) return
    loading ??= fetch(scriptsUrl).then((r) => r.json() as Promise<Scripts>).then((x) => (cache = x))
    let live = true
    void loading.then((x) => { if (live) setS(x) }, () => { loading = undefined })
    return () => { live = false }
  }, [])
  return s
}
