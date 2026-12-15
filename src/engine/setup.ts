/** Подготовка партии: мир (культуры, страны, отношения), стопки карт и рождение игроков. */
import { CLASSES, CULTURE_AXES, CULTURES, IDEOLOGIES, RACES, SEGMENTS, STATS } from '../data/schema.ts'
import { ask, die, emit, pick, rnd, roll3, say, seedRng, shuffle, type Flow, type G } from './core.ts'
import { charAxisOf, cultureAxisOf, newCtx } from './cond.ts'
import { FRONT_IDEOLOGIES, presetOf, type Preset } from './presets.ts'
import { gainItem } from './change.ts'
import { run } from './exec.ts'
import { markEntry, meaningAtBirth, meaningPiles, settle } from './meaning.ts'
import { cityPiles } from './market.ts'
import { taleHero, taleWorld } from './tale.ts'
import type { Cls, Country, Culture, GameConfig, GameState, Ideo, Player, Race, Relation, Stat } from './types.ts'

export function newState(config: GameConfig): GameState {
  return {
    version: 1, config, rng: seedRng(config.seed), phase: 'подготовка', round: 0, worldTurns: 0, current: 0,
    world: { countries: [], relations: {}, cultures: {} as GameState['world']['cultures'] },
    piles: {}, players: [], graves: [], log: [], uid: 0, asked: 0, todo: {},
  }
}

// ── Мир ─────────────────────────────────────────────────────────────────

/** Профиль культуры: 3 оси «сильно», 3 «умеренно», остальные нейтральны; полюс — монеткой. */
export function cultureProfile(g: G): number[] {
  const t = g.c.tables.culture
  const prof = Array<number>(CULTURE_AXES.length).fill(0)
  shuffle(g, CULTURE_AXES.map((_, i) => i)).slice(0, t.strong + t.moderate).forEach((axis, k) => {
    prof[axis] = (k < t.strong ? 2 : 1) * (rnd(g, 2) ? 1 : -1)
  })
  return prof
}

function take<T>(g: G, from: readonly T[], n: number, except: readonly T[] = []): T[] {
  return shuffle(g, from.filter((x) => !except.includes(x))).slice(0, n)
}

/** Население по кубикам: тип по позиции, основные расы и культуры, 0–3 меньшинства («Типы стран»). */
export function randomPopulation(g: G, c: Pick<Country, 'pos'>): Pick<Country, 'multicultural' | 'mainRaces' | 'mainCultures' | 'minorityRaces' | 'minorityCultures'> {
  const t = g.c.tables.world
  const multicultural = die(g, 6) > t.homogeneousUpTo[c.pos]
  const n = () => (multicultural ? t.multiMain[0] + rnd(g, t.multiMain[1] - t.multiMain[0] + 1) : 1)
  const mainRaces = take<Race>(g, RACES, n())
  const mainCultures = take<Culture>(g, CULTURES, n())
  const minorityRaces: Race[] = []
  const minorityCultures: Culture[] = []
  const minorities = die(g, t.minorityDie) - 1
  for (let i = 0; i < minorities; i++) {
    if (!multicultural && die(g, 6) <= t.minorityRaceUpTo) minorityRaces.push(...take<Race>(g, RACES, 1, [...mainRaces, ...minorityRaces]))
    else minorityCultures.push(...take<Culture>(g, CULTURES, 1, [...mainCultures, ...minorityCultures]))
  }
  return { multicultural, mainRaces, mainCultures, minorityRaces, minorityCultures }
}

/** Стабильность на старте: позиция, идеология против культуры большинства, отчуждённый Народ. Профили культур должны быть готовы. */
export function startStability(g: G, c: Pick<Country, 'pos' | 'ideology' | 'alienated' | 'mainCultures'>): number {
  const t = g.c.tables.world
  const against = againstCulture(g, c.ideology, c.mainCultures[0])
  const stability = t.stability.start + (c.pos === 'ядро' ? t.stability['ядро'] : c.pos === 'периферия' ? t.stability['периферия'] : 0)
    + (against ? t.stability.ideologyVsCulture : 0) + (c.alienated === 'Народ' ? t.stability.alienatedPeople : 0)
  return Math.min(t.stabilityCap[c.ideology] ?? t.stability.max, Math.max(t.stability.min, stability))
}

function makeCountry(g: G, id: number, pos: Country['pos'], fixed?: Ideo): Country {
  const t = g.c.tables.world
  const pop = randomPopulation(g, { pos })
  const ideology = fixed ?? pick(g, IDEOLOGIES)
  const { dominant, alienated } = classesFor(g, ideology)
  const country: Country = {
    id, name: t.countries[id].name, pos, ...pop,
    ideology, dominant, alienated, stability: startStability(g, { pos, ideology, alienated, mainCultures: pop.mainCultures }), fashionIn: pop.mainRaces[0], fashionOut: pop.mainRaces[0], war: false, powerChanges: 0,
  }
  rollFashion(g, country)
  return country
}

/** Мода: одна раса в моде, другая нет; при сильном Этноцентризме в моде всегда раса большинства. */
export function rollFashion(g: G, c: Country): void {
  const ethno = g.s.world.cultures[c.mainCultures[0]][cultureAxisOf('Этноцентризм')[0]] === -2
  c.fashionIn = ethno ? c.mainRaces[0] : pick(g, RACES)
  c.fashionOut = pick(g, RACES.filter((r) => r !== c.fashionIn))
}

/**
 * Идеология против культуры (решено 17.11): у культуры большинства сильное (±2) положение на полюсе из таблицы.
 * Смотрят на саму культуру, без сдвига от идеологии.
 */
export function againstCulture(g: G, ideology: Country['ideology'], culture: Culture): boolean {
  const [axis, sign] = cultureAxisOf(g.c.tables.world.against[ideology])
  return g.s.world.cultures[culture][axis] === 2 * sign
}

/** Доминирующий и отчуждённый класс по таблице «Идеологии и классы»; совпали — перебросить отчуждённый. */
export function classesFor(g: G, ideology: Country['ideology']): { dominant: Cls; alienated: Cls } {
  const row = g.c.tables.world.ideologyClasses[ideology]
  const byDie = (list: [number, Cls][]) => { const r = die(g, 6); return list.find(([hi]) => r <= hi)![1] }
  const dominant = byDie(row.dom)
  let alienated = byDie(row.ali)
  while (alienated === dominant) alienated = byDie(row.ali)
  return { dominant, alienated }
}

/** Мир: культуры, страны (строи — по кубикам или заданные: режим «Фронт»), отношения. */
export function setupWorld(g: G, ideologies?: Ideo[]): void {
  const t = g.c.tables.world
  for (const c of CULTURES) g.s.world.cultures[c] = cultureProfile(g)
  const positions = shuffle(g, [...t.positions])
  g.s.world.countries = positions.map((pos, id) => makeCountry(g, id, pos, ideologies?.[id]))
  for (let a = 0; a < positions.length; a++) for (let b = a + 1; b < positions.length; b++) {
    const r = die(g, 6)
    const rel: Relation = r <= t.relations['вражда'] ? 'вражда' : r <= t.relations['нейтралитет'] ? 'нейтралитет' : 'союз'
    g.s.world.relations[`${a}-${b}`] = rel
  }
  for (const c of g.s.world.countries) emit(g, { t: 'мир', kind: 'страна', c: c.id, text: `${c.name}: ${c.pos}, ${c.ideology}; правит ${c.dominant}, отчуждён ${c.alienated}; стабильность ${c.stability}` })
}

/** Стопки: колоды событий (стопка класса — у каждого класса своя), люди, «Верхи», «Дно», смыслы. */
export function setupPiles(g: G): void {
  for (const [deck, cards] of Object.entries(g.c.decks)) {
    if (deck === 'класс' || deck === 'класс.юность') {
      for (const cls of CLASSES) g.s.piles[`${deck}.${cls}`] = shuffle(g, cards.filter((c) => c.cls === cls).map((c) => c.id))
    } else g.s.piles[deck] = shuffle(g, cards.filter((c) => !c.cell).map((c) => c.id))
  }
  for (const deck of ['Верхи', 'Дно'] as const) {
    g.s.piles[deck] = shuffle(g, g.c.items.filter((i) => i.deck === deck).flatMap((i) => Array<string>(Math.max(1, i.copies)).fill(i.name)))
  }
  meaningPiles(g)
  cityPiles(g)
}

// ── Рождение ────────────────────────────────────────────────────────────

/** 3d6 → уровень шкалы −3…+3 по верхним границам. */
function scale(g: G, bounds: number[], adv = 0): number {
  const { sum } = roll3(g, adv)
  return bounds.findIndex((hi) => sum <= hi) - 3
}

/**
 * Раса и культура по составу страны — два отдельных d10, как в книге (§ 1, соавтор 14.12): 1–8 — основная (при двух
 * основных 1–4 / 5–8, при трёх — поровну), 9–10 — меньшинство этого рода, если оно в стране есть.
 */
function origin(g: G, c: Country): { race: Race; culture: Culture } {
  const from = g.c.tables.birth.minorityFrom
  const race = die(g, 10) >= from && c.minorityRaces.length ? pick(g, c.minorityRaces) : pick(g, c.mainRaces)
  const culture = die(g, 10) >= from && c.minorityCultures.length ? pick(g, c.minorityCultures) : pick(g, c.mainCultures)
  return { race, culture }
}

/** Всё, что решается при рождении: по кубикам («Быль») или сборкой («Сказка»). */
export interface BirthData {
  sex: Player['sex']; country: Country; race: Race; culture: Culture
  fin: number; pos: number; coh: number; cls: Cls; phys: number
  stats: Record<Stat, number>; predisp: Stat; character: number[]
}

/** Госсоциализм — без Олигархов: строка Финансов +2/+3 даёт Полицию («номенклатура», 24.11). */
export const birthClass = (cls: Cls, c: Country): Cls => (cls === 'Олигархи' && c.ideology === 'Госсоциализм' ? 'Полиция' : cls)

/** «Быль»: всё по кубикам. */
function rolledBirth(g: G): BirthData {
  const t = g.c.tables.birth
  const sex = rnd(g, 2) ? 'м' : 'ж'
  const country = g.s.world.countries[rnd(g, g.s.world.countries.length)]
  const { race, culture } = origin(g, country)
  const fin = scale(g, t.narrow, t.finAdv[country.pos])
  const pos = scale(g, t.narrow)
  const coh = scale(g, t.wide)
  const phys = t.genetics[roll3(g).sum]
  const cls = birthClass(t.familyClass[String(fin)][die(g, 6) - 1], country)
  const stats = Object.fromEntries(STATS.map((s) => [s, die(g, t.statDie)])) as Record<Stat, number>
  stats['Смекалка'] = Math.floor((stats['Харизма'] + stats['Мудрость'] + stats['Интеллект']) / 3)
  const character = Array<number>(7).fill(0)
  character[rnd(g, 7)] = rnd(g, 2) ? 1 : -1
  return { sex, country, race, culture, fin, pos, coh, cls, phys, stats, predisp: t.predisp[die(g, 6) - 1], character }
}

export function* birth(g: G, seat: number, gen = 1): Flow<Player> {
  return yield* born(g, seat, gen, rolledBirth(g))
}

/**
 * Родиться с этими данными: игрок, предметы семьи, смысл. meaning — смысл выбран при сборке («Сказка»);
 * нет — Династия или бросок поиска, как обычно.
 */
export function* born(g: G, seat: number, gen: number, d: BirthData, meaning?: (p: Player) => Flow | void, family = true): Flow<Player> {
  const t = g.c.tables.birth
  const { sex, country, race, culture, fin, pos, coh, cls, phys, stats, predisp, character } = d
  const p: Player = {
    seat, name: g.s.config.seats[seat].name, gen, alive: true, finished: false,
    sex, race, culture, birthCountry: country.id, country: country.id, citizenship: [country.id],
    fin, pos, coh, familyCls: cls, cls, start: { fin, pos, coh, cls },
    phys, psy: t.scale5[String(coh)], vozm: t.scale5[String(fin)] + t.scale5[String(pos)],
    stats, predisp, unsealed: [], character,
    seg: 0, cell: 0, turns: 0, skip: 0, stazh: 0, stazhHire: 0, donations: 0,
    items: [], achieved: {}, approved: [], happiness: 0,
    flags: {}, counters: {}, visits: {}, entry: {},
    mods: [], laters: [], income: [], pensionAdd: 0, everySeg: [], installments: [], noAging: 0, youthTokens: 0, rules: {},
  }
  g.s.players[seat] = p
  if (cls === 'Армия') p.flags['Армия, война'] = true
  say(g, p, `${p.name}: ${family ? (sex === 'м' ? 'мальчик' : 'девочка') : sex === 'м' ? 'мужчина' : 'женщина'}, ${race}, ${culture}; ${country.name}; семья — ${cls}; финансы ${fin}, положение ${pos}, сплочённость ${coh}`)
  // Что даёт семья: каждая строка таблицы — свой бросок (у героя режима «Фронт» предметы заданы пресетом).
  if (family) for (const line of t.items) yield* run(g, p, line, newCtx('правило'))
  if (family && fin >= t.trumpChoiceFrom) {
    const trumps = g.c.items.filter((i) => i.kind === 'козырь' && i.deck === 'каталог' && i.name !== 'Семейные сбережения')
    const name = yield* ask(g, p, 'предмет', 'Семья с состоянием: ещё один обычный козырь на выбор.', trumps.map((i) => ({ id: i.name, label: i.name, note: Object.values(i.src).join(' · ') })))
    yield* gainItem(g, p, name)
  }
  markEntry(g, p)
  if (meaning) { const flow = meaning(p); if (flow) yield* flow }
  else yield* meaningAtBirth(g, p)
  settle(g, p)
  return p
}

/**
 * Герой режима «Фронт» (presets.ts): данные пресета, страна — случайная. Живёт с последней клетки прошлого отрезка:
 * первый ход входит в свой отрезок — бросок на смысл, клетка с картой, рынок; повестка — со второго хода.
 */
function* presetHero(g: G, seat: number, id: Preset | undefined): Flow<Player> {
  const d = presetOf(id)
  const country = g.s.world.countries[rnd(g, g.s.world.countries.length)]
  const culture = pick(g, country.mainCultures)
  const character = Array<number>(7).fill(0)
  for (const [pole, n] of d.character) { const [axis, sign] = charAxisOf(pole); character[axis] = sign * n }
  const data: BirthData = { sex: d.sex, country, race: d.race, culture, fin: d.fin, pos: d.pos, coh: d.coh, cls: d.cls, phys: d.phys, stats: { ...d.stats }, predisp: d.predisp, character }
  const p = yield* born(g, seat, 1, data, () => undefined, false)
  p.psy = d.psy
  p.vozm = d.vozm
  p.stazh = d.stazh
  p.stazhHire = d.stazh
  for (const f of d.flags) p.flags[f] = true
  for (const name of d.items) yield* gainItem(g, p, name)
  p.seg = SEGMENTS.indexOf(d.seg) - 1
  p.cell = g.c.board.segments[p.seg].cells.length - 1
  say(g, p, `режим «Фронт»: ${d.title.toLowerCase()} — ${d.legend}`)
  settle(g, p)
  return p
}

export function* setup(g: G): Flow {
  if (g.s.config.scenario === 'война') {
    // Режим «Фронт»: военная диктатура, госсоциализм, национализм, теократия и пятый строй случайно; страны — вперемешку.
    const rest = IDEOLOGIES.filter((x) => !(FRONT_IDEOLOGIES as readonly string[]).includes(x))
    setupWorld(g, shuffle(g, [...FRONT_IDEOLOGIES, pick(g, rest)]))
    setupPiles(g)
    yield* presetHero(g, 0, g.s.config.preset)
    for (let seat = 1; seat < g.s.config.seats.length; seat++) yield* birth(g, seat)
  } else if (g.s.config.start === 'tale') {
    // «Сказка» («Легенда», «Сага»): мир и героев собирают игроки (концепция, «Сказка»).
    yield* taleWorld(g)
    setupPiles(g)
    for (let seat = 0; seat < g.s.config.seats.length; seat++) yield* taleHero(g, seat)
  } else {
    setupWorld(g)
    setupPiles(g)
    for (let seat = 0; seat < g.s.config.seats.length; seat++) yield* birth(g, seat)
  }
  g.s.phase = 'игра'
}

