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

describe('служащий Бюро на обложке дела (14.12)', () => {
  it('«Быль»: только переписчик улиц (отрезки 1–3) и старший переписчик (4–6); «Сказка»: вторая жизнь — 3–4, третья — 5–6', async () => {
    const { staffOf, staffStep } = await import('../src/ui/game/staff.ts')
    type S = import('../src/engine/types.ts').GameState
    const s = { worldTurns: 0, config: { span: 'one', seats: [{ name: 'А', inspector: 'ж' }, { name: 'Б' }] }, players: [{ seat: 0, seg: 0, gen: 1 }, { seat: 1 }] } as unknown as S
    const at = (seg: number, gen = 1, start = 'dice') => staffStep({ ...s, config: { ...s.config, start }, players: [{ seat: 0, seg, gen }] } as unknown as S, 0)
    expect([0, 1, 2, 3, 4, 5].map((seg) => at(seg))).toEqual([1, 1, 1, 2, 2, 2])
    // «Быль», и «Родословная» тоже: выше старшего переписчика не растёт.
    expect([at(5, 2), at(5, 3)]).toEqual([2, 2])
    expect([[0, 1], [4, 1], [0, 2], [4, 2], [1, 3], [5, 3], [5, 4]].map(([seg, gen]) => at(seg, gen, 'tale'))).toEqual([1, 2, 3, 4, 5, 6, 6])
    expect(staffOf(s, 0)).toEqual({ step: 1, img: 'portraits/bureau/01-f', title: 'Переписчица улиц' })
    expect(staffOf({ ...s, players: [{ seat: 0, seg: 4, gen: 1 }] } as unknown as S, 0)?.title).toBe('Старшая переписчица участка')
    expect(staffOf(s, 1)).toBeUndefined()
    const front = { ...s, players: [{ seat: 0, inst: { kind: 'фронт' } }] } as unknown as import('../src/engine/types.ts').GameState
    expect(staffOf(front, 0)).toMatchObject({ step: 7, img: 'portraits/bureau/07-f' })
    const illegal = { ...s, players: [{ seat: 0, items: [{ name: 'Без документов' }] }] } as unknown as import('../src/engine/types.ts').GameState
    expect(staffOf(illegal, 0)).toMatchObject({ step: 8, title: 'Агент разведывательно-диверсионной группы' })
  })
})
