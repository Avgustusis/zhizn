/**
 * Кости касанием (Август, 06.12): в партии экрана «Игра» человек бросает ход и проверки сам — движок задаёт вопрос
 * «бросок», ответ — грани костей («4,2,5») или «бросок» (тогда бросает генератор партии, как «Ход за ИИ»).
 * ИИ, пробная партия и симуляции бросают по зерну, как раньше.
 */
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { rollAnswerOk } from '../src/engine/core.ts'
import { Engine } from '../src/engine/engine.ts'
import { aiAnswer } from '../src/engine/ai/index.ts'
import type { GameConfig, LogEvent, Request } from '../src/engine/types.ts'

const content = loadContent()
const cfg = (seed: number, over: Partial<GameConfig> = {}): GameConfig => ({ span: 'one', start: 'dice', seed, seats: [{ name: '№ 100 «Человек»' }, { name: '№ 200 «ИИ»', ai: 'normal' }], tapDice: true, ...over })

/** Отвечать, пока не придёт вопрос, подходящий под want; ИИ — своим ответом, человек — первым открытым вариантом. */
function until(e: Engine, want: (r: Request) => boolean, limit = 20000): Request | null {
  for (let i = 0; e.pending && i < limit; i++) {
    const r = e.pending
    if (want(r)) return r
    const ai = e.state.config.seats[r.player]?.ai
    e.answer(ai ? aiAnswer(e.g, r) : r.type === 'бросок' ? 'бросок' : r.options.find((o) => !o.off)!.id)
  }
  return null
}
const last = <T extends LogEvent['t']>(log: LogEvent[], t: T): Extract<LogEvent, { t: T }> | undefined =>
  [...log].reverse().find((x): x is Extract<LogEvent, { t: T }> => x.t === t)

describe('кости касанием (06.12)', () => {
  it('ход: после «бросить кубик» — вопрос «бросок» D6; грань из ответа ведёт фишку, в журнале — «касанием»', () => {
    const e = new Engine(content, cfg(5))
    const turn = until(e, (r) => r.type === 'ход' && r.player === 0)!
    expect(turn).toBeTruthy()
    e.answer('бросок')
    const roll = e.pending!
    expect(roll.type).toBe('бросок')
    expect(roll.roll).toEqual({ kind: 'ход', dice: [6] })
    expect(roll.options.map((o) => o.id)).toEqual(['бросок'])
    const p = e.state.players[0]
    const before = p.cell
    e.answer('4')
    const ev = e.state.log.find((x): x is Extract<LogEvent, { t: 'бросок' }> => x.t === 'бросок' && x.why === 'ход' && x.p === 0 && !!x.tap)
    expect(ev?.value).toBe(4)
    expect(p.cell === before + 4 || p.seg > 0 || !!p.inst).toBe(true)
  })

  it('ответ на «бросок» — только грани своих костей; «бросок» — кости бросает генератор', () => {
    const e = new Engine(content, cfg(6))
    until(e, (r) => r.type === 'ход' && r.player === 0)
    e.answer('бросок')
    for (const bad of ['7', '0', '4,4', 'x', '', '3.5']) expect(() => e.answer(bad), bad).toThrow()
    expect(e.pending?.type).toBe('бросок')
    e.answer('бросок')
    const ev = last(e.state.log.filter((x) => x.t === 'бросок' && x.why === 'ход'), 'бросок')!
    expect(ev.tap).toBeUndefined()
    expect(ev.value).toBeGreaterThanOrEqual(1)
    expect(rollAnswerOk({ kind: 'проверка', dice: [6, 6, 6, 6] }, '1,6,3,2')).toBe(true)
    expect(rollAnswerOk({ kind: 'проверка', dice: [6, 6, 6] }, '1,6,3,2')).toBe(false)
  })

  it('проверка: экран получает разбор до броска; грани из ответа — в журнале, итог по ним (с преимуществом худшая прочь)', () => {
    let seen = 0
    for (let seed = 1; seed <= 40 && seen < 3; seed++) {
      const e = new Engine(content, cfg(seed))
      const r = until(e, (x) => x.type === 'бросок' && x.roll?.kind === 'проверка')
      if (!r) continue
      const look = r.roll!
      expect(look.dice.length).toBe(look.adv ? 4 : 3)
      expect(look.dc).toBeGreaterThan(0)
      expect(typeof look.value).toBe('number')
      const faces = look.dice.map((_, i) => [6, 1, 5, 2][i])
      e.answer(faces.join(','))
      const ev = [...e.state.log].reverse().find((x): x is Extract<LogEvent, { t: 'проверка' }> => x.t === 'проверка' && x.p === r.player)!
      expect(ev.tap).toBe(true)
      expect(ev.dice).toEqual(faces)
      const sum = faces.reduce((a, b) => a + b, 0) - (look.adv! > 0 ? Math.min(...faces) : look.adv! < 0 ? Math.max(...faces) : 0)
      expect(ev.kept).toBe(sum)
      expect(ev.ok).toBe(sum + ev.value + ev.mod + ev.trump >= ev.dc)
      expect(ev.dc).toBe(look.dc)
      seen++
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('ИИ бросает сам по зерну — вопроса «бросок» у мест ИИ нет; «Ход за ИИ» за человека отвечает «бросок»', () => {
    const e = new Engine(content, cfg(9, { rounds: 15 }))
    let human = 0
    for (let i = 0; e.pending && i < 30000; i++) {
      const r = e.pending
      if (r.type === 'бросок') { expect(r.player).toBe(0); human++ }
      e.answer(aiAnswer(e.g, r))
    }
    expect(human).toBeGreaterThan(5)
    expect(e.state.log.some((x) => x.t === 'бросок' && x.why === 'ход' && x.p === 1)).toBe(true)
  })

  it('сохранение с бросками касанием: загрузка повторяет партию до последней грани', () => {
    const e = new Engine(content, cfg(12, { rounds: 10 }))
    let k = 0
    for (let i = 0; e.pending && i < 400; i++) {
      const r = e.pending
      if (r.type === 'бросок') e.answer(r.roll!.dice.map((n, j) => ((k++ + j) % n) + 1).join(','))
      else e.answer(e.state.config.seats[r.player]?.ai ? aiAnswer(e.g, r) : r.options.find((o) => !o.off)!.id)
    }
    const y = Engine.load(content, e.save())
    expect(JSON.stringify(y.state)).toBe(JSON.stringify(e.state))
    expect(y.pending).toEqual(e.pending)
  })

  it('без костей касанием — ни одного вопроса «бросок» (пробная партия, симуляции)', () => {
    const e = new Engine(content, cfg(9, { rounds: 10, tapDice: false }))
    for (let i = 0; e.pending && i < 20000; i++) {
      expect(e.pending.type).not.toBe('бросок')
      e.answer(aiAnswer(e.g, e.pending))
    }
  })
})
