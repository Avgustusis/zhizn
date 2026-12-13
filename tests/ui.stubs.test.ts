import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { stubFor } from '../src/ui/game/art.ts'

const content = loadContent()

describe('заглушки картинок карт событий (13.12)', () => {
  it('у каждой карты каждой колоды и у «Фронта» — заглушка своей техники, файл есть, у одной карты всегда одна', () => {
    const decks = [...Object.entries(content.decks), ['фронт', [{ id: 'фронт.001' }, { id: 'фронт.077' }]] as const]
    const used = new Set<string>()
    for (const [deck, cards] of decks) for (const c of cards) {
      const s = stubFor(deck, c.id)
      expect(s, `${deck} ${c.id}`).toBeDefined()
      expect(existsSync(`public/art/${s}.webp`), s).toBe(true)
      expect(stubFor(deck, c.id)).toBe(s)
      used.add(s!)
    }
    // Техника колоды: фото — ZF, плакат — ZP, гравюра — ZG, документ — ZD, кассета — ZK.
    expect(stubFor('возраст.юность', 'возраст.юность.01')).toMatch(/^stubs\/ZF/)
    expect(stubFor('класс.юность', 'класс.юность.народ.01')).toMatch(/^stubs\/ZP/)
    expect(stubFor('судьба', 'судьба.01')).toMatch(/^stubs\/ZG/)
    expect(stubFor('кабала', 'кабала.01')).toBe('stubs/ZD4')
    expect(stubFor('мир', 'мир.01')).toMatch(/^stubs\/ZK/)
    expect(used.size).toBeGreaterThanOrEqual(20)
  })
})
