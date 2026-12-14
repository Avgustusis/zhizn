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
  it('служба растёт с мировыми часами до главного инспектора страны; на фронте — боец ударной группы; без выбора — нет портрета', async () => {
    const { staffOf, staffStep } = await import('../src/ui/game/staff.ts')
    const s = { worldTurns: 0, config: { span: 'one', seats: [{ name: 'А', inspector: 'ж' }, { name: 'Б' }] }, players: [{ seat: 0 }, { seat: 1 }] } as unknown as import('../src/engine/types.ts').GameState
    const steps = Array.from({ length: 11 }, (_, wt) => staffStep({ ...s, worldTurns: wt }))
    expect(steps).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5])
    expect(staffOf(s, 0)).toEqual({ step: 1, img: 'portraits/bureau/01-f', title: 'Переписчица улиц' })
    expect(staffOf({ ...s, worldTurns: 8 }, 0)?.title).toBe('Главный инспектор страны')
    expect(staffOf(s, 1)).toBeUndefined()
    const front = { ...s, players: [{ seat: 0, inst: { kind: 'фронт' } }] } as unknown as import('../src/engine/types.ts').GameState
    expect(staffOf(front, 0)).toMatchObject({ step: 7, img: 'portraits/bureau/07-f' })
    const illegal = { ...s, players: [{ seat: 0, items: [{ name: 'Без документов' }] }] } as unknown as import('../src/engine/types.ts').GameState
    expect(staffOf(illegal, 0)).toMatchObject({ step: 8, title: 'Агент разведывательно-диверсионной группы' })
  })
})
