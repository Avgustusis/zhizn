import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CULTURES } from '../src/data/schema.ts'
import type { Scripts } from '../src/ui/game/script.ts'
import { fitUnit, pageSvg, parseArticles, typeset, wordsOf } from '../src/ui/game/typeset.ts'

const scripts = JSON.parse(readFileSync('src/data/scripts.json', 'utf8')) as Scripts
const articles = parseArticles(readFileSync('reference/lore/vestnik_ru.md', 'utf8'))
const W = 518, H = 660

describe('Наборщик: статьи «Вестника Академии» письмами культур (Август, 10.12)', () => {
  it('снимок статей: семь культур в порядке журнала, у каждой название, подзаголовок, вводка и разделы', () => {
    expect(articles.map((a) => a.culture)).toEqual(['Сарды', 'Эшвины', 'Карвенцы', 'Олейцы', 'Тамирцы', 'Хаддры', 'Веллийцы'])
    expect([...articles.map((a) => a.culture)].sort()).toEqual([...CULTURES].sort())
    for (const a of articles) {
      expect(a.blocks.slice(0, 3).map((b) => b.kind)).toEqual(['название', 'подзаголовок', 'вводка'])
      expect(a.blocks.filter((b) => b.kind === 'раздел').map((b) => b.text)).toContain('Имена')
    }
  })

  it('слова для письма: только буквы, строчные; дефис — граница слов', () => {
    expect(wordsOf('Костяные очки-щели от «снежного» блеска, рукавицы.')).toEqual(['костяные', 'очки', 'щели', 'от', 'снежного', 'блеска', 'рукавицы'])
  })

  it('каждое слово стоит ровно один раз и не выходит за поле 518 × 660 — в обоих наборах, у всех семи', () => {
    for (const a of articles) {
      const words = a.blocks.reduce((n, b) => n + wordsOf(b.text).length, 0)
      for (const n of [1, 2]) {
        const unit = fitUnit(scripts, a, n, W, H)
        const lay = typeset(scripts, a, unit, W, H)
        expect(lay.pages.length, `${a.culture}, ${n}`).toBeLessThanOrEqual(n)
        expect(typeset(scripts, a, unit + 0.3, W, H).pages.length, `${a.culture}: кегль подобран точно`).toBeGreaterThan(n)
        expect(lay.pages.flat().length).toBe(words)
        for (const it of lay.pages.flat()) {
          const [x0, y0, x1, y1] = it.w.box
          expect(it.x).toBeGreaterThanOrEqual(-0.01)
          expect(it.y).toBeGreaterThanOrEqual(-0.01)
          expect(it.x + (x1 - x0) * it.scale).toBeLessThanOrEqual(W + 0.01)
          expect(it.y + (y1 - y0) * it.scale).toBeLessThanOrEqual(H + 0.01)
        }
      }
    }
  })

  it('направление: Эшвины — от правого края, Веллийцы и Хаддры — первая колонка справа, остальные — от левого края', () => {
    for (const a of articles) {
      const lay = typeset(scripts, a, 10, W, H)
      const first = lay.pages[0][0]
      const right = first.x + (first.w.box[2] - first.w.box[0]) * first.scale
      if (a.culture === 'Эшвины' || a.culture === 'Веллийцы' || a.culture === 'Хаддры') expect(right, a.culture).toBeGreaterThan(W - 40)
      else expect(first.x, a.culture).toBeLessThan(1)
    }
  })

  it('страница — SVG поля 518 × 660 без фона: название и разделы цветом культуры', () => {
    const lay = typeset(scripts, articles[0], 12, W, H)
    const svg = pageSvg(lay.pages[0], W, H, '#22211f', '#2E93AE')
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 518 660" width="518" height="660">/)
    expect(svg).not.toContain('<rect')
    expect(svg).toContain('#2E93AE')
    expect(svg).toContain('#22211f')
  })
})
