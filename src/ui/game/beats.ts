/**
 * Что показать игроку сейчас (этап 5б): журнал движка режется на «такты» — бросок, карта, окно «что вышло».
 * Без экрана и без React, чтобы проверять тестами. Пробная партия (Trial.tsx) делает то же по-старому.
 *
 * - Карта человека, которую он ещё не закрыл, — лист поверх дела; её такт тянется до следующей карты или хода.
 * - Проверка человека (не автоуспех), которую он ещё не досмотрел, — окно броска с разбором поправок; поверх карты или окна,
 *   если она внутри их такта, иначе — сама по себе.
 * - Окна вне карт: итог рынка (Рынок молодости — всегда, прочее — если была проверка или предмет), новый знакомый,
 *   уход с фронта (замечания Августа 26.11).
 */
import type { Item } from '../../data/schema.ts'
import type { LogEvent, Request } from '../../engine/types.ts'

export type CardEv = Extract<LogEvent, { t: 'карта' }>
export type CheckEv = Extract<LogEvent, { t: 'проверка' }>
export type MoveEv = Extract<LogEvent, { t: 'бросок' }>
export type CellEv = Extract<LogEvent, { t: 'клетка' }>

/** Ответ человека на рынке: место в журнале и что выбрал. */
export interface Act { at: number; label: string; p: number; id: string }
export type InstPlace = 'тюрьма' | 'психбольница' | 'кабала'
export interface Notice {
  at: number; end: number; who: number; kind: 'рынок' | 'знакомый' | 'фронт' | 'институт' | 'предчувствие'; title: string; ids: number[]; item?: string; actionId?: string
  /** Тюрьма, психбольница, кабала: попал или вышел (Август, 17.12 — карточка с печатью). */
  inst?: { place: InstPlace; how: 'вход' | 'выход'; turns?: number }
}

export interface View {
  card?: { at: number; end: number; ev: CardEv }
  roll?: { at: number; ev: CheckEv }
  notice?: Notice
  /** Бросок хода человека, ещё не заверенный: идёт раньше карты (Август, 04.12 — карта сразу после броска сбивала). */
  move?: { at: number; ev: MoveEv; cell?: CellEv }
}

export interface BeatInput {
  log: LogEvent[]
  seen: number
  human: (seat: number | undefined) => boolean
  acks: ReadonlySet<number>
  acts: readonly Act[]
  items: readonly Item[]
  /** Чей бросок ждёт движок (вопрос «бросок»): окно его действия ещё не кончилось — сначала кость. */
  waiting?: number
}

const hasP = (ev: LogEvent): ev is Extract<LogEvent, { p: number }> => 'p' in ev && typeof ev.p === 'number'

/** Конец такта: следующая карта или ход после i (или конец журнала). */
export function blockEnd(log: LogEvent[], i: number): number {
  const k = log.findIndex((ev, j) => j > i && (ev.t === 'карта' || ev.t === 'ход'))
  return k < 0 ? log.length : k
}

export function notices({ log, seen, human, acts, items }: BeatInput): Notice[] {
  const out: Notice[] = []
  const sorted = [...acts].sort((a, b) => a.at - b.at)
  for (const [k, m] of sorted.entries()) {
    if (m.at < seen) continue
    // Окно одного действия: до следующего ответа на рынке, следующей карты или хода.
    const nextAct = sorted.slice(k + 1).find((x) => x.p === m.p && x.at > m.at)
    const end = Math.min(blockEnd(log, m.at - 1), nextAct ? nextAct.at : Number.POSITIVE_INFINITY)
    const ids: number[] = []
    for (let i = m.at; i < end; i++) { const ev = log[i]; if (!hasP(ev) || ev.p === m.p) ids.push(i) }
    const youth = m.id.startsWith('молодость')
    const notable = ids.some((i) => log[i].t === 'проверка' || (log[i].t === 'предмет' && (log[i] as Extract<LogEvent, { t: 'предмет' }>).how === 'получен'))
    if (youth || notable) out.push({ at: m.at, end, who: m.p, kind: 'рынок', title: `${youth ? 'Рынок молодости' : 'Рынок'}: ${m.label}`, ids, actionId: m.id })
  }
  log.forEach((ev, i) => {
    // Предчувствие приходит в конце круга, а лист ложится в начале хода этого героя (Август, 18.12): у него один ход,
    // чтобы спрятать деньги, уехать или решить, за кого он. Пока его ход не начался — листа нет.
    if (ev.t === 'предчувствие' && human(ev.p)) {
      const turn = log.findIndex((x, k) => k > i && x.t === 'ход' && x.p === ev.p)
      if (turn >= seen) out.push({ at: turn, end: turn + 1, who: ev.p, kind: 'предчувствие', title: ev.title, ids: [i] })
      return
    }
    if (i < seen) return
    if (ev.t === 'предмет' && ev.how === 'получен' && human(ev.p) && items.find((it) => it.name === ev.name)?.kind === 'знакомый') {
      out.push({ at: i, end: i + 1, who: ev.p, kind: 'знакомый', title: `Новое знакомство: «${ev.name}»`, ids: [i], item: ev.name })
    }
    if (ev.t === 'институт' && ev.kind === 'фронт' && ev.how === 'выход' && human(ev.p)) {
      const next: number[] = []
      for (let k = i + 1; k < Math.min(log.length, i + 3); k++) { const x = log[k]; if (hasP(x) && x.p === ev.p) next.push(k) }
      out.push({ at: i, end: i + 1 + next.length, who: ev.p, kind: 'фронт', title: 'Война для тебя кончилась', ids: [i, ...next] })
    }
    // Тюрьма, психбольница, кабала: карточка при входе и выходе; на ней — что было сразу следом (обыск, стигма).
    if (ev.t === 'институт' && ev.kind !== 'фронт' && human(ev.p)) {
      const stop = blockEnd(log, i)
      const next: number[] = []
      for (let k = i + 1; k < stop && next.length < 3; k++) {
        const x = log[k]
        if (x.t === 'институт') break
        if (hasP(x) && x.p === ev.p && (x.t === 'предмет' || x.t === 'текст' || x.t === 'число')) next.push(k)
      }
      const end = next.length ? next[next.length - 1] + 1 : i + 1
      out.push({ at: i, end, who: ev.p, kind: 'институт', title: ev.kind, ids: [i, ...next], inst: { place: ev.kind, how: ev.how, ...(ev.turns !== undefined ? { turns: ev.turns } : {}) } })
    }
  })
  return out.sort((a, b) => a.at - b.at)
}

/**
 * Докуда журнал прочитан, когда лист убран в архив: обычно — до конца его такта; но если внутри такта человек попал в
 * тюрьму, психбольницу или кабалу (или вышел оттуда) — до этого события: следом ляжет карточка института (Август, 17.12).
 * from — сам лист (его событие в журнале), end — конец такта.
 */
export function closeAt(log: LogEvent[], from: number, end: number, human: (seat: number | undefined) => boolean): number {
  const i = log.findIndex((ev, k) => k > from && k < end && ev.t === 'институт' && ev.kind !== 'фронт' && human(ev.p))
  return i < 0 ? end : i
}

/** Что на экране сейчас: окно, карта, бросок — по порядку журнала. */
export function view(input: BeatInput): View {
  const { log, seen, human, acks } = input
  const from = Math.min(seen, log.length)
  const cardAt = log.findIndex((ev, i) => i >= from && ev.t === 'карта' && human(ev.p))
  const card = cardAt >= 0 ? { at: cardAt, end: blockEnd(log, cardAt), ev: log[cardAt] as CardEv } : undefined
  // Окно действия, которое ещё идёт (движок ждёт кость того же игрока, Рынок молодости — Август, 09.12), не открываем:
  // иначе «Что вышло» показывало начало решения без исхода, а кость шла потом, сама по себе.
  const open = (n: Notice) => input.waiting === n.who && n.end >= log.length
  const notice = notices({ ...input, seen: from }).find((n) => (!card || n.at < card.at) && !open(n))
  // Бросок — до конца ближайшего окна или такта карты; позже — своя очередь.
  const limit = notice ? notice.end : card ? card.end : log.length
  const rollAt = log.findIndex((ev, i) => i >= from && i < limit && ev.t === 'проверка' && !ev.auto && human(ev.p) && !acks.has(i))
  const roll = rollAt >= 0 ? { at: rollAt, ev: log[rollAt] as CheckEv } : undefined
  const moveAt = log.findIndex((ev, i) => i >= from && ev.t === 'бросок' && ev.why === 'ход' && human(ev.p) && !acks.has(i))
  let move: View['move']
  if (moveAt >= 0) {
    const ev = log[moveAt] as MoveEv
    const cell = log.slice(moveAt + 1, blockEnd(log, moveAt)).find((x): x is CellEv => x.t === 'клетка' && x.p === ev.p)
    move = { at: moveAt, ev, ...(cell ? { cell } : {}) }
  }
  return { ...(card ? { card } : {}), ...(roll ? { roll } : {}), ...(notice ? { notice } : {}), ...(move ? { move } : {}) }
}

/** Что идёт первым: бросок хода, бросок проверки вне такта, окно или карта. */
export function firstBeat(v: View): 'move' | 'roll' | 'notice' | 'card' | null {
  const at = (x?: { at: number }) => x?.at ?? Number.POSITIVE_INFINITY
  if (v.move && at(v.move) < Math.min(at(v.notice), at(v.card), at(v.roll))) return 'move'
  if (v.roll && at(v.roll) < Math.min(at(v.notice), at(v.card))) return 'roll'
  if (v.notice) return 'notice'
  if (v.card) return 'card'
  return v.roll ? 'roll' : null
}

/**
 * Чей лист сейчас на столе (бросок, окно, карта): пока он не убран в архив, на столе дело этого игрока, даже если
 * движок уже спрашивает следующего (Август, 08.12: «дело следующего игрока появляется раньше, чем карта первого ложится»).
 */
export function onTable(v: View): number | undefined {
  switch (firstBeat(v)) {
    case 'move': return v.move!.ev.p
    case 'roll': return v.roll!.ev.p
    case 'notice': return v.notice!.who
    case 'card': return v.card!.ev.p
    default: return undefined
  }
}

/**
 * Вопрос, который сейчас можно показать: его нет, пока на столе непрочитанное (окно, бросок). Вопрос «бросок» (кости
 * касанием, 06.12) — поле броска поверх стола или карты, к которой он относится.
 */
export function askNow(v: View, req: Request | null, isCard: (id: string) => boolean = () => true): 'card' | 'form' | 'bar' | 'roll' | null {
  if (!req) return null
  if (v.roll || v.notice || v.move) return null
  if (req.type === 'бросок') return 'roll'
  // Вопрос этой карты (выбор, козырь, характеристика) — на листе карты; любой другой ждёт, пока карту закроют.
  if (v.card) return req.card === v.card.ev.id ? 'card' : null
  // Вопрос по карте, которую вытянул не этот игрок (карты «Мира», «Смуты» — общие): тоже листом карты.
  // Метка «карты» у выбора внутри действия рынка — id действия («семья»): такой вопрос — бланком (Август, 04.12: выбор пропадал).
  if (req.card && isCard(req.card)) return 'card'
  return req.type === 'ход' ? 'bar' : 'form'
}

/** Колода карты по id: «мир.03» → «мир», «возраст.детство.37» → «возраст.детство». */
export const deckOfId = (id: string): string => id.split('.').slice(0, -1).join('.') || id

/** Последний ход человека: кубик и клетка (для строки над радио и полосы карты). */
export function lastMove(log: LogEvent[], seat: number, before = log.length): { die?: number; seg?: string; n?: number; type?: string } | undefined {
  let turn = -1
  for (let i = Math.min(before, log.length) - 1; i >= 0; i--) { const ev = log[i]; if (ev.t === 'ход' && ev.p === seat) { turn = i; break } }
  if (turn < 0) return undefined
  const out: { die?: number; seg?: string; n?: number; type?: string } = {}
  for (let i = turn + 1; i < Math.min(before, log.length); i++) {
    const ev = log[i]
    if (ev.t === 'ход') break
    if (ev.t === 'бросок' && ev.p === seat && ev.why === 'ход' && out.die === undefined) out.die = ev.value
    if (ev.t === 'клетка' && ev.p === seat) { out.seg = ev.seg; out.n = ev.n; out.type = ev.type }
  }
  return out
}

/** Поправка из разбора проверки: «Коллективизм #община +2» → ['Коллективизм #община', 2]; «класс доминирует: преимущество» — без числа. */
export function parsePart(part: string): [string, number | null] {
  const m = part.match(/^(.*?)\s*([+−-]\d+)$/)
  if (!m) return [part, null]
  return [m[1].replace(/:$/, ''), Number(m[2].replace('−', '-'))]
}
