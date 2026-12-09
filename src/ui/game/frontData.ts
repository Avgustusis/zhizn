/** Итог войны героя режима «Фронт» — по журналу: от ухода на фронт до конца партии (плашка WarResult в Front.tsx). */
import type { GameState, LogEvent } from '../../engine/types.ts'

type FrontEv = Extract<LogEvent, { t: 'фронт' }>
type MirEv = Extract<LogEvent, { t: 'мир' }>

export function warSummary(s: GameState) {
  const p = s.players[0]
  const log = s.log
  const enlist = log.findIndex((ev) => ev.t === 'фронт' && ev.p === p.seat && /уходит на «Фронт» за /.test(ev.text))
  const from = enlist < 0 ? 0 : enlist
  let decl: MirEv | undefined
  for (let i = from; i >= 0; i--) { const ev = log[i]; if (ev.t === 'мир' && ev.kind === 'война' && / против .*; метка/.test(ev.text)) { decl = ev; break } }
  const sides = decl?.text.match(/война: (.+) против (.+); метка/)
  const mine = enlist >= 0 ? (log[enlist] as FrontEv).text.match(/за (.+)$/)?.[1] ?? '' : ''
  const side: 0 | 1 = sides && mine === sides[2] ? 1 : 0
  const own = sides?.[side + 1] ?? mine
  const foe = sides?.[2 - side] ?? ''
  const after = log.slice(from)
  const end = after.find((ev): ev is MirEv => ev.t === 'мир' && /^(победа: |война окончена|белый мир)/i.test(ev.text))
  const winner = end?.text.match(/^победа: (.+) над /)?.[1]
  const result: 'победа' | 'поражение' | 'мир' = !end || !winner ? 'мир' : winner === own ? 'победа' : 'поражение'
  const outcome = after.filter((ev): ev is MirEv => ev.t === 'мир' && /^(итог войны|оккупация|смена режима|грабёж|геноцид|трибунал)/.test(ev.text)).map((ev) => ev.text)
  // Как ушёл с фронта — строка ухода (не строки атак: они тоже начинаются с имени).
  const exits = /^(домой|комиссия|демобилизация|генштаб|товарный вагон|плен|трибунал|психбольница|обмен пленными|после отпуска домой|умер в отпуске)/
  const fateEv = after.find((ev): ev is FrontEv => ev.t === 'фронт' && ev.p === p.seat && (/погиб на войне/.test(ev.text) || (ev.text.startsWith(`${p.name}: `) && exits.test(ev.text.slice(p.name.length + 2)))))
  const fate = fateEv ? (/погиб/.test(fateEv.text) ? 'погиб на войне' : fateEv.text.slice(p.name.length + 2)) : p.alive ? 'домой' : 'погиб на войне'
  const exit = after.find((ev): ev is Extract<LogEvent, { t: 'институт' }> => ev.t === 'институт' && ev.p === p.seat && ev.kind === 'фронт' && ev.how === 'выход')
  const marks = after.filter((ev): ev is FrontEv & { mark: number } => ev.t === 'фронт' && typeof (ev as FrontEv).mark === 'number').map((ev) => (side === 0 ? ev.mark : -ev.mark))
  const c = p.counters
  return {
    own, foe, result, end: end?.text, outcome, fate, alive: p.alive,
    turns: exit?.turns ?? 0, best: marks.length ? Math.max(...marks) : 0, worst: marks.length ? Math.min(...marks) : 0,
    awards: c['награда'] ?? 0, attacks: c['тактика: атака'] ?? 0, holds: c['тактика: держать'] ?? 0, saves: c['тактика: беречь'] ?? 0,
    blood: !!p.flags['Кровь на руках'], phys: p.phys, psy: p.psy,
  }
}

