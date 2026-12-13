import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { CLASSES } from '../src/data/schema.ts'
import { Engine } from '../src/engine/engine.ts'
import { aiAnswer } from '../src/engine/ai/index.ts'
import type { Seg } from '../src/engine/types.ts'

const content = loadContent()

describe('«Класс семьи: Юность» (Август, 13.12)', () => {
  it('36 карт, по шесть на класс, только Юность', () => {
    const cards = content.decks['класс.юность']
    expect(cards).toHaveLength(36)
    for (const cls of CLASSES) expect(cards.filter((c) => c.cls === cls), cls).toHaveLength(6)
    expect(cards.every((c) => c.segs?.join() === 'Юность')).toBe(true)
  })

  it('в Юности клетка класса тянет карту класса семьи, в остальных отрезках — обычную колоду класса', () => {
    let youth = 0
    for (let seed = 1; seed <= 12; seed++) {
      const e = new Engine(content, { span: 'one', seed, seats: [{ name: 'А', ai: 'normal' }, { name: 'Б', ai: 'normal' }], keepLog: true }, { checkpoints: false })
      for (let i = 0; i < 200000 && e.pending; i++) e.answer(aiAnswer(e.g, e.pending))
      const seg: Seg[] = ['Детство', 'Детство']
      for (const ev of e.state.log) {
        if (ev.t === 'отрезок') seg[ev.p] = ev.seg
        if (ev.t !== 'карта' || !ev.deck.startsWith('класс')) continue
        if (seg[ev.p] === 'Юность') {
          expect(ev.deck).toBe('класс.юность')
          expect(content.decks['класс.юность'].find((c) => c.id === ev.id)?.cls).toBe(e.state.players[ev.p].familyCls)
          youth++
        } else expect(ev.deck).toBe('класс')
      }
    }
    expect(youth).toBeGreaterThan(3)
  })
})
