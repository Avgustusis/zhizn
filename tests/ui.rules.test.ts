import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseLetter } from '../src/ui/game/letter.ts'
import { tables } from '../src/data/tables.ts'

const pages = parseLetter(readFileSync('src/data/rules/pravila_ru.md', 'utf8'))

describe('полка «Правила» — пособие Бюро (14.12)', () => {
  it('страницы пронумерованы по плану, у каждой — текст; пометки на полях отдельно; разметка разобрана', () => {
    expect(pages.length).toBeGreaterThan(0)
    pages.forEach((p, i) => expect(p.title).toMatch(new RegExp(`^${i + 1}\\. `)))
    const all = JSON.stringify(pages)
    expect(all).not.toMatch(/&#91;|\\\[|\[На полях/)
    expect(pages[0].blocks.filter((b) => b.t === 'note').length).toBeGreaterThan(0)
  })

  it('«Подготовка партии» сходится с таблицами движка: класс семьи, генетика, шкалы', () => {
    const p1 = pages[0]
    const cls = p1.blocks.find((b) => b.t === 'table' && b.head[0] === 'Финансы')
    expect(cls?.t).toBe('table')
    if (cls?.t !== 'table') return
    for (const row of cls.rows) {
      const fin = row[0].replace('−', '-').replace('+', '')
      expect(row.slice(1), `Финансы ${row[0]}`).toEqual(tables.birth.familyClass[String(Number(fin))])
    }
    const text = JSON.stringify(p1.blocks)
    expect(text).toContain('3 → −5, 4 → −4, 5 → −3, 6–7 → −2, 8–9 → −1, 10–11 → 0, 12–13 → +1, 14–15 → +2, 16 → +3, 17 → +4, 18 → +5')
    for (const [k, v] of Object.entries(tables.birth.genetics)) expect(text, `генетика ${k}`).toContain(`${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`)
    expect(text).toContain('−3 → −5, −2 → −3, −1 → −1, 0 → 0, +1 → +1, +2 → +3, +3 → +5')
    expect(tables.birth.scale5).toEqual({ '-3': -5, '-2': -3, '-1': -1, '0': 0, '1': 1, '2': 3, '3': 5 })
  })
})
