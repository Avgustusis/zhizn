import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { Engine, modeName } from '../src/engine/engine.ts'
import { aiAnswer } from '../src/engine/ai/index.ts'
import { isRich, moveDieOf, roundsPerWorldTurnOf, totalRounds } from '../src/engine/pace.ts'
import type { GameConfig } from '../src/engine/types.ts'

const content = loadContent()
const t = content.tables
const game = (cfg: Partial<GameConfig>): Engine => {
  const e = new Engine(content, { span: 'one', seed: 3, seats: [{ name: 'А', ai: 'normal' }, { name: 'Б', ai: 'normal' }], keepLog: true, ...cfg }, { checkpoints: false })
  for (let i = 0; i < 200000 && e.pending; i++) e.answer(aiAnswer(e.g, e.pending))
  return e
}

describe('течение жизни (Август, 13.12)', () => {
  it('обычная — D6, 50 кругов, мировой ход раз в 5; насыщенная — D4, 70 кругов, раз в 7: мировых ходов те же 10', () => {
    const plain: GameConfig = { span: 'one', seed: 1, seats: [] }
    const rich: GameConfig = { ...plain, pace: 'насыщенная' }
    expect([moveDieOf(t, plain), totalRounds(t, plain), roundsPerWorldTurnOf(t, plain)]).toEqual([6, 50, 5])
    expect([moveDieOf(t, rich), totalRounds(t, rich), roundsPerWorldTurnOf(t, rich)]).toEqual([4, 70, 7])
    expect(totalRounds(t, rich) / roundsPerWorldTurnOf(t, rich)).toBe(totalRounds(t, plain) / roundsPerWorldTurnOf(t, plain))
    // У «Фронта» свои правила: насыщенной там не бывает.
    expect(isRich({ ...rich, scenario: 'война' })).toBe(false)
    expect(modeName(rich)).toBe('Насыщенная Биография')
    expect(modeName({ ...rich, start: 'tale' })).toBe('Насыщенная Легенда')
    expect(modeName(plain)).toBe('Биография')
  })

  it('партия «Насыщенная Биография»: ход только на D4, мировые ходы раз в 7 кругов, партия до 70 кругов', () => {
    const e = game({ pace: 'насыщенная' })
    const s = e.state
    const moves = s.log.filter((x) => x.t === 'бросок' && x.why === 'ход')
    expect(moves.length).toBeGreaterThan(40)
    for (const m of moves) if (m.t === 'бросок') { expect(m.die).toBe(4); expect(m.value).toBeGreaterThanOrEqual(1); expect(m.value).toBeLessThanOrEqual(4) }
    expect(s.round).toBeLessThanOrEqual(70)
    expect(s.worldTurns).toBe(Math.floor(s.round / 7))
  })
})
