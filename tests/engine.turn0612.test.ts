/**
 * Ход 06.12 (замечания Августа): «Эмигрировать вместо хода» иногда «срабатывало как ход». Причина была в движке:
 * если уехать не на что или в окне выбрать «остаться», кубик хода бросался сразу. Теперь: уехать не на что — вариант
 * закрыт (на экране плашка), «остаться» — снова выбор хода без эмиграции, отказ от «Фронта» — тоже; граница не пустила
 * и пришлось вернуться — ход потрачен на дорогу (концепция: «эмиграция занимает весь ход вместо движения»).
 */
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import type { Flow } from '../src/engine/core.ts'
import { Engine } from '../src/engine/engine.ts'
import { cheapestMove } from '../src/engine/emigration.ts'
import { playerTurn } from '../src/engine/turn.ts'
import { declareWar } from '../src/engine/war.ts'
import type { Content, LogEvent, Player, Request } from '../src/engine/types.ts'

const real = loadContent()
function quiet(): Content {
  const decks: Content['decks'] = { ...real.decks }
  for (const deck of Object.keys(real.decks)) if (!['смута', 'мир'].includes(deck)) decks[deck] = [{ id: `тест.${deck}`, n: 1, title: deck, text: '', src: '', kind: 'Б', tags: [], effect: [] }]
  return { ...real, decks, actions: [], polar: [], subCodes: {} }
}
function lab(seed: number, over: Partial<Player> = {}): { e: Engine; p: Player } {
  const e = new Engine(quiet(), { span: 'one', seed, seats: [{ name: 'И1' }, { name: 'И2' }] }, { checkpoints: false })
  while (e.pending && e.pending.type !== 'ход') e.answer(e.pending.options.find((o) => !o.off)!.id)
  for (const q of e.state.players) Object.assign(q, { seg: 0 })
  const p = e.state.players[0]
  Object.assign(p, { seg: 3, cell: 5, phys: 3, psy: 3, vozm: 10, items: [], character: [0, 0, 0, 0, 0, 0, 0], fin: 0, pos: 0, coh: 0, mods: [], cls: 'Народ', citizenship: [p.country], ownProfile: Array(11).fill(0) }, over)
  e.state.world.countries[p.country].ideology = 'Либеральная демократия'
  for (const c of e.state.world.countries) c.stability = 10
  return { e, p }
}
/** Ответы по сценарию: pick получает вопрос и его номер; undefined — первый открытый вариант. */
function script(flow: Flow<void>, pick: (r: Request, i: number) => string | undefined): Request[] {
  const asked: Request[] = []
  let r = flow.next()
  while (!r.done) {
    const req = r.value
    asked.push(req)
    r = flow.next(pick(req, asked.length - 1) ?? req.options.find((o) => !o.off)!.id)
  }
  return asked
}
const moves = (log: LogEvent[], from: number, seat: number) => log.slice(from).filter((x) => x.t === 'бросок' && x.why === 'ход' && x.p === seat).length
const said = (log: LogEvent[], from: number, text: string) => log.slice(from).some((x) => x.t === 'текст' && x.text === text)

describe('ход 06.12: эмиграция и доброволец вместо хода', () => {
  it('уехать не на что — вариант «эмигрировать» закрыт с причиной, кубик не бросается сам', () => {
    const { e, p } = lab(3, { vozm: 0 })
    const from = e.state.log.length
    const asked = script(playerTurn(e.g, p), (r) => (r.type === 'ход' ? 'бросок' : undefined))
    const emi = asked[0].options.find((o) => o.id === 'эмиграция')
    expect(cheapestMove(e.g, p)).toBeGreaterThan(0)
    expect(emi?.off).toMatch(/^не на что уехать: дешевле всего — \d+ возм\., у тебя 0$/)
    expect(moves(e.state.log, from, p.seat)).toBe(1)
  })

  it('«остаться» в окне эмиграции — снова выбор хода, уже без эмиграции; ход — обычный', () => {
    const { e, p } = lab(4, { vozm: 10 })
    const home = p.country
    const from = e.state.log.length
    const asked = script(playerTurn(e.g, p), (r, i) => (i === 0 ? 'эмиграция' : r.type === 'эмиграция' ? 'нет' : r.type === 'ход' ? 'бросок' : undefined))
    expect(asked.slice(0, 3).map((r) => r.type)).toEqual(['ход', 'эмиграция', 'ход'])
    expect(asked[0].options.find((o) => o.id === 'эмиграция')?.off).toBeUndefined()
    expect(asked[2].options.some((o) => o.id === 'эмиграция')).toBe(false)
    expect(p.country).toBe(home)
    expect(moves(e.state.log, from, p.seat)).toBe(1)
  })

  it('граница не пустила и пришлось вернуться — ход потрачен: ни кубика хода, ни клетки', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const { e, p } = lab(seed, { vozm: 6 })
      const rel = (id: number) => e.state.world.relations[`${Math.min(id, p.country)}-${Math.max(id, p.country)}`]
      const from = e.state.log.length
      let turned = false
      script(playerTurn(e.g, p), (r, i) => {
        if (i === 0) return 'эмиграция'
        if (r.type === 'эмиграция' && r.text === 'Куда уехать?') return r.options.find((o) => o.id !== 'нет' && !o.off && rel(Number(o.id)) !== 'вражда')?.id ?? 'нет'
        if (r.text.startsWith('Граница не пропустила')) { turned = true; return 'назад' }
        return r.type === 'ход' ? 'бросок' : undefined
      })
      if (!turned) continue
      expect(moves(e.state.log, from, p.seat)).toBe(0)
      expect(e.state.log.slice(from).some((x) => x.t === 'клетка' && x.p === p.seat)).toBe(false)
      expect(said(e.state.log, from, 'граница не пустила: ход ушёл на дорогу')).toBe(true)
      return
    }
    throw new Error('граница ни разу не отказала')
  })

  it('«остаться дома» в окне добровольцев — снова выбор хода, без «Фронта»; ход — обычный', () => {
    const { e, p } = lab(7)
    const all = e.state.world.countries
    const foe = all.find((c) => c.id !== p.country)!
    for (const a of all) for (const b of all) if (a.id < b.id) e.state.world.relations[`${a.id}-${b.id}`] = 'нейтралитет'
    e.state.world.relations[`${Math.min(p.country, foe.id)}-${Math.max(p.country, foe.id)}`] = 'вражда'
    declareWar(e.g, false)
    delete e.state.war!.declaring
    const from = e.state.log.length
    const asked = script(playerTurn(e.g, p), (r, i) => (i === 0 ? 'доброволец' : r.type === 'фронт' ? 'нет' : r.type === 'ход' ? 'бросок' : undefined))
    expect(asked[0].options.some((o) => o.id === 'доброволец')).toBe(true)
    expect(asked.slice(0, 3).map((r) => r.type)).toEqual(['ход', 'фронт', 'ход'])
    expect(asked[2].options.some((o) => o.id === 'доброволец')).toBe(false)
    expect(p.inst?.kind).not.toBe('фронт')
    expect(moves(e.state.log, from, p.seat)).toBe(1)
  })
})
