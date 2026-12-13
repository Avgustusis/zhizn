import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CLASSES, SEGMENTS } from '../src/data/schema.ts'
import { portraitOf, RACE_ART } from '../src/ui/game/art.ts'

describe('портрет в деле по возрасту и классу (Август, 13.12)', () => {
  it('Детство — ребёнок, Юность — юный, Молодость и Зрелость — взрослый своего класса, Старость и Древность — пожилой', () => {
    const p = { race: 'Сэйны', sex: 'ж' as const, cls: 'Мафия' }
    expect(SEGMENTS.map((_, seg) => portraitOf({ ...p, seg }))).toEqual([
      'portraits/R03/f-child', 'portraits/R03/f-youth', 'portraits/R03/f-adult-mafiya', 'portraits/R03/f-adult-mafiya', 'portraits/R03/f-old', 'portraits/R03/f-old',
    ])
    expect(portraitOf({ race: 'Аэлы', sex: 'м', seg: 2, cls: 'Интеллигенция' })).toBe('portraits/R07/m-adult-intelligenciya')
    expect(portraitOf({ race: 'Кто-то', sex: 'м', seg: 2, cls: 'Народ' })).toBeUndefined()
  })

  it('у каждой расы, пола, отрезка и класса картинка есть', () => {
    for (const race of Object.keys(RACE_ART)) for (const sex of ['м', 'ж'] as const) for (let seg = 0; seg < SEGMENTS.length; seg++) for (const cls of CLASSES) {
      const path = portraitOf({ race, sex, seg, cls })!
      expect(existsSync(`public/art/${path}.webp`), path).toBe(true)
    }
    // Служебные портреты Бюро — задел: восемь должностей, женщина и мужчина.
    for (let i = 1; i <= 8; i++) for (const s of ['f', 'm']) expect(existsSync(`public/art/portraits/bureau/0${i}-${s}.webp`)).toBe(true)
  })
})
