/**
 * Листы поверх стола (этап 5б-3, 5в-2): карта события, бросок с разбором поправок, бланк вопроса, окно «что вышло», меню отладки.
 * Карта въезжает слева листом в краске колоды и уходит вправо печатью «В архив»; варианты — графы бланка словами карты:
 * галочка только отмечает, ответ — печатью «Принято» (её ставит сам игрок). Кости касанием (Август, 06.12): грани бегут
 * по случайным последовательностям, значение — та грань, что видна в миг печати «Заверено»; поле броска — внизу, в рамке нард.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { renderNodes } from '../../data/render.ts'
import type { GameState, LogEvent, Option, Request } from '../../engine/types.ts'
import { SrcLayout } from '../Card.tsx'
import { describe } from '../log.ts'
import { Rich } from '../Rich.tsx'
import { capital, compactLines, glyphText, noteBeyondLabel, optionWords, traceChannel } from '../text.ts'
import { artUrl, countryColor, DECK_COLORS, DECK_NAMES, DECK_TECHNIQUE, deckBase, itemLook, placeArt, placeTitle, youthArt } from './art.ts'
import { useChoice } from './choice.ts'
import { buildingArt, meetingOf, noteWithoutCost } from './city.ts'
import { lastMove, parsePart, type CardEv, type CellEv, type CheckEv, type MoveEv, type Notice } from './beats.ts'
import { faceAt, newSpinner } from './dice.ts'
import { actionById, cardById, content, signed, splitName } from './content.ts'
import { CostChips } from './Slots.tsx'

const SEG_CODE: Record<string, string> = { 'детство': 'Детство', 'юность': 'Юность', 'молодость': 'Молодость', 'зрелость': 'Зрелость', 'старость': 'Старость', 'древность': 'Древность' }
const KIND: Record<string, string> = { 'Б': 'Бывает', 'П': 'Проверка', 'Р': 'Решение' }
/** Причины закрытия, которые игроку важно видеть сразу (как в пробной партии). */
export const SHOWN_OFF = /убеждений|Банк не верит|кредитор не даст|нет денег|не в твоём характере|без гражданства/

// ── Кости ────────────────────────────────────────────────────────────────

/** Кость с цифрой: D6 — квадрат, D4 — треугольник, D8 — ромб, D10 — «воздушный змей» (как в макете 5а). */
function DieFace({ die, shown, size = 56, cls = '', label }: { die: number; shown: number; size?: number; cls?: string; label: string }) {
  const shape = die === 4 ? <polygon points="30,4 56,52 4,52" className="body" />
    : die === 8 ? <polygon points="30,2 58,30 30,58 2,30" className="body" />
    : die === 10 ? <><polygon points="30,2 56,24 30,58 4,24" className="body" /><path d="M4,24 L30,34 L56,24 M30,34 L30,58" className="facet" /></>
    : <rect x="6" y="6" width="48" height="48" rx="8" className="body" />
  const y = die === 4 ? 44 : die === 10 ? 25 : 37
  return (
    <svg className={'mk-poly' + cls} viewBox="0 0 60 60" width={size} height={size} aria-label={label}>
      {shape}
      <text x="30" y={y} textAnchor="middle">{shown}</text>
    </svg>
  )
}

/** Кость, чьё значение уже решено (старые сохранения, «Ход за ИИ»): пока крутится — мелькают случайные грани. */
export function Die({ die, value, dim, size = 56, spin }: { die: number; value: number; dim?: boolean; size?: number; spin?: boolean }) {
  const [face, setFace] = useState(() => 1 + Math.floor(Math.random() * die))
  useEffect(() => {
    if (!spin) return
    const t = window.setInterval(() => setFace(1 + Math.floor(Math.random() * die)), 85)
    return () => window.clearInterval(t)
  }, [spin, die])
  const cls = (dim ? ' g-dim' : '') + (spin === undefined ? '' : spin ? ' g-spin' : ' g-land')
  return <DieFace die={die} shown={spin ? face : value} size={size} cls={cls} label={spin ? `D${die}: крутится` : `D${die}: ${value}`} />
}

/** Маленькая кость в строке: «[D6 4]». */
export function DieChip({ die, value }: { die: number; value: number }) {
  return <span className="g-diechip" title={`D${die}`}><Die die={die} value={value} size={20} /></span>
}

// ── Печати-кнопки ────────────────────────────────────────────────────────

/**
 * Печать, которую ставит сам игрок: «Принято» (красная), «В архив» (синяя, одной строкой — та же печать, что потом
 * ложится на лист; Август, 06.12: «В» над «Архив» резало глаз). Круглая «Заверено» у костей — SealButton.
 */
export function StampButton({ lines, tone = 'red', round, archive, onPress, label }: { lines: string[]; tone?: 'red' | 'blue'; round?: boolean; archive?: boolean; onPress: () => void; label: string }) {
  return (
    <button className={`g-stamp-btn ${tone}${round ? ' round' : ''}${archive ? ' archive' : ''}`} onClick={(ev) => { ev.stopPropagation(); onPress() }} aria-label={label}>
      {lines.map((l, i) => <span key={i}>{l}</span>)}
    </button>
  )
}

/** Круглая синяя печать «Заверено» (Август, 06.12: «сделай печать красивее»): по кольцу — «Бюро переписи · бросок заверен», в середине — лента со словом. */
function SealButton({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <button className="g-seal-btn" onClick={(ev) => { ev.stopPropagation(); onPress() }} aria-label={label}>
      <svg className="g-seal-svg" viewBox="0 0 120 120" aria-hidden>
        {/* Надписи по кольцу — дугами сверху и снизу, обе читаются прямо; лента их не закрывает. */}
        <defs>
          <path id="g-seal-top" d="M22.6,38.6 A43,43 0 0,1 97.4,38.6" />
          <path id="g-seal-bottom" d="M19.4,79.8 A46,46 0 0,0 100.6,79.8" />
        </defs>
        <circle cx="60" cy="60" r="56" className="g-seal-o" />
        <circle cx="60" cy="60" r="50.5" className="g-seal-i" />
        <circle cx="60" cy="60" r="34.5" className="g-seal-i" />
        <text className="g-seal-ring"><textPath href="#g-seal-top" startOffset="50%" textAnchor="middle">БЮРО ПЕРЕПИСИ</textPath></text>
        <text className="g-seal-ring"><textPath href="#g-seal-bottom" startOffset="50%" textAnchor="middle">БРОСОК ЗАВЕРЕН</textPath></text>
        <rect x="5" y="47.5" width="110" height="25" rx="2" className="g-seal-band" />
        <text x="60" y="65.5" textAnchor="middle" className="g-seal-word">★ ЗАВЕРЕНО ★</text>
      </svg>
    </button>
  )
}

/** Уход листа: печать и движение вправо, потом — onDone. */
function useLeave(onDone: () => void): [boolean, () => void] {
  const [leaving, setLeaving] = useState(false)
  const leave = () => {
    if (leaving) return
    setLeaving(true)
    window.setTimeout(onDone, 720)
  }
  return [leaving, leave]
}

/** Поле броска — в рамке, как доска нард (Август, 06.12): дерево, сукно, клинья по краям; кости — на сукне. */
function Board({ children }: { children: ReactNode }) {
  return <div className="g-tray"><div className="g-tray-felt">{children}</div></div>
}

/** Кости, чьё значение уже решено (старые сохранения): крутятся, каждое нажатие печати «Заверено» останавливает следующую. */
function DiceTray({ dice, dropped = -1, onAll, size }: { dice: { die: number; value: number }[]; dropped?: number; onAll: () => void; size?: number }) {
  const [stopped, setStopped] = useState(0)
  const all = stopped >= dice.length
  const stop = () => {
    const n = stopped + 1
    setStopped(n)
    if (n >= dice.length) onAll()
  }
  return (
    <>
      <Board>{dice.map((d, i) => <Die key={i} die={d.die} value={d.value} dim={all && i === dropped} spin={i >= stopped} size={size} />)}</Board>
      {!all && (
        <div className="g-tray-stamp">
          <SealButton onPress={stop} label={dice.length > 1 ? `Заверить кость ${stopped + 1} из ${dice.length}` : 'Заверить бросок'} />
          {dice.length > 1 && <small>{stopped + 1} из {dice.length}</small>}
        </div>
      )}
    </>
  )
}

/**
 * Кости касанием (Август, 06.12): грани бегут по случайным последовательностям (dice.ts), каждое касание печати
 * «Заверено» останавливает следующую кость на той грани, что видна в этот миг. Остановлены все — onDone(грани).
 */
function TapTray({ sides, onDone, size }: { sides: number[]; onDone: (faces: number[]) => void; size?: number }) {
  const [spin] = useState(() => sides.map((n) => newSpinner(n)))
  const [t0] = useState(() => performance.now())
  const [now, setNow] = useState(0)
  const [faces, setFaces] = useState<number[]>([])
  const done = faces.length >= sides.length
  const finish = useRef(onDone)
  useEffect(() => { finish.current = onDone })
  useEffect(() => {
    // Все кости легли — короткая пауза на «падение», потом ответ движку.
    if (done) { const t = window.setTimeout(() => finish.current(faces), 450); return () => window.clearTimeout(t) }
    let raf = 0
    const tick = () => { setNow(performance.now() - t0); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [done, faces, t0])
  // Значение — грань в самый миг касания (по часам, а не по последнему кадру): то, что видно под пальцем.
  const stop = () => { if (!done) setFaces((f) => (f.length >= sides.length ? f : [...f, faceAt(spin[f.length], performance.now() - t0)])) }
  return (
    <>
      <Board>
        {sides.map((n, i) => {
          const landed = i < faces.length
          const shown = landed ? faces[i] : faceAt(spin[i], now)
          return <DieFace key={i} die={n} shown={shown} size={size} cls={landed ? ' g-land' : ' g-spin'} label={landed ? `D${n}: ${shown}` : `D${n}: крутится`} />
        })}
      </Board>
      <div className="g-tray-stamp">
        {!done && <SealButton onPress={stop} label={sides.length > 1 ? `Заверить кость ${faces.length + 1} из ${sides.length}` : 'Заверить бросок'} />}
        {!done && sides.length > 1 && <small>{faces.length + 1} из {sides.length}</small>}
        {done && <span className="g-sealed">Заверено</span>}
      </div>
    </>
  )
}

const moveWhere = (cell?: CellEv) => (cell ? `${cell.seg}, ${cell.n ? `клетка ${cell.n}` : `клетка «${cell.type === 'класс' ? 'Класс' : cell.type}»`}${cell.n && cell.type ? ` · ${cell.type}` : ''}` : '')

/** Бросок хода: кость крутится до печати, потом — куда пришёл; дальше сам через миг (или касанием). Брошен касанием — сразу итог. */
export function MovePanel({ ev, cell, onNext }: { ev: MoveEv; cell?: CellEv; onNext: () => void }) {
  const [shown, setShown] = useState(!!ev.tap)
  const next = useRef(onNext)
  useEffect(() => { next.current = onNext })
  useEffect(() => {
    if (!shown) return
    const t = window.setTimeout(() => next.current(), 1400)
    return () => window.clearTimeout(t)
  }, [shown])
  const where = moveWhere(cell)
  return (
    <div className="g-overlay g-overlay-roll" onClick={() => { if (shown) onNext() }}>
      <div className="mk-roll g-roll g-move-panel">
        <p className="mk-roll-what">Ход · D{ev.die}</p>
        {ev.tap ? <Board><Die die={ev.die} value={ev.value} size={84} /></Board> : <DiceTray dice={[{ die: ev.die, value: ev.value }]} onAll={() => setShown(true)} size={84} />}
        {shown && <p className="g-move-to">{where ? `→ ${where}` : `${ev.value} ${ev.value === 1 ? 'шаг' : ev.value < 5 ? 'шага' : 'шагов'}`}</p>}
      </div>
    </div>
  )
}

// ── Бросок ───────────────────────────────────────────────────────────────

/** Что видно о проверке: заголовок, характеристика, сложность, поправки — из события журнала или из вопроса «бросок». */
interface Look { title: string; stat: string; dc: number; value: number; mod: number; trump: number; adv: number; parts: [string, number | null][] }

function lookOf(x: { what?: string; stat?: string; dc?: number; value?: number; mod?: number; trump?: number; adv?: number; parts?: string[] }): Look {
  const what = x.what
  const base = { dc: x.dc ?? 0, value: x.value ?? 0, mod: x.mod ?? 0, trump: x.trump ?? 0, adv: x.adv ?? 0, parts: (x.parts ?? []).map(parsePart) }
  if (what === 'поиск смысла') return { ...base, title: 'Поиск смысла', stat: '' }
  if (what?.startsWith('вход в Древность')) return { ...base, title: 'Вход в Древность', stat: 'Физ.' }
  if (what?.startsWith('сватовство')) return { ...base, title: 'Сватовство', stat: 'Сплочённость' }
  return { ...base, title: what ? capital(what) : x.stat ?? 'Проверка', stat: x.stat ?? '' }
}

const ROLL_LABEL = (ev: CheckEv) => { const l = lookOf(ev); return { title: l.title, stat: l.stat } }

/** Шапка броска: что проверяют и сколько нужно. */
function RollHead({ look, stat }: { look: Look; stat?: string }) {
  return (
    <>
      <p className="mk-form g-roll-form">Протокол броска · форма К-3</p>
      <p className="mk-roll-what">{look.title !== (stat ?? look.stat) ? look.title : 'Проверка'}</p>
      <h2>🎲 {look.stat ? `${look.stat}, нужно ${look.dc}` : `Нужно ${look.dc}`}</h2>
    </>
  )
}

/** Разбор поправок: кубики и итог — «?», пока кости не заверены. */
function RollTable({ look, dice, kept, total }: { look: Look; dice: number; kept?: number; total?: number }) {
  const numeric = look.parts.filter(([, n]) => n !== null).reduce((a, [, n]) => a + (n ?? 0), 0)
  return (
    <table className="mk-mods">
      <tbody>
        <tr><td>Кубики {dice > 3 ? '3D6 из 4' : '3D6'}</td><td>{kept ?? '?'}</td></tr>
        {look.stat && look.value !== 0 && <tr><td>{look.stat}</td><td>{signed(look.value)}</td></tr>}
        {look.parts.map(([w, n], i) => <tr key={i}><td>{capital(w)}</td><td className={n !== null && n < 0 ? 'neg' : ''}>{n === null ? '' : signed(n)}</td></tr>)}
        {look.parts.length === 0 && look.mod !== 0 && <tr><td>Поправки</td><td className={look.mod < 0 ? 'neg' : ''}>{signed(look.mod)}</td></tr>}
        {look.parts.length > 0 && numeric !== look.mod && <tr><td>Потолок поправок ±3</td><td>{signed(look.mod - numeric)}</td></tr>}
        {look.trump !== 0 && <tr><td>Козырь</td><td>{signed(look.trump)}</td></tr>}
        <tr className="sum"><td>Итог</td><td>{total ?? '?'}</td></tr>
      </tbody>
    </table>
  )
}

const ADV_NOTE = (adv: number) => (adv > 0 ? 'С преимуществом: лишняя кость, худшая отброшена' : 'С помехой: лишняя кость, лучшая отброшена')

/**
 * Бросок проверки внизу экрана, под большой палец (Август, 06.12): сверху разбор поправок, ниже — поле в рамке нард,
 * под ним печать. Брошен касанием (ev.tap) — кости уже лежат, сразу итог; иначе крутятся до печатей.
 */
export function RollPanel({ ev, onNext }: { ev: CheckEv; onNext: () => void }) {
  const look = lookOf(ev)
  const dropped = ev.adv > 0 ? ev.dice.indexOf(Math.min(...ev.dice)) : ev.adv < 0 ? ev.dice.indexOf(Math.max(...ev.dice)) : -1
  const total = ev.kept + ev.value + ev.mod + ev.trump
  const [shown, setShown] = useState(!!ev.tap)
  return (
    <div className="g-overlay g-overlay-roll"><div className="mk-roll g-roll">
      <RollHead look={look} stat={ev.stat} />
      <RollTable look={look} dice={ev.dice.length} kept={shown ? ev.kept : undefined} total={shown ? total : undefined} />
      {ev.adv !== 0 && <p className="g-small">{ADV_NOTE(ev.adv)}</p>}
      {ev.tap ? <Board>{ev.dice.map((d, i) => <Die key={i} die={6} value={d} dim={i === dropped} />)}</Board>
        : <DiceTray dice={ev.dice.map((d) => ({ die: 6, value: d }))} dropped={dropped} onAll={() => setShown(true)} />}
      {shown && (
        <div className="g-roll-out">
          <span className={'mk-stamp-ok big' + (ev.ok ? '' : ' g-fail')}>{ev.ok ? 'Успех' : 'Провал'}</span>
          <button className="mk-main" onClick={onNext}>Дальше</button>
        </div>
      )}
    </div></div>
  )
}

/** Вопрос «бросок» (кости касанием): ход — одна кость; проверка — разбор поправок до броска, кости, печать. */
export function RollAsk({ req, onAnswer }: { req: Request; onAnswer: (id: string) => void }) {
  const r = req.roll
  if (!r) return null
  const answer = (faces: number[]) => onAnswer(faces.join(','))
  if (r.kind === 'ход') {
    return (
      <div className="g-overlay g-overlay-roll">
        <div className="mk-roll g-roll g-move-panel">
          <p className="mk-roll-what">Ход · D{r.dice[0]}</p>
          <TapTray sides={r.dice} size={84} onDone={answer} />
        </div>
      </div>
    )
  }
  const look = lookOf(r)
  return (
    <div className="g-overlay g-overlay-roll"><div className="mk-roll g-roll">
      <RollHead look={look} stat={r.stat} />
      <RollTable look={look} dice={r.dice.length} />
      {!!r.adv && <p className="g-small">{ADV_NOTE(r.adv)}</p>}
      <TapTray sides={r.dice} onDone={answer} />
    </div></div>
  )
}

// ── Что вышло ────────────────────────────────────────────────────────────

/** Строки «что вышло»: кости — значком, проверки — коротко, остальное — словами журнала. */
export function ResultList({ s, events }: { s: GameState; events: LogEvent[] }) {
  const rows: ReactNode[] = []
  events.forEach((ev, i) => {
    if (ev.t === 'карта' || ev.t === 'ход' || ev.t === 'пропуск' || ev.t === 'клетка') return
    if (ev.t === 'бросок') { rows.push(<p key={i} className="g-r-quiet"><DieChip die={ev.die} value={ev.value} /> {ev.why}</p>); return }
    if (ev.t === 'проверка') {
      const total = ev.kept + ev.value + ev.mod + ev.trump
      rows.push(<p key={i} className="g-r-check">🎲 {ROLL_LABEL(ev).title}: {ev.auto ? 'автоуспех' : `${total} против ${ev.dc}`} — <b className={ev.ok ? '' : 'g-red'}>{ev.ok ? 'успех' : 'провал'}</b></p>)
      return
    }
    const d = describe(ev, s)
    if (d.kind === 'quiet') return
    rows.push(<p key={i} className={d.kind === 'loud' ? 'g-r-loud' : ''}><Rich text={capital(d.text)} /></p>)
  })
  if (!rows.length) return null
  return <div className="g-result"><h4>Что вышло</h4>{rows}</div>
}

// ── Варианты ─────────────────────────────────────────────────────────────

/** Графа бланка: галочка отмечает; после печати «Принято» штамп ложится на выбранную графу. Цена рынка — значками (5в-5). */
export function OptionRow({ o, words, picked, stamped, onPick, market, place }: { o: Option; words?: string; picked: boolean; stamped?: boolean; onPick: () => void; market?: boolean; place?: string }) {
  const c = o.check
  // На рынке место — в заголовке группы: «Барахолка: «Холодное оружие»» → «Холодное оружие».
  const label = place && o.label.startsWith(`${place}: `) ? o.label.slice(place.length + 2) : o.label
  const parsed = o.effect && !words ? renderNodes(o.effect) : []
  const one = parsed.length === 1 ? glyphText(parsed[0]) : ''
  const extra = one ? noteBeyondLabel(glyphText(label), one) : ''
  const lines = one && extra !== one ? [] : parsed
  const art = youthArt(o.id)
  const note = noteWithoutCost(o.note, o.cost)
  return (
    <button className={'mk-option g-opt' + (picked ? ' picked' : '')} onClick={onPick} aria-pressed={picked}>
      <span className="mk-box">{picked ? '✕' : ''}</span>
      {art && <img className="g-opt-art g-opt-art-sq" src={artUrl(art)} alt="" />}
      {o.cost && <CostChips cost={o.cost} />}
      <span className="mk-option-text">{words ? <SrcLayout src={words} /> : capital(glyphText(label))}{extra && !lines.length ? <span className="g-muted"> {extra}</span> : null}</span>
      {note && <span className="opt-note g-opt-note">{note.split(' ‖ ').map((x, i) => <span key={i}>{i ? <br /> : null}<Rich text={capital(x)} /></span>)}</span>}
      {c && <span className="mk-chance">🎲 {c.stat} {c.dc}{c.tags.length ? ` · ${c.tags.join(' ')}` : ''} · У тебя {c.value}{c.mod ? `, поправки ${signed(c.mod)}` : ''}{c.adv > 0 ? ', преимущество' : c.adv < 0 ? ', помеха' : ''} · <b>Шанс {Math.round(c.chance * 100)}%</b>{c.parts.length ? <span className="g-muted"> ({c.parts.join('; ')})</span> : null}</span>}
      {lines.length > 0 && (market
        ? <details className="g-what" onClick={(ev) => ev.stopPropagation()}><summary>Что будет</summary><SrcLayout src={glyphText(compactLines(lines))} /></details>
        : <span className="g-what-open"><SrcLayout src={glyphText(compactLines(lines))} /></span>)}
      {stamped && <span className="mk-stamp-ok">Принято</span>}
    </button>
  )
}

/** Варианты вопроса: открытые — графами, закрытые важные — неактивно с причиной, прочие — в свёрнутом списке. */
function Options({ req, onAnswer, words, market, quick }: { req: Request; onAnswer: (id: string) => void; words?: (string | undefined)[]; market?: boolean; quick?: boolean }) {
  const { sel, done, choose, confirm, now } = useChoice(onAnswer, quick ? 420 : 200)
  const open = req.options.filter((o) => !o.off)
  const shownOff = req.options.filter((o) => o.off && SHOWN_OFF.test(o.off))
  const hidden = req.options.filter((o) => o.off && !SHOWN_OFF.test(o.off))
  return (
    <div className="mk-options">
      {open.map((o) => <OptionRow key={o.id} o={o} words={words?.[req.options.indexOf(o)]} picked={sel === o.id} stamped={done && sel === o.id} onPick={() => (quick ? now(o.id) : choose(o.id))} market={market} />)}
      {shownOff.map((o) => <div key={o.id} className="mk-option g-opt off"><span className="mk-box" /><span className="mk-option-text">{capital(glyphText(o.label))}</span><span className="g-muted g-opt-note">— {o.off}</span></div>)}
      {hidden.length > 0 && (
        <details className="g-closed"><summary>Недоступно сейчас ({hidden.length})</summary>{hidden.map((o) => <p key={o.id}>{capital(glyphText(o.label))} <span className="g-muted">— {o.off}</span></p>)}</details>
      )}
      {sel && !done && !quick && <StampButton lines={['Принято']} onPress={confirm} label="Поставить печать: принять отмеченный вариант" />}
    </div>
  )
}

// ── Карта ────────────────────────────────────────────────────────────────

/** Карта события листом поверх дела: краска колоды, иллюстрация (место под неё), правило, варианты или «что вышло». */
export function CardSheet({ s, card: shown, req, onAnswer, onClose, hideFrom }: { s: GameState; card: { at: number; end: number; ev: CardEv }; req: Request | null; onAnswer: (id: string) => void; onClose: () => void; hideFrom?: number }) {
  const [leaving, leave] = useLeave(onClose)
  const card = cardById(shown.ev.id)
  if (!card) return null
  const base = deckBase(shown.ev.deck)
  const color = DECK_COLORS[base] ?? '#A8322B'
  const segWord = shown.ev.deck.split('.')[1]
  const band = `${DECK_NAMES[base] ?? capital(base)}${segWord && SEG_CODE[segWord] ? ` · ${SEG_CODE[segWord]}` : card.cls ? ` · ${card.cls}` : ''}`
  // Клетка — только у своей карты из журнала; у общих карт («Мир», «Смута») и вопросов без записи в журнале её нет.
  const move = base === 'мир' || base === 'смута' || shown.at >= s.log.length ? undefined : lastMove(s.log, shown.ev.p, shown.at)
  const mine = req && req.card === card.id ? req : null
  const choice = mine && mine.type === 'карта' ? mine : null
  const ow = choice ? optionWords(card.src, choice.options.map((o) => o.label)) : undefined
  const head = choice && ow && ow.words.some(Boolean) && ow.head !== undefined ? ow.head : card.src
  // Мировые сводки (без игрока) — только на картах «Мира» и «Смуты»: у прочих в такт может попасть мировой ход.
  const worldy = base === 'мир' || base === 'смута'
  // Пока кости броска внутри карты не заверены, «что вышло» видно только до броска — иначе итог читается под окном броска.
  const results = s.log.slice(shown.at + 1, Math.min(shown.end, hideFrom ?? Number.POSITIVE_INFINITY)).filter((ev) => ('p' in ev ? ev.p === shown.ev.p : worldy))
  const channel = traceChannel(card.trace, s.players[shown.ev.p]?.cls, content.tables.social.channels)
  const technique = DECK_TECHNIQUE[base] ?? 'документ'
  return (
    <>
    <div className={'g-shade' + (leaving ? ' out' : '')} />
    <article className={'mk-card g-card' + (leaving ? ' out' : '')} style={{ ['--deck' as string]: color }}>
      {leaving && <span className="g-archived">В архив</span>}
      <div className="mk-card-band"><span>{band}</span><span>{KIND[card.kind] ?? ''}</span></div>
      {move?.n !== undefined && <p className="g-card-cell">{move.seg}, клетка {move.n} · {move.type}</p>}
      <h2>{card.title}{card.miracle ? ' ✨' : ''}</h2>
      <div className={`mk-art g-art g-art-${technique.split(' ')[0]}`}><span>Иллюстрация · {technique}</span></div>
      {card.text && <p className="mk-card-text">{card.text}</p>}
      {head && <div className="mk-card-rule"><SrcLayout src={head} channel={channel} /></div>}
      {choice && <Options req={choice} onAnswer={onAnswer} words={ow?.words} />}
      {mine && !choice && (
        <div className="g-card-ask">
          <p className="g-ask-q"><Rich text={capital(mine.text)} /></p>
          <Options req={mine} onAnswer={onAnswer} />
        </div>
      )}
      {!mine && <ResultList s={s} events={results} />}
      <p className="mk-tags">{card.tags.join(' ')}</p>
      {card.trace && <p className="mk-tags"><Rich text={card.trace} channel={channel} /></p>}
      {!mine && !leaving && hideFrom === undefined && <StampButton lines={['В архив']} tone="blue" archive onPress={leave} label="В архив: убрать карту" />}
    </article>
    </>
  )
}

// ── Бланк вопроса ────────────────────────────────────────────────────────

const TYPE_LABEL: Record<string, string> = {
  'действие': 'Рынок', 'эмиграция': 'Эмиграция', 'фронт': 'Фронт', 'смысл': 'Смысл жизни', 'класс': 'Класс', 'предмет': 'Предмет', 'козырь': 'Козырь',
  'кризис': 'Кризис', 'сборка': 'Сказка', 'характеристика': 'Проверка', 'проверка': 'Проверка', 'отмена': 'Отмена', 'сброс': 'Сброс', 'карта': 'Решение', 'ход': 'Ход',
}

const quoted = (t: string) => (t.startsWith('«') ? t : `«${t}»`)

/** Бланк вопроса движка (рынок, эмиграция, война, класс, предмет, кризис, смысл…). */
export function AskForm({ s, req, onAnswer, children }: { s: GameState; req: Request; onAnswer: (id: string) => void; children?: ReactNode }) {
  const who = splitName(s.players[req.player]?.name ?? s.config.seats[req.player]?.name ?? '')
  const country = req.type === 'эмиграция'
  // Выбор внутри действия рынка («Семья: +2 возм. или +2 псих.») — с именем места и действия.
  const action = req.card && req.type === 'карта' ? actionById(req.card) : undefined
  // Встреча в Городе — с картинкой здания и названием встречи; варианты — предложениями, шаг характера мелко (5в-6).
  const meet = meetingOf(req)
  const art = meet && buildingArt(meet.b.id)
  const acq = content.tables.city
  const kind = meet ? 'Знакомство в Городе' : action ? `Рынок · ${placeTitle(action.place ?? '')}` : TYPE_LABEL[req.type] ?? 'Вопрос'
  return (
    <div className="g-overlay g-overlay-form">
      <article className="g-form g-ask" key={req.n}>
        <p className="mk-form">{kind} · «{who.call}»</p>
        {art && <img className="g-meet-art" src={artUrl(art)} alt="" />}
        {meet && <p className="g-ask-what">{meet.b.name} · {quoted(meet.m.title)} <small className="g-muted">{meet.b.ring}</small></p>}
        {action && <p className="g-ask-what">{capital(glyphText(action.label))}</p>}
        {/* Почему спрашивают (право бегства: смена власти, война, карта) — до вопроса (Август, 07.12). */}
        {req.why && <p className="g-ask-why" role="note">{capital(glyphText(req.why))}</p>}
        <p className="g-ask-q"><Rich text={capital(meet ? `${meet.m.text} Как поступаешь?` : req.text)} /></p>
        {meet?.m.acquaintance && <p className="g-meet-acq">📇 После ответа — бросок на знакомого: d6 {acq.acqFrom - (meet.b.ring === 'центр' ? acq.acqCenterBonus : 0)}–6.</p>}
        {children}
        {/* Главный вопрос рынка — экран Города (City.tsx); здесь — прочие вопросы, в том числе «Контора: какое дело открыть?». */}
        <div className={country ? 'g-countries' : ''}>
          {country && <CountryChips s={s} req={req} />}
          <Options req={req} onAnswer={onAnswer} quick={req.type === 'сборка'} />
        </div>
      </article>
    </div>
  )
}

/** Эмиграция: цветные плашки стран, о которых спрашивают (цвета — геральдика «Стиля»). */
function CountryChips({ s, req }: { s: GameState; req: Request }) {
  const names = s.world.countries.filter((c) => req.options.some((o) => o.label.startsWith(c.name)))
  if (!names.length) return null
  return <p className="g-country-chips">{names.map((c) => <span key={c.id} style={{ background: countryColor(c.name) }}>{c.name}</span>)}</p>
}

// ── Окна «что вышло» вне карт ────────────────────────────────────────────

/** Окно: итог рынка (с иллюстрацией места), новый знакомый (его карта), уход с фронта. */
export function NoticeSlip({ s, notice, onClose, hideFrom }: { s: GameState; notice: Notice; onClose: () => void; hideFrom?: number }) {
  const [leaving, leave] = useLeave(onClose)
  const action = notice.actionId ? actionById(notice.actionId) : undefined
  const art = notice.item ? (() => { const l = itemLook(content.items, notice.item!); return 'img' in l ? l.img : undefined })() : notice.actionId ? youthArt(notice.actionId) ?? placeArt(action?.place) : undefined
  const item = notice.item ? content.items.find((x) => x.name === notice.item) : undefined
  return (
    <>
    <div className={'g-shade' + (leaving ? ' out' : '')} />
    <article className={'mk-card g-card g-notice' + (leaving ? ' out' : '')} style={{ ['--deck' as string]: notice.kind === 'фронт' ? DECK_COLORS['фронт'] : notice.kind === 'знакомый' ? '#A0643A' : '#B8862F' }}>
      {leaving && <span className="g-archived">В архив</span>}
      <div className="mk-card-band"><span>{notice.kind === 'рынок' ? (action?.place ? placeTitle(action.place) : 'Рынок') : notice.kind === 'знакомый' ? 'Знакомые' : 'Фронт'}</span><span>Что вышло</span></div>
      <h2>{capital(glyphText(notice.title))}</h2>
      {art && <img className="g-notice-art" src={artUrl(art)} alt="" />}
      {item && <div className="g-result">{Object.entries(item.src).map(([k, v]) => <p key={k}><b>{k}:</b> <Rich text={v} /></p>)}</div>}
      {!item && <ResultList s={s} events={notice.ids.filter((i) => i < (hideFrom ?? Number.POSITIVE_INFINITY)).map((i) => s.log[i])} />}
      {!leaving && hideFrom === undefined && <StampButton lines={['В архив']} tone="blue" archive onPress={leave} label="В архив: убрать окно" />}
    </article>
    </>
  )
}

// ── Меню отладки и конец партии ──────────────────────────────────────────

export function DebugMenu({ s, onClose, items }: { s: GameState; onClose: () => void; items: [string, () => void, boolean?][] }) {
  return (
    <div className="g-overlay" onClick={onClose}>
      <div className="g-menu" onClick={(ev) => ev.stopPropagation()}>
        <p className="mk-form">Меню · для отладки</p>
        {items.filter(([, , hide]) => !hide).map(([label, fn]) => <button key={label} onClick={() => { onClose(); fn() }}>{label}</button>)}
        <p className="g-small">Зерно партии {s.config.seed} · {s.config.start === 'tale' ? 'Сказка' : 'Быль'} · круг {s.round + 1}</p>
      </div>
    </div>
  )
}

export function GameOver({ s, onNew, onLook }: { s: GameState; onNew: () => void; onLook: () => void }) {
  const ranking = [...s.players].sort((a, b) => b.happiness - a.happiness || (b.death?.round ?? 999) - (a.death?.round ?? 999))
  return (
    <div className="g-overlay"><article className="g-form g-ask">
      <p className="mk-form">Летопись мира · итог эпохи</p>
      <h2 className="g-form-title">Партия окончена</h2>
      <ol className="g-ranking">{ranking.map((p) => <li key={p.seat}><b>«{splitName(p.name).call}»</b> — счастье {p.happiness}{p.alive ? '' : ` · умер: ${p.death?.cause}`}</li>)}</ol>
      <p className="g-small">Страница учебника «Итог мира» — на следующем этапе (5б, пункт 5).</p>
      <div className="g-sign"><button className="mk-main" onClick={onNew}>Новая партия</button><button className="g-chip" onClick={onLook}>Посмотреть дело</button></div>
    </article></div>
  )
}
