/** Кости касанием (Август, 06.12): таблицы граней — 100 последовательностей длиной 100 на каждую кость. */
import { describe, expect, it } from 'vitest'
import { faceAt, newSpinner, SEQ_COUNT, SEQ_LEN, sequencesOf } from '../src/ui/game/dice.ts'
import { askNow } from '../src/ui/game/beats.ts'
import type { Request } from '../src/engine/types.ts'

describe('кости касанием: последовательности граней', () => {
  it('у D4, D6, D8, D10 — по 100 последовательностей длиной 100: грани от 1 до N, поровну (разница ≤ 1), подряд не повторяются', () => {
    for (const sides of [4, 6, 8, 10]) {
      const all = sequencesOf(sides)
      expect(all.length).toBe(SEQ_COUNT)
      expect(new Set(all.map((s) => s.join(''))).size).toBe(SEQ_COUNT)
      for (const s of all) {
        expect(s.length).toBe(SEQ_LEN)
        const counts = Array.from({ length: sides }, (_, i) => s.filter((x) => x === i + 1).length)
        expect(Math.max(...counts) - Math.min(...counts), `D${sides}`).toBeLessThanOrEqual(1)
        s.forEach((x, i) => expect(x === s[(i + 1) % s.length], `D${sides}: повтор на ${i}`).toBe(false))
      }
    }
  })

  it('таблицы постоянные: те же на каждом телефоне', () => {
    expect(sequencesOf(6)[0]).toEqual(sequencesOf(6)[0])
    expect(sequencesOf(6)[17].slice(0, 12)).toEqual(sequencesOf(6)[17].slice(0, 12))
  })

  it('кость в руке идёт по своей последовательности со своим шагом 70–95 мс; по кругу без остановки', () => {
    let k = 0
    const rand = () => [0.42, 0.13, 0.5][k++ % 3]
    const s = newSpinner(6, rand)
    expect(s.seq).toBe(sequencesOf(6)[42])
    expect(s.at).toBe(13)
    expect(s.period).toBeGreaterThanOrEqual(70)
    expect(s.period).toBeLessThanOrEqual(95)
    expect(faceAt(s, 0)).toBe(s.seq[13])
    expect(faceAt(s, s.period * 3 + 1)).toBe(s.seq[16])
    expect(faceAt(s, s.period * (SEQ_LEN - 13))).toBe(s.seq[0])
  })

  it('за долгий бросок каждая грань выпадает примерно поровну — момент касания ничего не подкручивает', () => {
    const hits = Array(6).fill(0)
    let x = 7
    const rand = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648 }
    for (let i = 0; i < 60000; i++) hits[faceAt(newSpinner(6, rand), rand() * 5000) - 1]++
    for (const h of hits) expect(Math.abs(h / 60000 - 1 / 6)).toBeLessThan(0.012)
  })

  it('вопрос «бросок» — поле броска поверх стола; пока на столе непрочитанный бросок — ждёт', () => {
    const req: Request = { n: 1, player: 0, type: 'бросок', text: 'Ход: D6: брось кости', options: [{ id: 'бросок', label: 'бросить кости' }], roll: { kind: 'ход', dice: [6] } }
    expect(askNow({}, req)).toBe('roll')
    expect(askNow({ card: { at: 0, end: 3, ev: { t: 'карта', p: 0, id: 'x.1', title: 'x', deck: 'x' } } }, req)).toBe('roll')
    expect(askNow({ roll: { at: 2, ev: { t: 'проверка', p: 0, stat: 'Сила', dice: [1, 2, 3], kept: 6, value: 0, mod: 0, trump: 0, dc: 10, ok: false, adv: 0 } } }, req)).toBe(null)
  })
})
