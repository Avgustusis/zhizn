/**
 * Писарь семи письменностей (этап 5г-5): знаки «Азбуки» (src/data/scripts.json) и сборка слова по правилам каждого письма.
 * Машинная строка паспорта — письмом основной культуры страны гражданства (Август, 06.12).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CULTURES } from '../src/data/schema.ts'
import type { Country } from '../src/engine/types.ts'
import { chunks, lettersOf, mrzTokens, passportCulture, pathBox, sign, syllables, VERTICAL, write, type Scripts } from '../src/ui/game/script.ts'
import { PLACES, SIGN } from '../src/ui/game/city.ts'

const scripts = JSON.parse(readFileSync('src/data/scripts.json', 'utf8')) as Scripts
const ABC = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'
const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(0.02)

describe('Письмена «Азбуки»: знаки', () => {
  it('у каждой из семи культур — все 33 буквы, у каждой буквы есть линии', () => {
    expect(Object.keys(scripts).sort()).toEqual([...CULTURES].sort())
    for (const c of CULTURES) for (const ch of ABC) {
      expect(scripts[c].glyphs[ch]?.length, `${c} ${ch}`).toBeGreaterThan(0)
      for (const p of scripts[c].glyphs[ch]) expect(p.f || p.w, `${c} ${ch}: ни заливки, ни линии`).toBeTruthy()
    }
  })

  it('у каждой буквы свой знак: в одной письменности две буквы не пишутся одинаково («Азбука», общие правила)', () => {
    for (const c of CULTURES) {
      const forms = ABC.split('').map((ch) => JSON.stringify(scripts[c].glyphs[ch].map((p) => p.d).sort()))
      expect(new Set(forms).size, c).toBe(33)
    }
  })
})

describe('Писарь: слово по правилам письма', () => {
  it('слоги: согласная, мягкий/твёрдый знак, гласная; согласная без гласной и гласная без согласной — свои блоки', () => {
    expect(syllables('бродяга')).toEqual([{ c: 'б' }, { c: 'р', v: 'о' }, { c: 'д', v: 'я' }, { c: 'г', v: 'а' }])
    expect(syllables('мелкой')).toEqual([{ c: 'м', v: 'е' }, { c: 'л' }, { c: 'к', v: 'о' }, { c: 'й' }])
    expect(syllables('льи')).toEqual([{ c: 'л', sign: 'ь', v: 'и' }])
    expect(syllables('аурелион')).toEqual([{ v: 'а' }, { v: 'у' }, { c: 'р', v: 'е' }, { c: 'л', v: 'и' }, { v: 'о' }, { c: 'н' }])
    expect(lettersOf('Звёздный Пепел-2')).toEqual([...'звёздныйпепел'])
  })

  it('Карвенцы: блок «ко» — фигура «к» слева и столбик «о» справа, без «пустой гласной» и «пустой согласной»', () => {
    const w = write(scripts, 'Карвенцы', 'ко')
    expect(w.placed).toHaveLength(1)
    const ds = w.placed[0].paths.map((p) => p.d)
    const k = scripts['Карвенцы'].glyphs['к']
    const o = scripts['Карвенцы'].glyphs['о']
    const cx = (d: string) => { const b = pathBox(d); return (b[0] + b[2]) / 2 }
    expect(ds.sort()).toEqual([...k.filter((p) => cx(p.d) < 0.5), ...o.filter((p) => cx(p.d) >= 0.5)].map((p) => p.d).sort())
    expect(write(scripts, 'Карвенцы', 'к').placed[0].paths).toEqual(k)
  })

  it('Тамирцы: в блоке приставка гласной слева, рамка согласной справа; мягкий знак — уголок у того же блока', () => {
    const w = write(scripts, 'Тамирцы', 'ли')
    expect(w.placed).toHaveLength(1)
    const soft = write(scripts, 'Тамирцы', 'льи')
    expect(soft.placed).toHaveLength(1)
    expect(soft.placed[0].paths.length).toBe(w.placed[0].paths.length + scripts['Тамирцы'].glyphs['ь'].length)
  })

  it('Сарды и Хаддры: черта слова и хребет у соседних букв сливаются в одну линию', () => {
    const s = write(scripts, 'Сарды', 'горн')
    for (let i = 0; i + 1 < s.placed.length; i++) near(s.placed[i].dx + 0.8, s.placed[i + 1].dx - 0.1)
    const h = write(scripts, 'Хаддры', 'горн')
    for (let i = 0; i + 1 < h.placed.length; i++) near(h.placed[i].dy + 0.85, h.placed[i + 1].dy - 0.1)
    expect(h.vertical).toBe(true)
  })

  it('Эшвины: справа налево, «хвост» следующей буквы приходит в начало предыдущей — слово одной линией', () => {
    const w = write(scripts, 'Эшвины', 'лирены')
    for (let i = 0; i + 1 < w.placed.length; i++) {
      const cur = w.placed[i], next = w.placed[i + 1]
      const left = Math.min(...cur.paths.filter((p) => !p.f).map((p) => pathBox(p.d)[0])) + cur.dx
      const tail = Math.max(...next.paths.map((p) => pathBox(p.d)[2])) + next.dx
      near(tail, left)
      expect(next.dx).toBeLessThan(cur.dx)
    }
  })

  it('Веллийцы: картуш на слово и черта под ним; картуши — справа налево', () => {
    const w = write(scripts, 'Веллийцы', 'ильма карвес')
    expect(w.frames).toHaveLength(4)
    const first = w.placed[0].dx, second = w.placed[5].dx
    expect(second).toBeLessThan(first)
    expect(VERTICAL.has('Веллийцы') && VERTICAL.has('Хаддры') && !VERTICAL.has('Сарды')).toBe(true)
  })

  it('любое слово любой письменностью пишется без пропусков: знаков столько, сколько букв (у слоговых — слогов)', () => {
    for (const c of CULTURES) {
      const w = write(scripts, c, 'съешь ещё этих мягких булок да выпей чаю')
      const letters = lettersOf('съешь ещё этих мягких булок да выпей чаю').length
      const blocks = 'съешь ещё этих мягких булок да выпей чаю'.split(' ').reduce((n, x) => n + syllables(x).length, 0)
      expect(w.placed.length, c).toBe(c === 'Карвенцы' || c === 'Тамирцы' ? blocks : letters)
      expect(w.box[2] - w.box[0], c).toBeGreaterThan(0)
    }
  })
})

describe('Машинная строка паспорта письмом страны', () => {
  const country = (mainCultures: string[]) => ({ mainCultures } as unknown as Country)
  it('письмо — своя культура, если она среди основных; иначе первая основная; без гражданства — нет', () => {
    expect(passportCulture(country(['Сарды', 'Олейцы']), ['Олейцы'])).toBe('Олейцы')
    expect(passportCulture(country(['Сарды', 'Олейцы']), ['Хаддры', 'Олейцы'])).toBe('Олейцы')
    expect(passportCulture(country(['Сарды', 'Олейцы']), ['Хаддры'])).toBe('Сарды')
    expect(passportCulture(undefined, ['Хаддры'])).toBeUndefined()
  })

  it('две строки: тип и страна, затем позывной словами; номер, страна, год — цифры Бюро', () => {
    const [a, b] = mrzTokens('гор', 'Бродяга Мелкой Монеты', '856464', 312)
    expect(a).toEqual([{ word: 'п' }, { fill: '<' }, { word: 'гор' }, { fill: '<<' }, { word: 'бродяга' }, { fill: '<' }, { word: 'мелкой' }, { fill: '<' }, { word: 'монеты' }])
    expect(b).toEqual([{ digits: '856464' }, { fill: '<' }, { word: 'гор' }, { fill: '<' }, { digits: '312' }])
  })
})

describe('Вывески лавок «Города» письмом (5г-7)', () => {
  it('куски слова — не длиннее заданного и как можно ровнее', () => {
    expect(chunks('больница', 4)).toEqual(['боль', 'ница'])
    expect(chunks('пивная', 3)).toEqual(['пив', 'ная'])
    expect(chunks('дом', 4)).toEqual(['дом'])
    expect(chunks('заповедник', 3).join('')).toBe('заповедник')
  })

  it('каждая вывеска пишется без пропусков и узким столбиком — не шире четырёх знаков, как полоса у плаката', () => {
    for (const place of PLACES) {
      const culture = SIGN[place.id]
      const w = sign(scripts, culture, place.name)
      expect(w.placed.length, place.id).toBeGreaterThan(0)
      for (const pl of w.placed) for (const p of pl.paths) expect(p.d, `${place.id}: пустой знак`).toBeTruthy()
      const [x0, y0, x1, y1] = w.box
      expect(x1 - x0, `${place.id} (${culture})`).toBeLessThan(3.7)
      expect(y1 - y0, `${place.id} (${culture})`).toBeGreaterThan(1)
      // Букв в знаках столько же, сколько в названии (у слоговых — по слогам).
      const letters = lettersOf(place.name).length
      const count = w.placed.length
      if (culture === 'Карвенцы' || culture === 'Тамирцы') expect(count, place.id).toBe(place.name.split(/\s+/).reduce((n, word) => n + syllables(word).length, 0))
      else expect(count, place.id).toBe(letters)
    }
  })
})
