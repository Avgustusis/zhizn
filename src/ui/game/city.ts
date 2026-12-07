/**
 * Рынок картой Города (этап 5в-5): раскладка поля «Город» настолки (три кольца и лавки), лавки из вопроса рынка,
 * квитанции отказа и предупреждения, остаток действий. Чистые функции без React: их проверяют тесты, экран только рисует.
 */
import type { Node } from '../../data/schema.ts'
import { cond, kindOf } from '../../engine/cond.ts'
import { countryOf, type G } from '../../engine/core.ts'
import { rings } from '../../engine/market.ts'
import { gateNote, gateOf } from '../../engine/turn.ts'
import type { Action, Cls, Culture, Option, Player, Request, Slot } from '../../engine/types.ts'
import { placeArt } from './art.ts'
import { actionById, content } from './content.ts'

// ── Поле ────────────────────────────────────────────────────────────────

/**
 * Размер поля в точках экрана; лавка — 136 × 132: картинка не меньше прежней (около 106 × 70), вывеска письмом —
 * отдельной полосой сбоку (Август 07.12: «вернуть прежний размер, даже увеличить, письмена — сбоку»). Районы между
 * лавками сужены, ядро — шире, Заповедник — за железной дорогой.
 */
export const MAP = { w: 1176, h: 1064 }
export const TILE = { w: 136, h: 132 }

export type Ring = 'окраина' | 'середина' | 'центр'
/** Кольца: окраина, середина и центр повторяют мир-систему (периферия, полупериферия, ядро). */
export const RINGS: { ring: Ring; label: string; x: number; y: number; w: number; h: number }[] = [
  { ring: 'окраина', label: 'Окраина · периферия', x: 6, y: 6, w: 1164, h: 1052 },
  { ring: 'середина', label: 'Середина · полупериферия', x: 112, y: 158, w: 886, h: 748 },
  { ring: 'центр', label: 'Центр · ядро', x: 218, y: 310, w: 674, h: 444 },
]

/** Лавки на поле — как на поле «Город» настолки (src/ui/… по макету City соавтора). */
export const TILES: { id: string; x: number; y: number }[] = [
  // Окраина: верхний ряд
  { id: 'Завод', x: 16, y: 16 }, { id: 'Пивная', x: 160, y: 16 }, { id: 'Двор', x: 304, y: 16 },
  { id: 'Храм', x: 736, y: 16 }, { id: 'Больница', x: 880, y: 16 }, { id: 'Вокзал', x: 1024, y: 16 },
  // Окраина: нижний ряд
  { id: 'Семья', x: 16, y: 916 }, { id: 'Барахолка', x: 160, y: 916 }, { id: 'Микрозаймы', x: 304, y: 916 },
  { id: 'Лотерея', x: 736, y: 916 }, { id: 'Притон', x: 880, y: 916 }, { id: 'Порт и склады', x: 1024, y: 916 },
  // За городской чертой — под железной дорогой
  { id: 'Заповедник', x: 1016, y: 744 },
  // Середина
  { id: 'Институт', x: 122, y: 168 }, { id: 'Спортзал', x: 268, y: 168 }, { id: 'Военная часть', x: 414, y: 168 },
  { id: 'Отделение полиции', x: 560, y: 168 }, { id: 'Дом культуры', x: 706, y: 168 }, { id: 'Клуб', x: 852, y: 168 },
  { id: 'Фонд', x: 122, y: 764 }, { id: 'Психолог', x: 268, y: 764 }, { id: 'Бордель', x: 706, y: 764 }, { id: 'Казино', x: 852, y: 764 },
  // Центр
  { id: 'Банк и Биржа', x: 228, y: 320 }, { id: 'Офисы', x: 487, y: 320 }, { id: 'Салон красоты', x: 746, y: 320 },
  { id: 'Галерея', x: 228, y: 612 }, { id: 'Контора', x: 487, y: 612 }, { id: 'Ресторан', x: 746, y: 612 },
]

export type DecorKind = 'дома' | 'стадион' | 'завод' | 'лес' | 'рельсы' | 'кварталы' | 'река' | 'лавки' | 'площадь'
/** Город между лавками: дома, промзона, лесопарк, железная дорога, река, площадь — без действий. */
export const DECOR: { name: string; kind: DecorKind; x: number; y: number; w: number; h: number; small?: string }[] = [
  { name: 'Жилой район', kind: 'дома', x: 448, y: 16, w: 280, h: 132 },
  { name: 'Стадион', kind: 'стадион', x: 448, y: 916, w: 280, h: 132 },
  { name: 'Промзона', kind: 'завод', x: 16, y: 158, w: 86, h: 300, small: 'металлургический · электростанция · текстильная фабрика · деревообработка' },
  { name: 'Лесопарк', kind: 'лес', x: 16, y: 468, w: 86, h: 438, small: 'домик лесника · пост экологов' },
  { name: 'Железная дорога', kind: 'рельсы', x: 1008, y: 158, w: 152, h: 576, small: 'вокзал — порт' },
  { name: 'Жилые кварталы', kind: 'кварталы', x: 122, y: 310, w: 86, h: 444 },
  { name: 'Река · набережная', kind: 'река', x: 902, y: 310, w: 86, h: 444 },
  { name: 'Торговая зона', kind: 'лавки', x: 414, y: 764, w: 284, h: 132, small: 'малый и средний бизнес' },
  { name: 'Парадная площадь', kind: 'площадь', x: 228, y: 462, w: 654, h: 140 },
]

export interface Place { id: string; name: string; ring: Ring | 'за городом'; about?: string; deck: boolean }

/** Здания Города (src/data/city.json) и «Контора» — у неё нет колоды знакомств, только рынок. */
export const PLACES: Place[] = [
  ...content.buildings.map((b) => ({ id: b.id, name: b.name, ring: b.ring, about: b.about, deck: !!b.deck?.length })),
  { id: 'Контора', name: 'Контора', ring: 'центр', about: 'Фасад, приёмная, папки на подпись. Здесь открывают своё дело.', deck: false },
]
export const placeById = (id: string): Place | undefined => PLACES.find((x) => x.id === id)

/** Место рынка в правилах → здание на поле (в правилах «Бар», в Городе — «Пивная»). */
const PLACE_BUILDING: Record<string, string> = {
  'Бар': 'Пивная', 'Курсы': 'Институт', 'Хобби': 'Клуб', 'Обжорство': 'Ресторан', 'Путешествие': 'Вокзал',
  'Обряд культуры': 'Дом культуры', 'Банк': 'Банк и Биржа', 'Благотворительность': 'Фонд',
}
export const buildingOfPlace = (place: string | undefined): string | undefined => (place ? PLACE_BUILDING[place] ?? place : undefined)

/** Красные плитки — пороки, как на поле. */
export const VICE = new Set(['Пивная', 'Микрозаймы', 'Лотерея', 'Притон', 'Бордель', 'Казино', 'Ресторан'])

const ART_PLACE: Record<string, string> = { 'Пивная': 'Бар', 'Институт': 'Курсы', 'Клуб': 'Хобби', 'Ресторан': 'Обжорство', 'Дом культуры': 'Обряд культуры', 'Банк и Биржа': 'Банк' }
export const buildingArt = (id: string): string | undefined => placeArt(ART_PLACE[id] ?? id)

export const YOUTH = 'Рынок молодости'

/**
 * Вывеска лавки письмом одной из семи культур — как на поле «Город» соавтора (reference/components/City.dc.html,
 * столбик справа от плаката; письменность каждой плитки снята с поля, Август 06.12).
 */
export const SIGN: Record<string, Culture> = {
  'Завод': 'Карвенцы', 'Пивная': 'Сарды', 'Двор': 'Хаддры', 'Храм': 'Олейцы', 'Больница': 'Олейцы', 'Вокзал': 'Хаддры',
  'Семья': 'Эшвины', 'Барахолка': 'Эшвины', 'Микрозаймы': 'Олейцы', 'Лотерея': 'Карвенцы', 'Притон': 'Веллийцы', 'Порт и склады': 'Сарды',
  'Институт': 'Олейцы', 'Спортзал': 'Веллийцы', 'Военная часть': 'Хаддры', 'Отделение полиции': 'Карвенцы', 'Дом культуры': 'Сарды', 'Клуб': 'Веллийцы',
  'Фонд': 'Тамирцы', 'Психолог': 'Эшвины', 'Бордель': 'Веллийцы', 'Казино': 'Тамирцы',
  'Банк и Биржа': 'Тамирцы', 'Офисы': 'Карвенцы', 'Салон красоты': 'Хаддры', 'Галерея': 'Тамирцы', 'Контора': 'Тамирцы', 'Ресторан': 'Эшвины',
  'Заповедник': 'Сарды',
}

// ── Где герой работает ──────────────────────────────────────────────────

/**
 * Работа ■ — там, где герой по логике работает (Август, 06.12: «по классу, образованию и данным дела; если сложно —
 * упрости: народ — завод, порт; олигархи — банк, офис; интеллигенция — университет, больница, галерея»).
 * Только вид: правила работы те же, меняется лавка, в которой лежат «Подработка», «Работа» и «Переработка».
 */
const CLASS_WORK: Record<Cls, string> = {
  'Народ': 'Завод', 'Армия': 'Военная часть', 'Полиция': 'Отделение полиции', 'Интеллигенция': 'Институт', 'Мафия': 'Порт и склады', 'Олигархи': 'Банк и Биржа',
}
/** Своё дело — в здании по роду дела: лавки и мастерские — на Барахолке, фирмы — в Офисах, клиника — в Больнице… */
export const BUSINESS_WORK: Record<string, string> = {
  'Точка на рынке': 'Барахолка', 'Ремонт обуви': 'Барахолка', 'Кафе на углу': 'Барахолка', 'Мастерская': 'Барахолка', 'Кооператив': 'Барахолка',
  'Рекет': 'Барахолка', 'Своя бригада': 'Завод', 'Винокурня': 'Завод', 'Крупное предприятие': 'Офисы', 'Венчурная фирма': 'Офисы',
  'Серый импорт': 'Порт и склады', 'Невольничий рынок': 'Порт и склады', 'Незаконные препараты': 'Притон', 'Частная лаборатория': 'Институт',
  'Клиника радикальной хирургии': 'Больница', 'ЧВК': 'Военная часть', 'Фермерское хозяйство': 'Заповедник',
}
/** Работы ■ найма: их лавка — место работы героя. */
export const WORK_IDS: ReadonlySet<string> = new Set(['подработка', 'работа', 'переработка'])

const holds = (p: Player, name: string) => p.items.some((h) => h.name === name)

/**
 * Место работы: по классу; диплом и личное дело уточняют. Народ с дипломом — в Офисах, без документов — в Порту
 * («здесь решают вопросы без бумаг»); интеллигенция — по сильнейшему из Интеллекта (Институт), Мудрости (Больница)
 * и Харизмы (Галерея), без диплома — в Галерее; «учит молодых» на пенсии — в Институте.
 */
export function workplace(p: Player): string {
  if (p.rules['учит молодых']) return 'Институт'
  if (p.cls === 'Народ') return holds(p, 'Без документов') ? 'Порт и склады' : holds(p, 'Диплом') || holds(p, 'Престижный диплом') ? 'Офисы' : 'Завод'
  if (p.cls === 'Интеллигенция') {
    if (!holds(p, 'Диплом') && !holds(p, 'Престижный диплом')) return 'Галерея'
    const { Интеллект: int, Мудрость: wis, Харизма: cha } = p.stats
    return wis > int && wis >= cha ? 'Больница' : cha > int && cha > wis ? 'Галерея' : 'Институт'
  }
  return CLASS_WORK[p.cls]
}

/** Здание своего дела (нет дела или дело неизвестно — Барахолка, как раньше). */
export const businessWork = (g: G, p: Player): string => {
  const biz = p.items.find((h) => kindOf(g, h) === 'дело')
  return (biz && BUSINESS_WORK[biz.name]) ?? 'Барахолка'
}

/** Где работа героя сейчас: есть своё дело — в его здании, иначе — место работы по классу. */
export const workTile = (g: G, p: Player): string => (p.items.some((h) => kindOf(g, h) === 'дело') ? businessWork(g, p) : workplace(p))

/** Лавка действия рынка: работы — на месте работы героя, своё дело — в его здании, прочее — по месту из правил. */
export function stallOfAction(g: G, p: Player, a: Action): string | undefined {
  if (a.place === YOUTH) return YOUTH
  if (WORK_IDS.has(a.id)) return workplace(p)
  if (a.id === 'дело') return businessWork(g, p)
  return buildingOfPlace(a.place)
}


/** Встреча в Городе (метка вопроса «встреча:Здание», 5в-6): здание и встреча из колоды — по началу текста вопроса. */
export function meetingOf(req: Request) {
  if (!req.card?.startsWith('встреча:')) return undefined
  const b = content.buildings.find((x) => x.id === req.card!.slice('встреча:'.length))
  const m = b?.deck?.find((x) => req.text.startsWith(`${b.name}: «${x.title}». `))
  return b && m ? { b, m } : undefined
}

// ── Лавки из вопроса рынка ──────────────────────────────────────────────

/** Знакомство в здании: можно ли, почему нет, проверка характера у двери. */
export interface Meet { open: boolean; off?: string; note?: string; ring?: true }
/** Действие места, которого нет в вопросе: не помещается в остаток хода (работа уже была, ▲▲ при одном действии). */
export interface Missing { id: string; label: string; slots: Slot[]; why: string }
export interface Stall { id: string; options: Option[]; meet?: Meet; missing: Missing[] }

/** Главный вопрос рынка — тот, где есть «закончить ход». */
export const isMarket = (req: Request): boolean => req.type === 'действие' && req.options.some((o) => o.id === 'конец')
/** Вопрос «Куда идёшь знакомиться?» — варианты сплошь здания. */
export const isMeetPick = (req: Request): boolean => req.type === 'действие' && req.options.length > 0 && req.options.every((o) => content.buildings.some((b) => b.id === o.id))

/** Варианты вопроса — по лавкам Города; знакомство — в каждом здании с колодой, по кольцам и характеру. */
export function stallsOf(req: Request, g: G, p: Player): Map<string, Stall> {
  const out = new Map<string, Stall>()
  const stall = (id: string): Stall => {
    const st = out.get(id) ?? { id, options: [], missing: [] }
    out.set(id, st)
    return st
  }
  const add = (id: string, o: Option) => { stall(id).options.push(o) }
  for (const o of req.options) {
    if (o.id === 'конец' || o.id === 'знакомство') continue
    if (o.id === 'скупка') { add('Барахолка', o); continue }
    const a = actionById(o.id)
    const b = a && stallOfAction(g, p, a)
    if (b) add(b, o)
  }
  const budget = budgetOf(req)
  const asked = new Set(req.options.map((o) => o.id.replace(/@знакомство$/, '')))
  for (const a of content.actions) {
    if (asked.has(a.id) || a.id === 'знакомство' || a.place === YOUTH) continue
    const b = stallOfAction(g, p, a)
    const why = b ? missingWhy(a, budget) : undefined
    if (b && why) stall(b).missing.push({ id: a.id, label: a.label, slots: a.slots, why })
  }
  const base = req.options.find((o) => o.id === 'знакомство')
  if (!base && budget.acts <= 0) {
    for (const b of content.buildings) if (b.deck?.length) stall(b.id).meet = { open: false, off: ACTS_OUT }
  }
  if (base) {
    const open = rings(g, p)
    for (const b of content.buildings) {
      if (!b.deck?.length) continue
      const st = stall(b.id)
      const gateAction = g.c.actions.find((x) => x.place === b.market && x.gate)
      const gate = gateAction ? gateOf(g, p, gateAction) : {}
      const ringShut = !open.includes(b.ring)
      const off = base.off ?? (ringShut ? `знакомства ${RING_AT[b.ring] ?? b.ring} — не по статусу страны` : p.counters[`здание:${b.id}:${p.seg}`] ? 'в этом отрезке здесь уже знакомство было' : gate.closed)
      st.meet = { open: !off, ...(off ? { off } : {}), ...(gate.need ? { note: gateNote(gate) } : {}), ...(ringShut ? { ring: true as const } : {}) }
    }
  }
  return out
}

const ACTS_OUT = 'действия этого хода кончились'
/** Почему действия нет в вопросе рынка: не помещается в остаток хода. Прочее (раз в жизни, не тот отрезок) — молча. */
export function missingWhy(a: Action, b: Budget): string | undefined {
  if (a.slots.includes('◆')) return undefined
  if (b.acts <= 0) return ACTS_OUT
  if (a.slots.includes('■') && b.work <= 0) return 'работа уже была в этом ходу: ■ — не чаще раза за ход'
  const acts = a.slots.length
  if (acts > b.acts) return `большой обмен ▲▲ — нужны оба действия хода, осталось ${b.acts}`
  return undefined
}

const RING_AT: Record<string, string> = { 'окраина': 'на окраине', 'середина': 'в середине', 'центр': 'в центре' }

/** Что на плитке: открыта, нет денег, закрыта, рынка нет. */
export type TileState = 'открыто' | 'нет денег' | 'закрыто' | 'пусто'
export function tileState(st: Stall | undefined): TileState {
  if (!st) return 'пусто'
  if (st.options.some((o) => !o.off) || st.meet?.open) return 'открыто'
  if (st.options.some((o) => o.off === 'нет денег')) return 'нет денег'
  return st.options.length || st.meet || st.missing.length ? 'закрыто' : 'пусто'
}

/** Слоты открытых вариантов лавки — для значков в шапке плитки: ■, ▲, ▲▲, ◆. */
export function tileSlots(st: Stall | undefined): string[] {
  if (!st) return []
  const set = new Set<string>()
  for (const o of st.options) if (o.cost) set.add(o.cost.slots.join(''))
  if (st.meet) set.add('▲')
  return [...set].sort((a, b) => a.length - b.length || a.localeCompare(b))
}

/** Самая низкая цена среди вариантов лавки (0 — есть даром). */
export function cheapest(st: Stall | undefined): number | undefined {
  const prices = (st?.options ?? []).flatMap((o) => (o.cost ? [o.cost.price] : []))
  return prices.length ? Math.min(...prices) : undefined
}

/** Цена на плитке: «даром», «3 возм.», «2–5 возм.» (от самого дешёвого до самого дорогого варианта). */
export function priceSpan(st: Stall | undefined): string {
  const prices = (st?.options ?? []).flatMap((o) => (o.cost ? [o.cost.price] : []))
  if (!prices.length) return ''
  const lo = Math.min(...prices)
  const hi = Math.max(...prices)
  if (!hi) return 'даром'
  return lo === hi ? `${lo} возм.` : `${lo}–${hi} возм.`
}

/** Подпись знакомства в лавке: проверка характера у двери и шанс на «Знакомого» (в Центре — выше). */
export function meetNote(id: string, meet: Meet): string {
  const t = content.tables.city
  const b = content.buildings.find((x) => x.id === id)
  const from = t.acqFrom - (b?.ring === 'центр' ? t.acqCenterBonus : 0)
  return [meet.note ?? '', `встреча из колоды здания: шаг характера; если на встрече 📇 — d6 ${from}–6: «Знакомый»; раз в отрезок`].filter(Boolean).join(' · ')
}

/** Подпись варианта без слотов и цены — они уже значками. */
export function noteWithoutCost(note: string | undefined, cost: Option['cost']): string | undefined {
  if (!note || !cost) return note
  const parts = note.split(' · ')
  if (parts[0] === cost.slots.join('')) parts.shift()
  if (cost.price && parts[0] === `${cost.price} возм.`) parts.shift()
  return parts.join(' · ') || undefined
}

// ── Остаток действий ────────────────────────────────────────────────────

export interface Budget { acts: number; work: number; youth: number }
/** Сколько осталось: из вопроса движка (старые сохранения — по тексту вопроса). */
export function budgetOf(req: Request): Budget {
  if (req.budget) return req.budget
  const acts = Number(/Действий осталось: (\d+)/.exec(req.text)?.[1] ?? 0)
  return { acts, work: /работа уже была/.test(req.text) ? 0 : 1, youth: /◆/.test(req.text) ? 1 : 0 }
}

/** Плашка-легенда — слово в слово с полем «Город» соавтора (блок «Ход на рынке»). */
export const LEGEND: [Slot | '▲▲', string][] = [
  ['■', 'Работа или Дело (стоит одно действие ▲) — не больше раза за ход'],
  ['▲', 'Малый обмен или знакомство'],
  ['▲▲', 'Большой обмен — оба действия'],
  ['◆', 'Решение рынка молодости: 3 жетона на вход в Молодость, одно за ход; на выходе сгорают'],
]
export const LEGEND_NOTE = 'За ход — два действия ▲▲; работа ■ тратит одно из них. Всё — после хода; любое можно пропустить.'

// ── Квитанции ───────────────────────────────────────────────────────────

/** Квитанция: отказ (лавка закрыта) или предупреждение (шанс не дойти, риск облавы). */
export interface Ticket { kind: 'отказ' | 'предупреждение'; place: string; title: string; lines: string[]; rows?: { what: string; why: string }[] }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Число со знаком минус типографским: −5. */
const num = (n: number): string => (n < 0 ? `−${-n}` : String(n))

/** Отказ — по причине из движка: деньги, здоровье, идеология, статус страны, характер, учёт… Заголовок — словами Бюро. */
export function refusal(g: G, p: Player, place: string, off: string, price?: number, from?: boolean): Ticket {
  const c = countryOf(g, p)
  const t = (title: string, ...lines: string[]): Ticket => ({ kind: 'отказ', place, title, lines: lines.filter(Boolean) })
  const why = cap(off)
  const has = /^нужно: есть «(.+?)»$/.exec(off)
  const hinders = /^нельзя, если есть «(.+?)»$/.exec(off)
  const rule = /правило «(.+?)»/.exec(off)
  const stat = /(Сила|Выносливость|Ловкость|Интеллект|Мудрость|Харизма|Смекалка|Красота) [+−-]?\d/.exec(off)
  if (off === 'нет денег') return t('У вас недостаточно возможностей', price ? `Нужно: ${from ? 'от ' : ''}${price} возм. · у вас: ${num(p.vozm)}` : `У вас: ${num(p.vozm)} возм.`)
  if (/возм\. [+−-]?\d+ и выше/.test(off)) return t('У вас недостаточно возможностей', why, `У вас: ${num(p.vozm)} возм.`)
  if (off === ACTS_OUT) return t('Действия кончились', 'За ход — два действия ▲▲; оба уже потрачены. Закончи ход.')
  if (/работа уже была/.test(off)) return t('Работа уже была в этом ходу', why)
  if (/нужны оба действия/.test(off)) return t('Не хватает действий', why)
  if (/не по статусу страны/.test(off)) {
    const open = rings(g, p)
    return t('Знакомства — не по статусу страны', `${c.name}: ${c.pos}; вам открыто: ${open.join(', ')}`, 'Периферия — окраина; полупериферия — окраина и середина; ядро — все три кольца. Олигархам — везде, Мафии — на кольцо глубже.')
  }
  if (rule?.[1] === 'срыв') return t('Срыв: рынок закрыт', 'До конца отрезка открыты только больница, психолог, семья и Дом культуры.')
  if (rule?.[1] === 'карантин') return t('Карантин', 'До следующего круга: из работ только Подработка, из рынка — больница и семья.')
  if (rule) return t(`Не положено: правило «${rule[1]}»`, why)
  if (/псих\./.test(off)) return t('У вас недостаточно психического здоровья', why, `У вас: псих. ${num(p.psy)}`)
  if (/физ\./.test(off)) return t('У вас недостаточно физического здоровья', why, `У вас: физ. ${num(p.phys)}`)
  if (/убеждений|не в твоём характере/.test(off)) return t('Против ваших убеждений', why)
  if (/гражданин|гражданства/.test(off)) return t('Только для граждан страны', why)
  if (/Без документов/.test(off)) return t('Нет документов', why)
  if (/^нельзя, если идеология/.test(off)) return t('Запрещено в вашей стране', why, `${c.name}: ${c.ideology}`)
  if (/идеология/.test(off)) return t('Не положено в вашей стране', why, `${c.name}: ${c.ideology}`)
  if (/страна: /.test(off)) return t('Не по статусу страны', why, `${c.name}: ${c.pos}`)
  if (/уже было|уже знакомство/.test(off)) return t('Уже было в этом отрезке', why)
  if (/Банк не верит|кредитор/.test(off)) return t('Банк отказал', why)
  if (/Судимость|Учёт|«Долг»/.test(off)) return t('Отказ по учёту', why)
  if (/отрезок: /.test(off)) return t('Не по возрасту', why)
  if (/культур/.test(off)) return t('Не по вашей культуре', why)
  if (/эмигрант/.test(off)) return t('Только для эмигрантов', why)
  if (/нет своего дела/.test(off)) return t('Своё дело уже есть', why)
  if (/своё дело/.test(off)) return t('Нужно своё дело', why)
  if (/на складе/.test(off)) return t('Нет в продаже', why)
  if (/предмет вида «вещь»/.test(off)) return t('Нужна вещь', why)
  if (has) return t(`Нужно: «${has[1]}»`, why)
  if (hinders) return t(`Мешает «${hinders[1]}»`, why)
  if (/Сплочённость/.test(off)) return t('Не по Сплочённости', why)
  if (stat) return t(`Не хватает: ${stat[1]}`, why)
  return t('Отказ в обслуживании', why)
}

/** Место из правил — то же, что здание: в лавке его имя лишнее («Бар» в Пивной, «Банк» в Банке и Бирже). */
const SAME_PLACE: Record<string, string> = { 'Бар': 'Пивная', 'Банк': 'Банк и Биржа' }

/** Имя места в начале подписи лишнее в этой лавке: оно и есть лавка (или её другое имя). «Путешествие» на Вокзале — нужно. */
export function redundantPlace(o: { id: string }, building: string): string | undefined {
  const place = actionById(o.id.replace(/@знакомство$/, ''))?.place
  return place && (place === building || SAME_PLACE[place] === building) ? place : undefined
}

/**
 * Подпись варианта в лавке: «Бар: −1 возм. → +2 псих.» в Пивной → «−1 возм. → +2 псих.»; а на Вокзале «Путешествие: → +2 псих.»
 * остаётся как есть (Август 07.12: без слова «Путешествие» казалось, что путешествовать с карты нельзя).
 */
export function shortLabel(o: { id: string; label: string }, building: string): string {
  const place = redundantPlace(o, building)
  return place && o.label.startsWith(`${place}: `) ? o.label.slice(place.length + 2) : o.label
}

/** Заголовок лавки в виде «Список» — как на карте; у Дома культуры — пометка «ритуал твоей культуры». */
export const stallTitle = (building: string): string => placeById(building)?.name ?? building

/** Квитанция закрытой плитки: главная причина в заголовке, ниже — каждый вариант со своей. */
export function tileTicket(g: G, p: Player, st: Stall): Ticket {
  const name = placeById(st.id)?.name ?? st.id
  const closed = st.options.filter((o) => o.off)
  const money = closed.filter((o) => o.off === 'нет денег')
  const prices = money.map((o) => o.cost?.price ?? 0)
  const head = money.length ? refusal(g, p, name, 'нет денег', Math.min(...prices), new Set(prices).size > 1)
    : closed.length ? refusal(g, p, name, closed[0].off!, closed[0].cost?.price)
    : st.meet && !st.meet.open ? refusal(g, p, name, st.meet.off ?? 'закрыто')
    : st.missing.length ? refusal(g, p, name, st.missing[0].why)
    : refusal(g, p, name, 'сейчас здесь нечего делать')
  const rows = [
    ...closed.map((o) => ({ what: shortLabel(o, st.id), why: o.off === 'нет денег' ? `нет денег: нужно ${o.cost?.price ?? '?'} возм.` : o.off! })),
    ...(st.meet && !st.meet.open ? [{ what: 'Знакомство', why: st.meet.off ?? 'закрыто' }] : []),
    ...st.missing.map((m) => ({ what: m.label, why: m.why })),
  ]
  return rows.length > 1 ? { ...head, rows } : head
}

/** Предупреждение у открытого варианта: характер может не пустить, незаконное — риск облавы. */
export function warning(g: G, p: Player, place: string, o: Option): Ticket | undefined {
  const lines: string[] = []
  const gate = /⚠ шанс (\d+)%: d6 (\d)–6( × \d)? \((.+?)\)/.exec(o.note ?? '')
  if (gate) lines.push(`Характер (${gate[4]}): шанс дойти до двери ${gate[1]}% — d6 ${gate[2]}–6${gate[3] ?? ''}`)
  const a = actionById(o.id)
  if (a && !o.id.endsWith('@знакомство')) {
    const risk = lawRisk(g, p, a.effect)
    if (risk) lines.push(`Облава: d6 ${risk.range} — ${Math.round((risk.faces / 6) * 100)}%. Штраф −3 возм., второй раз за отрезок — тюрьма`)
  }
  return lines.length ? { kind: 'предупреждение', place, title: 'Предупреждение', lines } : undefined
}

/** Риск облавы в этой стране: шаг «закон ловушки» под условием (незаконно здесь) — грань d6. */
export function lawRisk(g: G, p: Player, nodes: Node[] | undefined): { range: string; faces: number } | undefined {
  for (const n of nodes ?? []) {
    if (!('if' in n) || !('then' in n)) continue
    const d6 = n.then.find((x): x is Extract<Node, { d6: unknown }> => 'd6' in x)
    const hit = d6 && Object.entries(d6.d6).find(([, list]) => list.some((x) => 'rule' in x && x.rule === 'закон ловушки'))
    if (!hit || !cond(g, p, n.if)) continue
    const [lo, hi] = hit[0].split('-').map(Number)
    return { range: hit[0].replace('-', '–'), faces: (hi ?? lo) - lo + 1 }
  }
  return undefined
}

/** Номер квитанции — от номера вопроса и места: одинаковый при каждом открытии. */
export function ticketNo(n: number, place: string): string {
  let h = n * 7919
  for (const ch of place) h = (h * 31 + ch.charCodeAt(0)) % 1000003
  return String(h % 100000).padStart(5, '0')
}
