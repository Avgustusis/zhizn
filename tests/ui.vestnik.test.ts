import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CULTURES } from '../src/data/schema.ts'
import type { Culture } from '../src/engine/types.ts'
import { MAPS, RANK, placesByCountry, type Places } from '../src/ui/game/maps.ts'
import { parseArticles } from '../src/ui/game/typeset.ts'
import { ACCENT, ACCENT_RIVER, ENGRAVINGS, parseVestnik } from '../src/ui/game/vestnik.ts'

const md = readFileSync('reference/lore/vestnik_ru.md', 'utf8')
const pages = parseVestnik(md)

describe('«Вестник Академии» в шкафу Бюро (10.12)', () => {
  it('страницы по порядку журнала: обложка, от редакции, карта родин, семь статей — каждая письмом и с таблицей', () => {
    expect(pages.slice(0, 3).map((p) => p.kind)).toEqual(['обложка', 'редакция', 'карта'])
    const order: Culture[] = ['Сарды', 'Эшвины', 'Карвенцы', 'Олейцы', 'Тамирцы', 'Хаддры', 'Веллийцы']
    expect(pages.filter((p) => p.kind === 'статья').map((p) => p.culture)).toEqual(order)
    expect(pages.filter((p) => p.kind === 'статья').map((p) => p.no)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'])
    for (const c of order) {
      const at = pages.findIndex((p) => p.kind === 'статья' && p.culture === c)
      expect(pages[at + 1]).toMatchObject({ kind: 'письмом', culture: c })
      expect(pages[at + 2]).toMatchObject({ kind: 'таблица', culture: c })
    }
    expect(pages.filter((p) => p.kind === 'таблица')).toHaveLength(8)
    // Статьи для наборщика — те же семь, другие страницы журнала статьями не считаются.
    expect(parseArticles(md).map((a) => a.culture)).toEqual(order)
  })

  it('тексты: от редакции, родины на карте, подписи к гравюрам; у речных олейцев своя красная таблица', () => {
    const ed = pages[1]
    expect(ed.sub).toBe('Семь культур, один выпуск')
    expect(ed.blocks.find((b) => b.t === 'sig')).toMatchObject({ text: 'Отделение антропологии и этнографии' })
    const homes = pages[2].blocks.find((b) => b.t === 'list')
    expect(homes?.t === 'list' && homes.items).toHaveLength(7)
    const river = pages.find((p) => p.title.includes('речные'))
    expect(river?.accent).toBe(ACCENT_RIVER)
    expect(pages.find((p) => p.title.includes('озёрные'))?.accent).toBe(ACCENT['Олейцы'])
    for (const t of pages.filter((p) => p.kind === 'таблица')) {
      const imgs = t.blocks.filter((b) => b.t === 'img')
      expect(imgs.map((b) => b.t === 'img' && b.caption.split(' · ').pop()), t.title).toEqual(['семейный снимок', 'гравюра'])
      const legend = t.blocks.find((b) => b.t === 'list')
      expect(legend?.t === 'list' && legend.ordered && legend.items.length, t.title).toBe(3)
    }
  })

  it('картинки журнала лежат в public/art: обложка, карта родин, восемь снимков и восемь гравюр', () => {
    const imgs = pages.flatMap((p) => p.blocks.flatMap((b) => (b.t === 'img' ? [b.img] : [])))
    expect(imgs).toEqual(['vestnik/V00', 'vestnik/V01', ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => [`vestnik/F${n}`, `vestnik/E${n}`])])
    for (const i of imgs) expect(existsSync(`public/art/${i}.webp`), i).toBe(true)
  })

  it('гравюры в «Паспорте» — те же, что в таблицах журнала; у олейцев две', () => {
    for (const c of CULTURES) {
      const fromIssue = pages.filter((p) => p.kind === 'таблица' && p.culture === c).map((p) => p.blocks.filter((b) => b.t === 'img').map((b) => b.t === 'img' && b.img).pop())
      expect(ENGRAVINGS[c].map((e) => e.img), c).toEqual(fromIssue)
    }
    expect(ENGRAVINGS['Олейцы']).toHaveLength(2)
  })
})

describe('папка «Карты» (10.12)', () => {
  const places = JSON.parse(readFileSync('reference/lore/places_ru.json', 'utf8')) as Places

  it('три карты под новыми именами, у каждой картинка; легенды — у политико-экономической и географо-антропологической', () => {
    expect(MAPS.map((m) => m.label)).toEqual(['Политико-экономическая', 'Географо-антропологическая', 'Историко-военная'])
    for (const m of MAPS) {
      expect(existsSync(`public/art/maps/${m.code}.webp`), m.code).toBe(true)
      expect(existsSync(`public/art/maps/${m.code}-legend.webp`), m.code).toBe(!!m.legend)
    }
  })

  it('справки Бюро по местам: на поле карты, с заметкой; города культуры — у шести культур, стойбища — сардов', () => {
    const list = Object.values(places)
    expect(list.length).toBeGreaterThan(25)
    const map = MAPS.find((m) => m.places)!
    for (const p of list) {
      expect(p.x, p.name).toBeGreaterThan(0); expect(p.x, p.name).toBeLessThan(map.width)
      expect(p.y, p.name).toBeGreaterThan(0); expect(p.y, p.name).toBeLessThan(map.height)
      expect(p.note.length, p.name).toBeGreaterThan(20)
    }
    expect(list.filter((p) => p.kind === 'Город культуры').map((p) => p.culture).sort()).toEqual(CULTURES.filter((c) => c !== 'Сарды').slice().sort())
    expect(list.filter((p) => p.kind.startsWith('Стойбище')).every((p) => p.culture === 'Сарды')).toBe(true)
    // По странам: столица первой.
    for (const [country, ps] of placesByCountry(places)) if (ps.some(([, p]) => p.kind === 'Столица')) expect(ps[0][1].kind, country).toBe('Столица')
  })

  it('типы пунктов с 16.12: городков и деревень нет, у пунктов держав — «Чем живут» и «Местное»', () => {
    const list = Object.values(places)
    const known = (kind: string) => RANK.includes(kind) || /^(Стойбище|Колония)|станция$/.test(kind)
    for (const p of list) {
      expect(known(p.kind), `${p.name}: ${p.kind}`).toBe(true)
      if (['Столица', 'Город', 'ПГТ', 'Село'].includes(p.kind)) expect(p.facts.map((f) => f.k), p.name).toEqual(expect.arrayContaining(['Чем живут', 'Местное']))
    }
    const kind = (name: string) => list.find((p) => p.name === name)?.kind
    expect([kind('Счётное'), kind('Межа'), kind('Нижние Плёсы'), kind('Литейный'), kind('Солёная Коса')]).toEqual(['Город', 'ПГТ', 'Село', 'ПГТ', 'Город'])
    // Внутри страны: столица, города культуры, города, ПГТ, сёла, потом остальное.
    for (const [country, ps] of placesByCountry(places)) {
      const ranks = ps.map(([, p]) => { const i = RANK.indexOf(p.kind); return i < 0 ? RANK.length : i })
      expect(ranks, country).toEqual([...ranks].sort((a, b) => a - b))
    }
  })
})
