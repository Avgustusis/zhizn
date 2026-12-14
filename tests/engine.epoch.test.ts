import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { Engine } from '../src/engine/engine.ts'
import { aiAnswer } from '../src/engine/ai/index.ts'
import { epochOf } from '../src/engine/epoch.ts'
import type { GameState } from '../src/engine/types.ts'

const content = loadContent()
function played(seed: number): GameState {
  const e = new Engine(content, { span: 'one', seed, keepLog: true, seats: [{ name: 'А', ai: 'normal' }, { name: 'Б', ai: 'normal' }] }, { checkpoints: false })
  for (let i = 0; i < 200000 && e.pending; i++) e.answer(aiAnswer(e.g, e.pending))
  return e.state
}
/** Чистая партия: журнал без мировых событий, жизни и страны нейтральные. */
function blank(): GameState {
  const s = played(5)
  s.log = []
  for (const p of s.players) { p.happiness = 5; p.counters = {}; p.donations = 0; p.flags = { 'За чертой': true }; delete p.meaning }
  for (const c of s.world.countries) c.stability = 5
  return s
}
const world = (card: string, title: string) => ({ t: 'мир' as const, kind: 'карта' as const, card, text: `«Мир»: ${title}` })

describe('«Итог мира» (концепция, этап 7г)', () => {
  it('индекс — сумма строк; эпоха — из таблиц концепции', () => {
    for (const seed of [1, 2, 3]) {
      const ep = epochOf(played(seed), content)
      expect(ep.index).toBe(ep.lines.reduce((a, l) => a + l.total, 0))
      expect(ep.lines.every((l) => l.total === l.n * l.each && l.n > 0)).toBe(true)
      expect(ep.name).toMatch(/^(Эпоха|Золотой век|Тёплые годы|Межвременье|Железный век|Новая Последняя война)/)
    }
  })

  it('пустая эпоха — Межвременье; спокойные годы и жизни со смыслом поднимают индекс; «не нашлось страны» — тоже спокойные годы', () => {
    const s = blank()
    expect(epochOf(s, content)).toMatchObject({ name: 'Межвременье', index: 0 })
    s.log.push(world('мир.01', 'Спокойные годы'), world('мир.13', 'Голод'), { t: 'мир', kind: 'карта', card: 'мир.13', text: 'подходящей страны нет — как «Спокойные годы»' })
    s.players[0].happiness = 8; s.players[0].meaning = { id: content.meanings.find((m) => m.deck === 'Случайные')!.id, from: 'поиск', verdict: 0 }
    const ep = epochOf(s, content)
    expect(ep.calm).toBe(2)
    expect(ep.lines.find((l) => l.what.startsWith('Спокойные'))?.total).toBe(2)
    expect(ep.lines.find((l) => l.what.startsWith('Жизни со смыслом'))?.total).toBe(2)
    expect(ep.lines.some((l) => l.what.startsWith('Местные'))).toBe(false)
  })

  it('особые эпохи: пандемия и мировая война — Эпоха пепла; четыре смены власти в одной стране — Эпоха переворотов', () => {
    const s = blank()
    s.log.push(world('мир.18', 'Пандемия'), { t: 'мир', kind: 'война', text: 'мировая война: А против Б; метка «Фронта» на 0' })
    expect(epochOf(s, content).name).toBe('Эпоха пепла')
    const t = blank()
    for (let i = 0; i < 4; i++) t.log.push({ t: 'мир', kind: 'власть', c: 2, text: `Горн: смена власти — Теократия; правит Народ, отчуждён Армия` })
    expect(epochOf(t, content)).toMatchObject({ name: 'Эпоха переворотов', coups: { 2: 4 } })
  })
})
