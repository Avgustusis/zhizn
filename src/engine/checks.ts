/** Проверка: 3d6 + характеристика ≥ сложность, со всеми поправками («Проверки»). */
import type { Check, Cond, Node } from '../data/schema.ts'
import type { PoleTag } from '../data/tables.ts'
import { CHAR_AXES, CULTURE_AXES } from '../data/schema.ts'
import { ask, clamp, countryOf, emit, say, type Flow, type G, checkDice, tapped } from './core.ts'
import { cond, countryProfile, cultureLean, effStat, isMinority, kindOf, newCtx, pairOf, privilege, profileOf, sexStanding, type Ctx } from './cond.ts'
import { addParam, count, removeHeld, rollDie } from './change.ts'
import { run } from './exec.ts'
import { cigarettesOk } from './tricks.ts'
import { appetiteBeauty, bribeCost, dignityStats } from './poles.ts'
import type { Held, Player, Stat, Tag } from './types.ts'

// ── Шансы ───────────────────────────────────────────────────────────────

/** Распределения суммы: 3d6, 4d6 без низшего, 4d6 без высшего. */
const DIST: Record<number, number[]> = { 0: [], 1: [], [-1]: [] }
for (const adv of [0, 1, -1]) {
  const d = Array<number>(19).fill(0)
  const n = adv === 0 ? 3 : 4
  const total = 6 ** n
  for (let i = 0; i < total; i++) {
    const dice = Array.from({ length: n }, (_, k) => (Math.floor(i / 6 ** k) % 6) + 1)
    let sum = dice.reduce((a, b) => a + b, 0)
    if (adv > 0) sum -= Math.min(...dice)
    if (adv < 0) sum -= Math.max(...dice)
    d[sum] += 1 / total
  }
  DIST[adv] = d
}
/** Шанс выбросить не меньше need. */
export function chance(need: number, adv = 0): number {
  let s = 0
  for (let v = Math.max(3, need); v <= 18; v++) s += DIST[adv][v]
  return need <= 3 ? 1 : s
}

// ── Ситуативные поправки по тегам ───────────────────────────────────────

export interface Mods { add: number; adv: boolean; dis: boolean; parts: string[] }

function poleParts(g: G, p: Player, stat: Stat, tags: Tag[], list: PoleTag[] | undefined, strength: number, label: string, out: Mods): void {
  for (const e of list ?? []) {
    if (!tags.includes(e.tag)) continue
    if (e.stat && e.stat !== stat) continue
    if (e.pair !== undefined && e.pair !== !!pairOf(g, p)) continue
    if (e.who === 'чужак' && !isMinority(g, p)) continue
    if (e.who === 'пол+' && sexStanding(g, p) <= 0) continue
    if (e.who === 'пол−' && sexStanding(g, p) >= 0) continue
    out.add += e.sign * strength
    out.parts.push(`${label} ${e.tag} ${e.sign * strength > 0 ? '+' : ''}${e.sign * strength}`)
  }
}

/** Все ситуативные поправки к проверке с этими тегами: культура, характер, предметы, класс, идеология, мода, временные. */
export function situational(g: G, p: Player, stat: Stat, ctx: Ctx): Mods {
  const t = g.c.tables
  const tags = ctx.tags
  const out: Mods = { add: 0, adv: false, dis: false, parts: [] }
  const c = countryOf(g, p)
  // Культура игрока. В колоде «по полюсам» карта сама описывает полюса — бонус тега не добавляется.
  if (!ctx.polar) {
    const prof = profileOf(g, p)
    CULTURE_AXES.forEach(([a, b], i) => { if (prof[i]) poleParts(g, p, stat, tags, t.cultureTags[prof[i] < 0 ? a : b], Math.abs(prof[i]), prof[i] < 0 ? a : b, out) })
    const env = countryProfile(g, c)
    CULTURE_AXES.forEach(([a, b], i) => { if (env[i]) poleParts(g, p, stat, tags, t.countryCultureTags[env[i] < 0 ? a : b], Math.abs(env[i]), `страна: ${env[i] < 0 ? a : b}`, out) })
  }
  CHAR_AXES.forEach(([a, b], i) => { const v = p.character[i]; if (v) poleParts(g, p, stat, tags, t.characterTags[v < 0 ? a : b], Math.abs(v), v < 0 ? a : b, out) })
  // Предметы: сама карта, тень, сторона Партнёра или Супруга(и). «Престижный диплом» заменяет «Диплом».
  const prestige = p.items.some((h) => h.name === 'Престижный диплом')
  for (const h of p.items) {
    const item = g.items.get(h.name)
    if (!item || (prestige && h.name === 'Диплом')) continue
    const side = item.sides ? (h.spouse ? item.sides.spouse : item.sides.partner) : undefined
    for (const b of [...(item.bonus ?? []), ...(item.shadow?.bonus ?? []), ...(side?.bonus ?? [])]) {
      if (!b.tags.some((x) => tags.includes(x)) || !cond(g, p, b.if, ctx)) continue
      if (b.add) { out.add += b.add; out.parts.push(`«${h.name}» ${b.add > 0 ? '+' : ''}${b.add}`) }
      if (b.adv) { out.adv = true; out.parts.push(`«${h.name}» преимущество`) }
      if (b.dis) { out.dis = true; out.parts.push(`«${h.name}» помеха`) }
    }
  }
  // Класс: доминирующему — преимущество в его тегах, отчуждённому — помеха.
  if (t.classTags[p.cls].some((x) => tags.includes(x))) {
    if (c.dominant === p.cls) { out.adv = true; out.parts.push('класс доминирует: преимущество') }
    if (c.alienated === p.cls) { out.dis = true; out.parts.push('класс отчуждён: помеха') }
  }
  // Кризис подавлен: до следующего мирового хода отчуждённому классу помеха в #политика и #закон (репрессии; решено 17.11).
  if (c.suppressed && c.alienated === p.cls && tags.some((x) => x === '#политика' || x === '#закон')) { out.dis = true; out.parts.push('репрессии после кризиса: помеха') }
  // Аппетит на периферии: полнота — сытая жизнь, +1 к Красоте в проверках (решено 19.11).
  if (appetiteBeauty(g, p, stat)) { out.add += 1; out.parts.push('Аппетит на периферии +1') }
  // Сепарация: держишься своих — +1 к #община, если в стране есть диаспора твоей культуры.
  if (p.rules['сепарация'] && tags.includes('#община') && c.minorityCultures.includes(p.culture)) { out.add += 1; out.parts.push('диаспора +1') }
  if (tags.some((x) => t.privilege.tags.includes(x))) {
    const priv = privilege(g, p)
    if (priv) { out.add += priv; out.parts.push(`привилегии ${priv > 0 ? '+' : ''}${priv}`) }
  }
  for (const e of t.ideologyTags[c.ideology]) {
    if (!tags.includes(e.tag)) continue
    if (e.who === 'большинство' && isMinority(g, p)) continue
    if (e.who === 'чужак' && !isMinority(g, p)) continue
    if (e.who && e.who !== 'большинство' && e.who !== 'чужак' && e.who !== p.cls) continue
    out.add += e.add
    out.parts.push(`${c.ideology} ${e.tag} ${e.add > 0 ? '+' : ''}${e.add}`)
  }
  if (t.beauty.fashionTags.some((x) => tags.includes(x))) {
    if (c.fashionIn === p.race) { out.add += 1; out.parts.push('раса в моде +1') }
    if (c.fashionOut === p.race) { out.add -= 1; out.parts.push('раса не в моде −1') }
  }
  // Сильно открытая культура страны: любая раса не большинства даёт +1 в #любовь.
  if (tags.includes(t.beauty.exoticTag) && !c.mainRaces.includes(p.race) && countryProfile(g, c)[10] === 2) {
    out.add += 1; out.parts.push('экзотика +1')
  }
  for (const m of p.mods) {
    if (!modApplies(g, m, ctx)) continue
    if (m.add) { out.add += m.add; out.parts.push(`поправка ${m.add > 0 ? '+' : ''}${m.add}`) }
    if (m.adv) out.adv = true
    if (m.dis) out.dis = true
  }
  out.add = clamp(out.add, -t.check.situationalCap, t.check.situationalCap)
  return out
}

function modApplies(g: G, m: Player['mods'][number], ctx: Ctx): boolean {
  if (m.fork) return !!ctx.card && g.cards.get(ctx.card)?.card.title === m.fork
  return !m.tag || ctx.tags.includes(m.tag)
}

// ── Поправки карты ──────────────────────────────────────────────────────

/** Полюса культуры, от которых зависит условие (без `strong` и вне отрицаний). */
export function polesIn(c: Cond | undefined, out: string[] = []): string[] {
  if (!c) return out
  if ('all' in c) c.all.forEach((x) => polesIn(x, out))
  else if ('any' in c) c.any.forEach((x) => polesIn(x, out))
  else if ('culture' in c && !c.strong) out.push(c.culture)
  return out
}
/** Игрок «сильно» клонится к одному из полюсов условия. */
export const strongIn = (g: G, p: Player, c: Cond | undefined): boolean => polesIn(c).some((pole) => cultureLean(g, p, pole) === 2)

function trumpOf(c: Cond | undefined): string | undefined {
  if (!c) return undefined
  if ('has' in c) return c.has
  if ('all' in c) return c.all.map(trumpOf).find(Boolean)
  if ('any' in c) return c.any.map(trumpOf).find(Boolean)
  return undefined
}

// ── Проверка ────────────────────────────────────────────────────────────

/** Провести проверку. Возвращает успех. */
export function* runCheck(g: G, p: Player, check: Check, ctx: Ctx, askStat = false): Flow<boolean> {
  let dcBase = check.dc
  let add = 0
  let adv = false
  let dis = false
  let auto = false
  const notes: string[] = []
  for (const m of check.mods ?? []) {
    if (!cond(g, p, m.if, ctx)) continue
    if (m.spend) {
      const name = trumpOf(m.if)
      const h = name ? p.items.find((x) => x.name === name) : undefined
      if (!h) continue
      const a = yield* ask(g, p, 'козырь', `Потратить «${h.name}» на эту проверку?`, [{ id: 'да', label: `сыграть «${h.name}»` }, { id: 'нет', label: 'оставить' }], { card: ctx.card, force: true })
      if (a === 'нет') continue
      spend(g, p, h)
    }
    // Колода «по полюсам»: поправка записана для «сильно», при «умеренно» — на 1 от обычного.
    const moderate = !!ctx.polar && !m.fixed && polesIn(m.if).length > 0 && !strongIn(g, p, m.if)
    if (m.dc !== undefined) dcBase = moderate ? check.dc + Math.sign(m.dc - check.dc) : m.dc
    if (m.add) { const v = moderate ? Math.sign(m.add) : m.add; add += v; notes.push(`карта ${v > 0 ? '+' : ''}${v}`) }
    if (m.adv) adv = true
    if (m.dis) dis = true
    if (m.auto) auto = true
  }
  // Какой характеристикой бросать: та, с которой шанс выше.
  const options = [...(Array.isArray(check.stat) ? check.stat : [check.stat]).map((stat) => ({ stat, dc: dcBase })), ...(check.or ?? []), ...(Array.isArray(check.stat) ? [] : dignityStats(g, p, check.stat, ctx.tags).map((stat) => ({ stat, dc: dcBase })))]
  const rate = (o: { stat: Stat; dc: number }) => {
    const s = situational(g, p, o.stat, ctx)
    const a = net(adv || s.adv || p.predisp === o.stat, dis || s.dis || !!ctx.dis)
    return { ...o, s, a, chance: chance(o.dc - effStat(g, p, o.stat) - add - s.add, a) }
  }
  const rated = options.map(rate)
  let best = rated.reduce((a, b) => (b.chance > a.chance ? b : a))
  if (askStat && rated.length > 1) {
    const id = yield* ask(g, p, 'характеристика', 'Чем бросаешь проверку?', rated.map((r) => ({ id: r.stat, label: `${r.stat} ${r.dc}`, note: `${Math.round(r.chance * 100)}%` })), { card: ctx.card })
    best = rated.find((r) => r.stat === id)!
  }
  const stat = best.stat
  const value = effStat(g, p, stat)
  const mod = add + best.s.add + (ctx.penalty ?? 0)
  ctx.shared.used = stat

  // Козырь — до броска и сверх потолка ±3.
  let trump = 0
  let risky: Held | undefined
  if (!auto) {
    const t = yield* offerTrump(g, p, ctx.tags, { stat, dc: best.dc, value, mod, adv: best.a }, ctx.card)
    trump = t.add
    auto = t.auto
    risky = t.risky
  }

  // Цинизм: взятка вместо броска в проверке #бюрократия или #закон (решено 19.11): −2 возм. (сильно −1), d6 2–6 — автоуспех,
  // 1 — не взяли: провал и −1 псих.; деньги не возвращаются.
  let bribeFail = false
  const bribe = bribeCost(g, p, ctx.tags)
  if (!auto && bribe && p.vozm >= bribe) {
    const now = Math.round(chance(best.dc - value - mod - trump, best.a) * 100)
    const a = yield* ask(g, p, 'проверка', `Проверка: ${stat} ${best.dc}, шанс ${now}%. Цинизм: дать взятку вместо броска?`, [
      { id: 'бросок', label: 'бросать', note: `шанс ${now}%` },
      { id: 'взятка', label: `взятка: −${bribe} возм.`, note: 'd6 2–6 — автоуспех (83%); 1 — не взяли: провал и −1 псих.' },
    ], { card: ctx.card, force: true })
    if (a === 'взятка') {
      addParam(g, p, 'возм', -bribe, newCtx('правило'))
      count(p, 'взятка')
      if (rollDie(g, p, 6, 'взятка: берут на 2–6') >= 2) { say(g, p, 'взятку взяли'); auto = true } else { say(g, p, 'взятку не взяли'); bribeFail = true }
    }
  }
  // Поправки по именам — для разбора броска на экране («Коллективизм #община +2», «раса в моде +1»); сумма — mod.
  const parts = [...notes, ...best.s.parts, ...(ctx.penalty ? [`донос ${ctx.penalty > 0 ? '+' : ''}${ctx.penalty}`] : [])]
  // Кости: у человека в партии «кости касанием» — сам, до броска экран показывает разбор поправок (Август, 06.12).
  const roll: { dice: number[]; sum: number; tap?: true } = auto || bribeFail ? { dice: [], sum: 0 }
    : yield* checkDice(g, p, best.a, { stat, dc: best.dc, value, mod, trump, ...(check.what ? { what: check.what } : {}), ...(parts.length ? { parts } : {}) }, ctx.card)
  const ok = !bribeFail && (auto || roll.sum + value + mod + trump >= best.dc)
  if (bribeFail) addParam(g, p, 'псих', -1, newCtx('правило'))
  emit(g, { t: 'проверка', p: p.seat, stat, dice: roll.dice, kept: roll.sum, value, mod, trump, dc: best.dc, ok, adv: best.a, ...(auto ? { auto: true as const } : {}), ...(check.what ? { what: check.what } : {}), ...(parts.length ? { parts } : {}), ...tapped(roll) })
  if (!ok) ctx.shared.failed = true
  // Поправки «до следующей проверки» сгорают.
  p.mods = p.mods.filter((m) => !(m.until === 'проверка' && modApplies(g, m, ctx)))
  // Антикозырь: сила сработала, катастрофа на d6 1–2 идёт сверху.
  yield* riskAfter(g, p, risky, ctx)
  return ok
}

const net = (adv: boolean, dis: boolean): number => (adv && !dis ? 1 : dis && !adv ? -1 : 0)

/** Козырь до броска: что сыграно — прибавка, автоуспех или антикозырь (его катастрофа — после броска, riskAfter). */
export interface TrumpPlayed { add: number; auto: boolean; risky?: Held }

/**
 * Вопрос «сыграть козырь?» перед проверкой: козыри, антикозыри и расходные вещи с подходящей меткой (или «к любой
 * проверке»). Общий для проверок карт и проверок по правилам — бегство, граница, диплом, натурализация, легализация,
 * трибунал и прочие (Август, 13.12: «иногда не везде есть возможность применить козырь»).
 */
export function* offerTrump(g: G, p: Player, tags: Tag[], at: { stat: Stat; dc: number; value: number; mod: number; adv: number }, card?: string): Flow<TrumpPlayed> {
  const plays = playable(g, p, tags)
  if (!plays.length) return { add: 0, auto: false }
  const now = Math.round(chance(at.dc - at.value - at.mod, at.adv) * 100)
  const id = yield* ask(g, p, 'козырь', `Проверка: ${at.stat} ${at.dc}, шанс ${now}%. Сыграть козырь?`, [
    ...plays.map((x) => ({ id: `${x.h.uid}:${x.i}`, label: `«${x.h.name}»: ${x.auto ? 'автоуспех' : `+${x.add}`}` })),
    { id: 'нет', label: 'без козыря' },
  ], { ...(card ? { card } : {}), force: true })
  const used = plays.find((x) => `${x.h.uid}:${x.i}` === id)
  if (!used) return { add: 0, auto: false }
  const out: TrumpPlayed = { add: used.auto ? 0 : used.add, auto: used.auto }
  if (kindOf(g, used.h) === 'антикозырь') { out.risky = used.h; count(p, 'антикозырь сыгран') }
  spend(g, p, used.h)
  // «Взрывчатка»: d6 1 — рвануло не там, −3 физ.
  if (used.h.name === 'Взрывчатка' && rollDie(g, p, 6, '«Взрывчатка»: на 1 рвануло не там') === 1) { say(g, p, 'рвануло не там'); addParam(g, p, 'физ', -3, newCtx('правило')) }
  return out
}

/** Антикозырь: сила сработала, катастрофа на d6 1–2 идёт сверху. */
export function* riskAfter(g: G, p: Player, risky: Held | undefined, ctx: Ctx): Flow {
  if (!risky) return
  const item = g.items.get(risky.name)
  if (rollDie(g, p, 6, `риск «${risky.name}»`) <= 2 && item?.risk) yield* run(g, p, item.risk, { ...ctx, source: 'правило' })
}

/**
 * Проверка по правилу (не с карты): козырь до броска, кости, запись в журнал. tags — к каким козырям она открыта.
 * Возвращает успех и брошенное (для своих последствий у вызывающего).
 */
export function* ruleCheck(g: G, p: Player, at: { stat: Stat; dc: number; value: number; mod?: number; adv?: number; what: string; parts?: string[]; tags: Tag[] }, ctx: Ctx = newCtx('правило')): Flow<boolean> {
  const mod = at.mod ?? 0
  const adv = at.adv ?? 0
  const t = yield* offerTrump(g, p, at.tags, { stat: at.stat, dc: at.dc, value: at.value, mod, adv }, ctx.card)
  const info = { stat: at.stat, dc: at.dc, value: at.value, mod, what: at.what, ...(t.add ? { trump: t.add } : {}), ...(at.parts?.length ? { parts: at.parts } : {}) }
  const roll: { dice: number[]; sum: number; tap?: true } = t.auto ? { dice: [], sum: 0 } : yield* checkDice(g, p, adv, info, ctx.card)
  const ok = t.auto || roll.sum + at.value + mod + t.add >= at.dc
  emit(g, { t: 'проверка', p: p.seat, stat: at.stat, dice: roll.dice, kept: roll.sum, value: at.value, mod, trump: t.add, dc: at.dc, ok, adv, what: at.what, ...(t.auto ? { auto: true as const } : {}), ...(at.parts?.length ? { parts: at.parts } : {}), ...tapped(roll) })
  yield* riskAfter(g, p, t.risky, ctx)
  return ok
}

/** Козыри, антикозыри и расходные вещи игрока, которыми можно усилить проверку с этими тегами. */
/** Козыри к проверке с этими тегами (прибавка или автоуспех) — до броска. */
export function playable(g: G, p: Player, tags: Tag[]): { h: Held; i: number; add: number; auto: boolean }[] {
  const out: { h: Held; i: number; add: number; auto: boolean }[] = []
  for (const h of p.items) {
    const item = g.items.get(h.name)
    item?.play?.forEach((pl, i) => {
      if (!pl.add && !pl.auto) return
      // «Блок сигарет»: валюта только в тюрьме и кабале.
      if (pl.rule === 'Только в тюрьме и кабале: там это валюта' && !cigarettesOk(p)) return
      if (!pl.any && !(pl.tags ?? []).some((x) => tags.includes(x))) return
      out.push({ h, i, add: pl.add ?? 0, auto: !!pl.auto })
    })
  }
  return out
}

/** Сыграть одноразовую карту: минус использование, без использований — карта уходит. */
export function spend(g: G, p: Player, h: Held): void {
  emit(g, { t: 'предмет', p: p.seat, name: h.name, how: 'сыгран' })
  if (h.uses && h.uses > 1) { h.uses -= 1; return }
  removeHeld(g, p, h)
}

/** Что игрок видит о проверке до броска: характеристика, сложность, его поправки, шанс (козыри не считаются). */
export interface CheckPreview { stat: Stat; dc: number; value: number; mod: number; parts: string[]; adv: number; chance: number; auto: boolean; tags: Tag[] }

/** Расчёт проверки без броска и без вопросов — для подсказки у варианта выбора. Козыри «по желанию» не учитываются. */
export function previewCheck(g: G, p: Player, check: Check, ctx: Ctx): CheckPreview {
  let dcBase = check.dc
  let add = 0
  let adv = false
  let dis = false
  let auto = false
  const parts: string[] = []
  for (const m of check.mods ?? []) {
    if (m.spend || !cond(g, p, m.if, ctx)) continue
    const moderate = !!ctx.polar && !m.fixed && polesIn(m.if).length > 0 && !strongIn(g, p, m.if)
    if (m.dc !== undefined) dcBase = moderate ? check.dc + Math.sign(m.dc - check.dc) : m.dc
    if (m.add) { const v = moderate ? Math.sign(m.add) : m.add; add += v; parts.push(`карта ${v > 0 ? '+' : ''}${v}`) }
    if (m.adv) adv = true
    if (m.dis) dis = true
    if (m.auto) auto = true
  }
  const options = [...(Array.isArray(check.stat) ? check.stat : [check.stat]).map((stat) => ({ stat, dc: dcBase })), ...(check.or ?? []), ...(Array.isArray(check.stat) ? [] : dignityStats(g, p, check.stat, ctx.tags).map((stat) => ({ stat, dc: dcBase })))]
  const rated = options.map((o) => {
    const s = situational(g, p, o.stat, ctx)
    const a = net(adv || s.adv || p.predisp === o.stat, dis || s.dis || !!ctx.dis)
    return { ...o, s, a, chance: auto ? 1 : chance(o.dc - effStat(g, p, o.stat) - add - s.add - (ctx.penalty ?? 0), a) }
  })
  const best = rated.reduce((x, y) => (y.chance > x.chance ? y : x))
  return {
    stat: best.stat, dc: best.dc, value: effStat(g, p, best.stat), mod: add + best.s.add + (ctx.penalty ?? 0), parts: [...parts, ...best.s.parts],
    adv: best.a, chance: best.chance, auto, tags: ctx.tags,
  }
}

/** Первая проверка в шагах (для подсказки у варианта). */
export function firstCheck(nodes: Node[] | undefined): Check | undefined {
  for (const n of nodes ?? []) {
    if ('check' in n) return n.check
    const inner = 'then' in n && Array.isArray(n.then) ? firstCheck(n.then as Node[]) : undefined
    if (inner) return inner
  }
  return undefined
}
