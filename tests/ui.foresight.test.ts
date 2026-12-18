import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { chance } from '../src/engine/checks.ts'
import { Engine } from '../src/engine/engine.ts'
import { aiAnswer } from '../src/engine/ai/index.ts'
import type { LogEvent } from '../src/engine/types.ts'
import { closeAt, notices, view, type Act } from '../src/ui/game/beats.ts'

const content = loadContent()

describe('«Предчувствие» листом на столе (Август, 18.12)', () => {
  const human = (seat: number | undefined) => seat === 0 || seat === 2
  const log: LogEvent[] = [
    { t: 'ход', p: 1, round: 4 },
    { t: 'предчувствие', p: 0, title: 'Засуха', card: 'мир.05' },
    { t: 'предчувствие', p: 1, title: 'Засуха', card: 'мир.05' },
    { t: 'предчувствие', p: 2, title: 'Засуха', card: 'мир.05', stab: 4, country: 'Горн' },
    { t: 'ход', p: 0, round: 5 },
    { t: 'бросок', p: 0, die: 6, value: 3, why: 'ход' },
    { t: 'ход', p: 1, round: 5 },
    { t: 'ход', p: 2, round: 5 },
  ]
  const base = { log, human, acks: new Set<number>(), acts: [] as Act[], items: content.items }

  it('лист ложится в начале хода самого героя, раньше броска; у ИИ листа нет', () => {
    const all = notices({ ...base, seen: 1 })
    expect(all.filter((n) => n.kind === 'предчувствие').map((n) => [n.who, n.at, n.ids[0]])).toEqual([[0, 4, 1], [2, 7, 3]])
    const v = view({ ...base, seen: 1 })
    expect(v.notice).toMatchObject({ kind: 'предчувствие', who: 0, at: 4 })
    expect(v.move!.at).toBeGreaterThan(v.notice!.at)
    // Убрал в архив — следующий лист того же круга ждёт хода своего героя.
    const after = closeAt(log, 4, 5, human)
    expect(after).toBe(5)
    expect(view({ ...base, seen: after }).notice).toMatchObject({ who: 2, at: 7 })
  })

  it('ход героя ещё не начался — листа нет', () => {
    expect(notices({ ...base, log: log.slice(0, 4), seen: 1 }).filter((n) => n.kind === 'предчувствие')).toEqual([])
  })

  it('шанс кризиса на листе: 3d6 ≥ 8 + стабильность (концепция: 10 → 0,5 %, 5 → 26 %, 2 → 63 %)', () => {
    const pct = (s: number) => Math.round(chance(content.tables.crisis.base + s) * 1000) / 10
    expect([pct(10), pct(5), pct(2)]).toEqual([0.5, 25.9, 62.5])
  })

  it('движок: предчувствие — своим событием за круг до мирового хода, с Мудростью 10+ — стабильность страны', () => {
    const e = new Engine(content, { span: 'one', seed: 3, seats: [{ name: 'А', ai: 'normal' }, { name: 'Б', ai: 'normal' }] }, { checkpoints: false })
    while (e.pending && e.pending.type !== 'ход') e.answer(aiAnswer(e.g, e.pending))
    e.state.players[0].stats['Мудрость'] = 10
    e.state.players[1].stats['Мудрость'] = 3
    for (let i = 0; i < 20000 && e.pending && !e.state.log.some((x) => x.t === 'мир' && x.kind === 'ход'); i++) e.answer(aiAnswer(e.g, e.pending))
    const log = e.state.log
    const first = log.findIndex((x) => x.t === 'предчувствие')
    expect(first).toBeGreaterThan(0)
    const f = log[first] as Extract<LogEvent, { t: 'предчувствие' }>
    expect(f.p).toBe(0)
    expect(f.country).toBe(e.state.world.countries[e.state.players[0].country].name)
    expect(typeof f.stab).toBe('number')
    expect(log.some((x) => x.t === 'предчувствие' && x.p === 1)).toBe(false)
    expect(log.findIndex((x) => x.t === 'мир' && x.kind === 'ход')).toBeGreaterThan(first)
  })
})
