/**
 * Газета «Мир» и «Паспорт» (этап 5в-3): что показать — из журнала мировых событий и состояния партии.
 * Чистые функции без React: их проверяют тесты, экран только рисует.
 */
import { CULTURE_AXES, SEGMENTS, type Card } from '../../data/schema.ts'
import { chance } from '../../engine/checks.ts'
import { relation } from '../../engine/cond.ts'
import { step, type G } from '../../engine/core.ts'
import { accStep, cultureHome, distance, penaltyOf } from '../../engine/emigration.ts'
import type { Country, Culture, GameState, LogEvent, Player, Relation, WorldKind } from '../../engine/types.ts'
import { ageOf, cardById, content } from './content.ts'

// ── Газета ─────────────────────────────────────────────────────────────

/** Мировое событие журнала с номером мирового хода (0 — до первого хода, сборка мира). */
export interface Wire { i: number; turn: number; kind?: WorldKind; c?: number; cs?: number[]; card?: string; text: string }

export function wires(log: LogEvent[]): Wire[] {
  let turn = 0
  const out: Wire[] = []
  log.forEach((ev, i) => {
    if (ev.t !== 'мир') return
    const m = /^мировой ход (\d+)$/.exec(ev.text)
    if (m) { turn = Number(m[1]); return }
    out.push({ i, turn, kind: ev.kind, c: ev.c, cs: ev.cs, card: ev.card, text: ev.text })
  })
  return out
}

/** Карта «Мир» в газете: где случилось (пусто — нигде в частности; все страны — по всему миру). none — цели не нашлось. */
export interface Story { turn: number; card: Card; where: number[]; none?: true }

/** Вытянутые карты «Мир» по порядку (сброшенные во время войны — не новость). */
export function stories(ws: Wire[]): Story[] {
  const out: Story[] = []
  for (const w of ws) {
    if (w.kind !== 'карта' || !w.card) continue
    const card = cardById(w.card)
    if (!card) continue
    if (w.text === `«Мир»: ${card.title}`) out.push({ turn: w.turn, card, where: w.cs ?? [] })
    else if (w.text.startsWith('подходящей страны нет')) {
      const last = out[out.length - 1]
      if (last?.card.id === card.id) last.none = true
    }
  }
  return out
}

/** Перевороты и подавления: смена власти (кризис), смена режима (итог войны), подавленный кризис. Новые — первыми. */
export interface Upheaval { turn: number; c: number; kind: 'переворот' | 'режим' | 'подавление'; text: string }

export function upheavals(ws: Wire[]): Upheaval[] {
  const out: Upheaval[] = []
  const rising: Record<number, string> = {}
  for (const w of ws) {
    if (w.c === undefined) continue
    if (w.kind === 'кризис') {
      const m = /выступает класс (\S+)/.exec(w.text)
      if (m) rising[w.c] = m[1]
    } else if (w.kind === 'подавление') {
      out.push({ turn: w.turn, c: w.c, kind: 'подавление', text: rising[w.c] ? `выступление класса ${rising[w.c]} подавлено` : 'кризис подавлен' })
    } else if (w.kind === 'власть') {
      const m = /: смена (власти|режима) — (.+)$/.exec(w.text)
      if (!m) continue
      const [ideo, rest] = m[2].split(/;\s*/)
      out.push({ turn: w.turn, c: w.c, kind: m[1] === 'режима' ? 'режим' : 'переворот', text: `${ideo}${rest ? `; ${rest}` : ''}` })
    }
  }
  return out.reverse()
}

/** Общественный след: исходы двух жетонов и недовольство без кризиса — короткой строкой. Новые — первыми. */
export interface TraceNews { turn: number; c: number; text: string }

export const TRACE_OUTCOME: Record<string, string> = { 'уступка': 'власть уступила', 'имитация': 'власть сделала вид, что услышала', 'подавление': 'протест подавлен' }

export function traceNews(ws: Wire[]): TraceNews[] {
  const out: TraceNews[] = []
  for (const w of ws) {
    if (w.kind !== 'след' || w.c === undefined) continue
    const outcome = /СЛЕД «(.+?)» — d6 .* — (\S+)$/.exec(w.text)
    const near = /недовольство без кризиса — СЛЕД «(.+?)» \((.+)\)$/.exec(w.text)
    if (outcome) out.push({ turn: w.turn, c: w.c, text: `«${outcome[1]}»: ${TRACE_OUTCOME[outcome[2]] ?? outcome[2]}` })
    else if (near) out.push({ turn: w.turn, c: w.c, text: `«${near[1]}»: недовольство без кризиса (${near[2]}) — жетон следа` })
  }
  return out.reverse()
}

/** Смены отношений пар (смена власти, мирный договор). Новые — первыми. */
export function relationNews(ws: Wire[]): { turn: number; a: number; b: number; text: string }[] {
  return ws
    .filter((w) => w.kind === 'отношения' && w.cs?.length === 2)
    .map((w) => ({ turn: w.turn, a: w.cs![0], b: w.cs![1], text: w.text.replace(/^.*?: /, '') }))
    .reverse()
}

/** Что ещё действует в стране: война, подавленный кризис, оккупация, эмбарго, карты политики. now — сыгранные мировые ходы. */
export function activeNotes(c: Country, now: number): string[] {
  const out: string[] = []
  if (c.war) out.push('в войне')
  if (c.suppressed) out.push(`кризис подавлен: ${c.alienated} с помехой до следующего мирового хода`)
  if (c.occupied !== undefined) out.push(`оккупация до конца ${c.occupied}-го мирового хода`)
  if (c.embargo) out.push('эмбарго за геноцид — пока не сменится власть')
  if (c.emptied !== undefined && c.emptied >= now) out.push(`после геноцида доход −1 до ${c.emptied}-го мирового хода`)
  for (const pol of c.policies ?? []) {
    if (pol.until > now) out.push(`«${pol.title}»: ${pol.cls} — доход ${pol.add > 0 ? '+' : '−'}${Math.abs(pol.add)} до МХ ${pol.until}`)
  }
  return out
}

/** Жетоны следа в стране: канал, сколько, лежит ли там жетон читателя (место за столом). */
export function traceTokens(c: Country, seat?: number): { channel: string; n: number; mine: boolean }[] {
  return Object.entries(c.trace ?? {})
    .filter(([, n]) => n > 0)
    .map(([channel, n]) => ({ channel, n, mine: seat !== undefined && (c.traceWho?.[channel] ?? []).includes(seat) }))
}

/** Пары стран по отношениям (союз, вражда); нейтралитет — всё остальное. */
export function relationPairs(s: GameState, r: Relation): [number, number][] {
  return Object.entries(s.world.relations)
    .filter(([, v]) => v === r)
    .map(([k]) => k.split('-').map(Number) as [number, number])
    .sort((x, y) => x[0] - y[0] || x[1] - y[1])
}

/** Где живёт культура: основная или меньшинство. */
export function cultureWhere(s: GameState, k: Culture): { main: Country[]; minor: Country[] } {
  return {
    main: s.world.countries.filter((c) => c.mainCultures.includes(k)),
    minor: s.world.countries.filter((c) => c.minorityCultures.includes(k)),
  }
}

/** Позиции культуры по 11 осям: сильные (±2), умеренные (±1), посередине (0 — обе стороны оси). */
export function profileGroups(vals: number[]): { strong: string[]; moderate: string[]; neutral: string[] } {
  const out = { strong: [] as string[], moderate: [] as string[], neutral: [] as string[] }
  CULTURE_AXES.forEach(([a, b], i) => {
    const v = vals[i] ?? 0
    if (v === 0) out.neutral.push(`${a}/${b}`)
    else (Math.abs(v) >= 2 ? out.strong : out.moderate).push(v < 0 ? a : b)
  })
  return out
}

// ── Паспорт ────────────────────────────────────────────────────────────

/** Шанс 3d6 + прибавка ≥ сложности (adv — бросок с преимуществом). */
const odds = (dc: number, add: number, adv = 0): number => chance(dc - add, adv)

export interface Passport {
  /** Положение в стране проживания. */
  status: 'гражданин' | 'вид на жительство' | 'без документов'
  /** Живёт в стране рождения. */
  home: boolean
  /** Родная культура в стране проживания — не основная (меньшинство или чужая). */
  minority: boolean
  /** Своя культура (родная или приёмная) здесь основная: аккультурация не нужна. */
  ownCulture: boolean
  /** Культура: родная, приёмная (бикультурность), профиль личный или родной, профиль основной культуры страны. */
  culture: { native: Culture; adopted?: Culture; own: number[]; hostCulture: Culture; host: number[]; distance: number; penalty: number }
  /** Аккультурация (живёт не в стране рождения и культура страны чужая): шаг из трёх, провалы подряд, бросок. */
  acc?: { step: number; of: number; fails: number; failsTo: number; dc: number; mod: number; adv: boolean; chance: number; separated: boolean }
  /** Натурализация: шаг аккультурации (в стране своей культуры — пройден, own) и Стаж в стране → проверка (союз со страной рождения — без проверки). */
  natur?: { step: number; needStep: number; own: boolean; stazh: number; needStazh: number; dc: number; ally: boolean; married: boolean; chance: number }
  /** Приехал ребёнком: гражданство на входе в Молодость (сильный Этноцентризм — шаг 2+, союз или 🎲 Смекалка). */
  grewUp?: { ethno: boolean; dc: number; chance: number }
  /** Без документов: ходы Подработки до проверки легализации, риск депортации на картах #закон. */
  legal?: { turns: number; every: number; left: number; dc: number; chance: number; deportUpTo: number; hostile: boolean }
  /** Двойное гражданство запрещено (страна проживания или рождения). */
  single: string[]
  /** Переезды по журналу: откуда, куда, нелегально, год Счёта по последней клетке. */
  moves: { from: string; to: string; illegal: boolean; year?: number }[]
}

export function passportOf(g: G, p: Player): Passport {
  const s = g.s
  const t = content.tables.emigration
  const here = s.world.countries[p.country]
  const birth = s.world.countries[p.birthCountry]
  const undocumented = p.items.some((h) => h.name === 'Без документов')
  const status: Passport['status'] = undocumented ? 'без документов' : p.citizenship.includes(p.country) ? 'гражданин' : 'вид на жительство'
  const home = p.country === p.birthCountry
  const own = p.ownProfile ?? s.world.cultures[p.culture]
  // Как в движке: дистанция — до ближайшей основной культуры страны; её и показываем рядом со своей.
  const sq = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + (x - b[i]) ** 2, 0)
  const hostCulture = [...here.mainCultures].sort((a, b) => sq(own, s.world.cultures[a]) - sq(own, s.world.cultures[b]))[0]
  const dist = distance(g, p, here)
  const out: Passport = {
    status, home, minority: !here.mainCultures.includes(p.culture), ownCulture: cultureHome(p, here),
    culture: { native: p.culture, ...(p.culture2 ? { adopted: p.culture2 } : {}), own, hostCulture, host: s.world.cultures[hostCulture], distance: dist, penalty: penaltyOf(g, dist) },
    single: [...new Set([here, birth].filter((c) => t.singleCitizenship.includes(c.ideology)).map((c) => c.name))],
    moves: movesOf(s, p),
  }
  const stepNow = p.counters['аккультурация'] ?? 0
  if (!home && !cultureHome(p, here)) {
    const pen = p.counters['штраф дистанции'] ?? 0
    const adv = p.seg < SEGMENTS.indexOf(t.acc.before)
    const mod = step(content.tables.statMod, p.stats['Интеллект'])
    const dc = t.acc.base + pen
    out.acc = {
      step: stepNow, of: t.acc.steps, fails: p.counters['провалы аккультурации'] ?? 0, failsTo: t.acc.failsToMarginal,
      dc, mod, adv, chance: odds(dc, mod, adv ? 1 : 0), separated: !!p.rules['сепарация'],
    }
  }
  if (status === 'вид на жительство') {
    if (p.seg < SEGMENTS.indexOf('Молодость')) {
      const ethno = s.world.cultures[here.mainCultures[0]][CULTURE_AXES.findIndex(([a]) => a === 'Этноцентризм')] === -2
      out.grewUp = { ethno, dc: t.grewUp.dc, chance: odds(t.grewUp.dc, p.stats['Смекалка']) }
    }
    const married = p.items.some((h) => h.spouse)
    out.natur = {
      step: accStep(g, p), needStep: t.naturalize.step, own: cultureHome(p, here), stazh: p.counters['Стаж здесь'] ?? 0, needStazh: t.naturalize.stazh, dc: t.naturalize.dc,
      ally: relation(g, p.birthCountry, p.country) === 'союз', married, chance: odds(t.naturalize.dc, p.stats['Смекалка'] + (married ? 2 : 0)),
    }
  }
  if (undocumented) {
    const turns = p.counters['подработка без документов'] ?? 0
    out.legal = {
      turns, every: t.legalizeTurns, left: t.legalizeTurns - (turns % t.legalizeTurns), dc: t.legalizeDc, chance: odds(t.legalizeDc, p.stats['Смекалка']),
      deportUpTo: t.deportUpTo, hostile: relation(g, p.country, p.birthCountry) === 'вражда',
    }
  }
  return out
}

/**
 * Переезды героя по журналу («переезд: А → Б (нелегально)»); год — по последней клетке до переезда.
 * Наследник садится на то же место: переезды прошлого поколения остаются в его деле, а не в паспорте.
 */
export function movesOf(s: GameState, p: Player): Passport['moves'] {
  let out: Passport['moves'] = []
  let at: { seg: number; cell: number } | undefined
  let died = false
  for (const ev of s.log) {
    if (!('p' in ev) || ev.p !== p.seat) continue
    if (ev.t === 'смерть') { died = true; continue }
    if (died) { died = false; out = []; at = undefined }
    if (ev.t === 'клетка') at = { seg: SEGMENTS.indexOf(ev.seg), cell: Math.max(0, (ev.n ?? 1) - 1) }
    if (ev.t === 'ход' && at === undefined) at = { seg: 0, cell: 0 }
    if (ev.t !== 'текст') continue
    const m = /^переезд: (.+) → (.+?)( \(нелегально\))?$/.exec(ev.text)
    if (m) out.push({ from: m[1], to: m[2], illegal: !!m[3], ...(at ? { year: content.tables.age.year + ageOf(at) } : {}) })
  }
  return out
}

/** Машиночитаемая строка паспорта: «П<АУР<<РЫБАК<ЗАБЫТЫХ<КВИТАНЦИЙ<<<…» (44 знака, как в настоящих). */
export function mrzLine(country: string, call: string, no?: string): string[] {
  const code = country.replace(/\s+/g, '').slice(0, 3).toUpperCase()
  const name = call.toUpperCase().replace(/[^А-ЯЁ0-9]+/g, '<')
  const fill = (x: string) => (x + '<'.repeat(44)).slice(0, 44)
  return [fill(`П<${code}<<${name}`), fill(`${no ?? ''}<${code}<${content.tables.age.year}`)]
}
