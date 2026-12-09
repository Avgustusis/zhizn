/** Исполнитель карт: обходит шаги эффекта (`Node`) и меняет состояние. Там, где нужен игрок, задаёт вопрос. */
import { STATS, type Node } from '../data/schema.ts'
import { ask, countryOf, clamp, emit, say, type Flow, type G } from './core.ts'
import { cond, cultureLean, has, type Ctx } from './cond.ts'
import { addParam, charStep, enterInst, gainItem, leaveInst, loseItem, rollDie, setClass, setParam, statCap, tapDie } from './change.ts'
import { firstCheck, polesIn, previewCheck, runCheck, spend, strongIn, type CheckPreview } from './checks.ts'
import { RULE_NOTES, runRule } from './rules.ts'
import { frontLoss } from './war.ts'
import { epidemicSoft } from './items.ts'
import { keepClass, saveVozm, softenLoss } from './tricks.ts'
import { poleDelta } from './poles.ts'
import type { Player, Stat } from './types.ts'
import { gsClass } from './family.ts'


/** Попадает ли значение кубика в диапазон «1-2» или «6». */
const inRange = (range: string, v: number): boolean => {
  const [a, b] = range.split('-').map(Number)
  return v >= a && v <= (b ?? a)
}

/** В ветке есть шаг «+1 к характеристике проверки» — тогда характеристику выбирает игрок. */
const usesStat = (nodes: Node[]): boolean => JSON.stringify(nodes).includes('"addUsed"')

/** Ветка полюса в колоде «по полюсам»: при «сильно» числа на 1 крупнее. Явное `strong` в условии — числа уже точные. */
function branchCtx(g: G, p: Player, ctx: Ctx, c: Parameters<typeof cond>[2]): Ctx {
  if (!ctx.polar || ctx.strong) return ctx
  if (!strongIn(g, p, c)) return ctx
  return { ...ctx, strong: true, strongPole: polesIn(c).find((pole) => cultureLean(g, p, pole) === 2) }
}

/** Выполнить шаги по порядку. Смерть игрока обрывает карту. */
export function* run(g: G, p: Player, nodes: Node[], ctx: Ctx): Flow {
  for (const node of nodes) {
    if (!p.alive) return
    yield* runNode(g, p, node, ctx)
  }
}

function* runNode(g: G, p: Player, n: Node, ctx: Ctx): Flow {
  if ('add' in n) {
    const c = n.cap !== undefined ? { ...ctx, cap: n.cap } : ctx
    for (const [param, delta] of Object.entries(n.add)) {
      // Фронт: потеря физ. в событии меньше у офицера и при «Беречь себя»; «Боевые друзья» могут её отменить.
      const parts: [string, number][] = []
      const note = (why: string, was: number, now: number) => { if (now !== was) parts.push([why, now - was]); return now }
      let d = param === 'физ' && delta < 0 && ctx.deck === 'фронт' && p.inst?.kind === 'фронт' ? note('фронт', delta, yield* frontLoss(g, p, delta)) : delta
      // Полюса культуры: Порядок — катастрофы мягче, Риск — Возможности крупнее, Цинизм — обман слабее.
      d = note('положение культуры', d, poleDelta(g, p, param, d, ctx))
      // «Фильтр-бочка Олан»: эпидемии бьют на 1 мягче.
      if (param === 'физ' && d < 0) d = note('«Фильтр-бочка»', d, Math.min(0, d + epidemicSoft(g, p, ctx.card)))
      // «Офшор», «Сосед-электрик»: потеря Возможностей на картах.
      if (param === 'возм' && d < 0 && ctx.source === 'карта') d = note('предмет', d, yield* saveVozm(g, p, d, ctx))
      // Козыри после броска — только защитные: смягчить потерю, пока не сработала (Август, 08.12).
      if ((param === 'физ' || param === 'псих' || param === 'возм') && d < 0 && p.alive) yield* softenLoss(g, p, param, d, ctx)
      addParam(g, p, param, d, { ...c, base: delta, parts })
    }
  } else if ('say' in n) say(g, p, n.say)
  else if ('if' in n) {
    if (cond(g, p, n.if, ctx)) yield* run(g, p, n.then, branchCtx(g, p, ctx, n.if))
    else if (n.else) yield* run(g, p, n.else, ctx)
  } else if ('cases' in n) {
    const hit = n.cases.find((c) => cond(g, p, c.if, ctx))
    if (hit) yield* run(g, p, hit.then, branchCtx(g, p, ctx, hit.if))
    else if (n.else) yield* run(g, p, n.else, ctx)
  } else if ('d6' in n) {
    // Один бросок на уровень карты; исход открывает новый уровень со своим броском.
    ctx.d6 ??= {}
    if (ctx.d6.value === undefined) ctx.d6.value = ctx.tapDie ? yield* tapDie(g, p, 6, 'рынок молодости', ctx.tapDie) : rollDie(g, p, 6, 'карта')
    const v = ctx.d6.value
    for (const [range, then] of Object.entries(n.d6)) if (inRange(range, v)) yield* run(g, p, then, { ...ctx, d6: {} })
  } else if ('die' in n) {
    // Бросок другого кубика (d10, d12): всегда отдельный, с d6 карты не делится.
    const v = rollDie(g, p, n.die, `d${n.die}`)
    for (const [range, then] of Object.entries(n.out)) if (inRange(range, v)) yield* run(g, p, then, { ...ctx, d6: {} })
  } else if ('choose' in n) {
    // Черта характера обязывает (фронт): если хоть один вариант «обязан», открыты только такие.
    const bound = n.choose.map((o) => !!o.must && cond(g, p, o.must, ctx))
    const forced = bound.some(Boolean)
    const options = n.choose.map((o, i) => ({
      id: String(i), label: o.label, effect: o.then,
      ...((): { note?: string } => { const r = o.then.find((x) => 'rule' in x && RULE_NOTES[x.rule]) as { rule: string; arg?: string } | undefined; return r ? { note: RULE_NOTES[r.rule](g, p, r.arg) } : {} })(),
      ...((): { check?: CheckPreview } => { const c = firstCheck(o.then); return c ? { check: previewCheck(g, p, c, ctx) } : {} })(),
      ...(!cond(g, p, o.if, ctx) ? { off: 'недоступно' } : forced && !bound[i] ? { off: 'не в твоём характере' } : {}),
    }))
    if (options.every((o) => o.off)) { say(g, p, 'ни один вариант не доступен'); return }
    const id = yield* ask(g, p, 'карта', title(g, ctx), options, { card: ctx.card, force: true })
    const o = n.choose[Number(id)]
    ctx.shared.chose.push(o.label)
    emit(g, { t: 'выбор', p: p.seat, label: o.label })
    yield* run(g, p, o.then, ctx)
  } else if ('check' in n) {
    const ok = yield* runCheck(g, p, n.check, ctx, usesStat([...n.success, ...n.failure]))
    yield* run(g, p, ok ? n.success : n.failure, ctx)
  } else if ('gain' in n) {
    const h = yield* gainItem(g, p, n.gain, n.adopted ? { adopted: true } : {})
    if (h && ctx.card) h.origin = ctx.card
  }
  else if ('lose' in n) yield* loseItem(g, p, n.lose, !!n.price, ctx.tags.includes('#утрата'))
  else if ('rule' in n) yield* runRule(g, p, n.rule, n.arg, ctx)
  else if ('charStep' in n) charStep(g, p, n.charStep, n.n ?? 1)
  else if ('mod' in n) p.mods.push({ ...n.mod, seg: p.seg })
  else if ('cls' in n) { if (!(yield* keepClass(g, p, n.cls, ctx))) setClass(g, p, gsClass(g, p, n.cls)) }
  else if ('stab' in n) {
    const c = ctx.target !== undefined ? g.s.world.countries[ctx.target] : countryOf(g, p)
    const w = g.c.tables.world.stability
    c.stability = clamp(c.stability + n.stab, w.min, w.max)
  } else if ('miracle' in n) {
    const list = n.miracle === 'любая' ? [...STATS] : n.miracle
    const stat = (list.length === 1 ? list[0] : yield* ask(g, p, 'характеристика', 'Чудо: какая характеристика?', list.map((s) => ({ id: s, label: `${s} ${p.stats[s]}` })), { card: ctx.card })) as Stat
    if (!p.unsealed.includes(stat)) p.unsealed.push(stat)
    p.counters['чудо'] = (p.counters['чудо'] ?? 0) + 1
    addParam(g, p, stat, g.c.tables.caps.miracleAdd, { ...ctx, cap: g.c.tables.caps.miracle })
  } else if ('prison' in n) {
    const t = g.c.tables.inst.prison
    const turns = n.prison === 'тяжёлое' ? rollDie(g, p, t.heavyDie, 'срок') + t.heavyAdd : rollDie(g, p, t.light, 'срок')
    enterInst(g, p, 'тюрьма', turns, ctx.tags[0])
  } else if ('term' in n) { if (p.inst) p.inst.left = Math.max(0, p.inst.left + n.term) }
  else if ('later' in n) p.laters.push({ when: n.later.when, then: n.later.then, ...(ctx.card ? { card: ctx.card } : {}), ...(n.later.until ? { seg: p.seg } : {}) })
  else if ('release' in n) yield* leaveInst(g, p, !!n.noStigma)
  else if ('useTrump' in n) {
    const h = p.items.find((x) => n.useTrump.includes(x.name))
    const a = h ? yield* ask(g, p, 'козырь', `Сыграть «${h.name}»?`, [{ id: 'да', label: `сыграть «${h.name}»` }, { id: 'нет', label: 'оставить' }], { card: ctx.card, force: true }) : 'нет'
    if (h && a === 'да') { spend(g, p, h); yield* run(g, p, n.then, ctx) } else yield* run(g, p, n.else, ctx)
  } else if ('cancelable' in n) {
    const h = p.items.find((x) => n.cancelable.includes(x.name))
    const a = h ? yield* ask(g, p, 'отмена', `Отменить последствия козырем «${h.name}»?`, [{ id: 'да', label: `сыграть «${h.name}»` }, { id: 'нет', label: 'оставить' }], { card: ctx.card, force: true }) : 'нет'
    if (h && a === 'да') spend(g, p, h)
    else yield* run(g, p, n.then, ctx)
  } else if ('flag' in n) p.flags[n.flag] = true
  else if ('income' in n) p.income.push({ add: n.income, until: n.until, seg: p.seg })
  else if ('allowCls' in n) {
    const a = yield* ask(g, p, 'класс', `Перейти в класс ${n.allowCls}?`, [{ id: 'да', label: `перейти в класс ${n.allowCls}` }, { id: 'нет', label: `остаться: ${p.cls}` }], { card: ctx.card, force: true })
    if (a === 'да') setClass(g, p, n.allowCls)
  } else if ('addOneOf' in n) {
    const stat = yield* ask(g, p, 'характеристика', `${n.n > 0 ? '+' : ''}${n.n} к одной характеристике`, n.addOneOf.map((s) => ({ id: s, label: `${s} ${p.stats[s]}`, ...(n.n > 0 && p.stats[s] >= (ctx.cap ?? statCap(g, p, s)) ? { off: 'потолок' } : {}) })).map(openIfAllOff), { card: ctx.card })
    addParam(g, p, stat, n.n, ctx)
  } else if ('addClassStat' in n) {
    const fit = g.c.tables.work.fit[p.cls]
    if (n.both) for (const s of fit) addParam(g, p, s, n.addClassStat, ctx)
    else {
      const stat = yield* ask(g, p, 'характеристика', `+${n.addClassStat} к характеристике своего класса`, fit.map((s) => ({ id: s, label: `${s} ${p.stats[s]}` })), { card: ctx.card })
      addParam(g, p, stat, n.addClassStat, ctx)
    }
  } else if ('addUsed' in n) { if (ctx.shared.used) addParam(g, p, ctx.shared.used, n.addUsed, ctx) }
  else if ('addPredisp' in n) addParam(g, p, p.predisp, n.addPredisp, ctx)
  else if ('halve' in n) { if (p.vozm > 0) addParam(g, p, 'возм', -Math.floor(p.vozm / 2), ctx) }
  else if ('set' in n) for (const [param, v] of Object.entries(n.set)) setParam(g, p, param, v)
  else if ('workoff' in n) { if (p.inst) p.inst.workoff = n.workoff }
  else if ('noAging' in n) p.noAging += n.noAging
  else if ('pension' in n) p.pensionAdd += n.pension
  else if ('everySeg' in n) p.everySeg.push(n.everySeg)
  else if ('installments' in n) p.installments.push({ left: n.installments, each: n.each })
  else if ('reshuffle' in n) ctx.shared.dispose = 'замешать'
  else if ('bottom' in n) { /* сыгранная карта и так уходит под низ колоды */ }
  else throw new Error(`неизвестный шаг: ${JSON.stringify(n)}`)
}

/** Если закрыты все варианты (все характеристики на потолке), вопрос остаётся — выбор ничего не изменит. */
function openIfAllOff<T extends { off?: string }>(o: T, _i: number, all: T[]): T {
  if (all.every((x) => x.off)) { const { off: _off, ...rest } = o; return rest as T }
  return o
}

function title(g: G, ctx: Ctx): string {
  const card = ctx.card ? g.cards.get(ctx.card)?.card : undefined
  return card ? `${card.title}. ${card.text || card.src}` : 'Что выбираешь?'
}

export { has }
