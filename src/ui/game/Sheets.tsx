/**
 * Листы поверх стола (этап 5б-3, 5в-2): карта события, бросок с разбором поправок, бланк вопроса, окно «что вышло», меню отладки.
 * Карта въезжает слева листом в краске колоды и уходит вправо печатью «В архив»; варианты — графы бланка словами карты:
 * галочка только отмечает, ответ — печатью «Принято» (её ставит сам игрок). Кости касанием (Август, 06.12): грани бегут
 * по случайным последовательностям, значение — та грань, что видна в миг печати «Заверено»; поле броска — внизу, в рамке нард.
 */
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { renderNodes } from '../../data/render.ts'
import { chance } from '../../engine/checks.ts'
import type { GameState, LogEvent, Option, Request } from '../../engine/types.ts'
import { SrcLayout } from '../Card.tsx'
import { describe } from '../log.ts'
import { Rich } from '../Rich.tsx'
import { capital, compactLines, glyphText, noteBeyondLabel, optionWords, traceChannel } from '../text.ts'
import { artUrl, countryColor, DECK_COLORS, DECK_NAMES, DECK_TECHNIQUE, deckBase, itemLook, placeArt, placeTitle, stubFor, youthArt } from './art.ts'
import { useChoice } from './choice.ts'
import { sealRing, TrayContext, type Tray } from './tray.ts'
import { buildingArt, meetingOf, noteWithoutCost } from './city.ts'
import { lastMove, parsePart, type CardEv, type CellEv, type CheckEv, type MoveEv, type Notice } from './beats.ts'
import { faceAt, newSpinner } from './dice.ts'
import { instNote } from './inst.ts'
import { lampNow } from './idle.ts'
import { marketOpen, sfx, sfxAllowed, sfxFile, sfxFiles, type Sfx } from './sfx.ts'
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
    <button className={`g-stamp-btn ${tone}${round ? ' round' : ''}${archive ? ' archive' : ''}`} onClick={(ev) => { ev.stopPropagation(); sfx('stamp'); onPress() }} aria-label={label}>
      {lines.map((l, i) => <span key={i}>{l}</span>)}
    </button>
  )
}

/**
 * Круглая синяя печать «Заверено» (Август, 06.12: «сделай печать красивее»): по кольцу — «Бюро переписи · бросок
 * заверен», в середине — лента со словом. pressed — её оттиск на листе: та же печать на том же месте, уже не кнопка
 * (Август, 09.12: нажимал круглую, а ложилась прямоугольная).
 */
function SealButton({ onPress, label, pressed }: { onPress?: () => void; label: string; pressed?: boolean }) {
  const [top, bottom] = sealRing(useContext(TrayContext))
  const svg = (
      <svg className="g-seal-svg" viewBox="0 0 120 120" aria-hidden>
        {/* Надписи по кольцу — дугами сверху и снизу, обе читаются прямо; лента их не закрывает. */}
        <defs>
          <path id="g-seal-top" d="M22.6,38.6 A43,43 0 0,1 97.4,38.6" />
          <path id="g-seal-bottom" d="M19.4,79.8 A46,46 0 0,0 100.6,79.8" />
        </defs>
        <circle cx="60" cy="60" r="56" className="g-seal-o" />
        <circle cx="60" cy="60" r="50.5" className="g-seal-i" />
        <circle cx="60" cy="60" r="34.5" className="g-seal-i" />
        <text className="g-seal-ring"><textPath href="#g-seal-top" startOffset="50%" textAnchor="middle">{top}</textPath></text>
        <text className="g-seal-ring"><textPath href="#g-seal-bottom" startOffset="50%" textAnchor="middle">{bottom}</textPath></text>
        <rect x="5" y="47.5" width="110" height="25" rx="2" className="g-seal-band" />
        <text x="60" y="65.5" textAnchor="middle" className="g-seal-word">★ ЗАВЕРЕНО ★</text>
      </svg>
  )
  return pressed
    ? <span className="g-seal-btn pressed" role="img" aria-label={label}>{svg}</span>
    // Печать «Заверено» в лотке — это и есть бросок: звучит упавшая кость, а не удар печати (Август, 17.12).
    : <button className="g-seal-btn" onClick={(ev) => { ev.stopPropagation(); sfx('die'); onPress?.() }} aria-label={label}>{svg}</button>
}

const SEALED = <SealButton pressed label="Бросок заверен" />

/**
 * Ряд печати (Август, 09.12: «папки скачут вверх-вниз»): печать, после касания — её оттиск на том же месте; итог броска
 * встаёт рядом с ним, а не вместо, — высота папки не меняется (папка прибита к низу, и любая разница в высоте двигала
 * её верх). side — итог слева, печать справа (лист хода, он узкий; Август, 13.12: «печать справа, кость слева»); иначе
 * печать посередине, слева штамп, справа кнопка.
 */
function SealRow({ seal, note, left, right, side }: { seal: ReactNode; note?: string; left?: ReactNode; right?: ReactNode; side?: boolean }) {
  return (
    <div className={'g-seal-row' + (side ? ' side' : '')}>
      {side ? <div className="g-seal-l">{right}</div> : <div className="g-seal-l">{left}</div>}
      <div className="g-seal-col">{seal}<small>{note ?? '\u00a0'}</small></div>
      {!side && <div className="g-seal-r">{right}</div>}
    </div>
  )
}

const tapHint = (n: number) => <p className="g-seal-hint">{n > 1 ? 'Коснись печати — кости встанут по одной.' : 'Коснись печати — кость встанет.'}</p>

/**
 * Лист на столе: лёг — перевернулась страница; уходит — печать и движение вправо, страница вслед за печатью, потом —
 * onDone. Убрали без печати (сменился ход, пришла следующая карта) — страница тоже (Август, 17.12).
 */
function useLeave(onDone: () => void): [boolean, () => void] {
  const [leaving, setLeaving] = useState(false)
  const gone = useRef(false)
  useEffect(() => {
    sfx('page')
    return () => { if (!gone.current) sfx('page-out') }
  }, [])
  const leave = () => {
    if (leaving) return
    gone.current = true
    setLeaving(true)
    sfx('page-out', 0.3) // лист трогается после печати «В архив» (g-card-out: задержка .32 с)
    window.setTimeout(onDone, 720)
  }
  return [leaving, leave]
}

/** Поле броска — в рамке, как доска нард (Август, 06.12): дерево, сукно, клинья по краям; кости — на сукне. */
const TRAY_CLASS: Record<Tray, string> = { 'нарды': '', 'портсигар': ' t-case', 'банка': ' t-tin', 'гильза': ' t-shell' }

/** Поле для костей: дома — нарды; на фронте — портсигар, консервная банка или тарелка из гильзы (tray.ts). */
function Board({ children }: { children: ReactNode }) {
  const tray = useContext(TrayContext)
  return <div className={'g-tray' + TRAY_CLASS[tray]}><div className="g-tray-felt">{tray !== 'нарды' && <TrayArt tray={tray} />}{children}</div></div>
}

/** Рисунок под костями на фронте (тянется на всё поле: прямые линии и овалы растяжку переносят). */
function TrayArt({ tray }: { tray: Tray }) {
  if (tray === 'портсигар') {
    // Раскрытый трофейный портсигар: гильош на крышке, шарнир посередине, папиросы под резинкой справа.
    return (
      <svg className="g-tray-art" viewBox="0 0 400 140" preserveAspectRatio="none" aria-hidden>
        <g opacity=".5" stroke="#6f6a5c" strokeWidth=".6" fill="none">
          {Array.from({ length: 9 }, (_, i) => <ellipse key={i} cx="96" cy="70" rx={18 + i * 9} ry={10 + i * 6} />)}
          {Array.from({ length: 12 }, (_, i) => <path key={'r' + i} d={`M8 ${10 + i * 11} Q 96 ${4 + i * 11} 190 ${10 + i * 11}`} opacity=".45" />)}
        </g>
        <rect x="196" y="0" width="8" height="140" fill="#8d877a" />
        <rect x="197.5" y="0" width="2" height="140" fill="#e9e4d8" opacity=".7" />
        {Array.from({ length: 7 }, (_, i) => (
          <g key={'c' + i}>
            <rect x={214 + i * 26} y="10" width="20" height="120" rx="3" fill="#f4f0e6" stroke="#cfc8b6" strokeWidth=".8" />
            <rect x={214 + i * 26} y="10" width="20" height="30" rx="3" fill="#c98f4f" />
            <line x1={214 + i * 26} y1="40" x2={234 + i * 26} y2="40" stroke="#a8743c" strokeWidth=".8" />
          </g>
        ))}
        <rect x="206" y="64" width="192" height="9" fill="#5b4a3a" opacity=".85" />
      </svg>
    )
  }
  if (tray === 'банка') {
    // Пустая банка из пайка: рёбра дна, крышка свёрнута на ключ у правого края, пятна масла.
    return (
      <svg className="g-tray-art" viewBox="0 0 400 140" preserveAspectRatio="none" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => <rect key={i} x={14 + i * 6} y={10 + i * 6} width={340 - i * 12} height={120 - i * 12} rx={22 - i * 2} fill="none" stroke="#7d8287" strokeWidth="1.2" opacity={0.55 - i * 0.06} />)}
        <ellipse cx="120" cy="92" rx="34" ry="12" fill="#b8892f" opacity=".18" />
        <ellipse cx="250" cy="44" rx="22" ry="8" fill="#b8892f" opacity=".14" />
        <rect x="352" y="6" width="38" height="128" rx="16" fill="url(#g-tin-roll)" stroke="#6d7277" strokeWidth="1.2" />
        <path d="M352 6 L352 134" stroke="#5c6166" strokeWidth="1" strokeDasharray="3 4" />
        <path d="M371 4 l10 -2 l6 6 l-6 6 l-10 -2 z" fill="#9aa0a5" stroke="#5c6166" strokeWidth="1" />
        <defs>
          <linearGradient id="g-tin-roll" x1="0" x2="1">
            <stop offset="0" stopColor="#8e9499" /><stop offset=".35" stopColor="#e2e6ea" /><stop offset=".6" stopColor="#a7adb2" /><stop offset="1" stopColor="#6f757a" />
          </linearGradient>
        </defs>
      </svg>
    )
  }
  // Тарелка из донца гильзы, отбитая молотком: латунь, кольцевые канавки, вмятины, клеймо.
  return (
    <svg className="g-tray-art" viewBox="0 0 400 140" preserveAspectRatio="none" aria-hidden>
      <defs>
        <radialGradient id="g-brass" cx="45%" cy="40%" r="70%">
          <stop offset="0" stopColor="#f2d58a" /><stop offset=".55" stopColor="#c9a24c" /><stop offset=".85" stopColor="#9c7a30" /><stop offset="1" stopColor="#6e5420" />
        </radialGradient>
      </defs>
      <ellipse cx="200" cy="70" rx="194" ry="66" fill="url(#g-brass)" stroke="#5e461a" strokeWidth="2" />
      {[150, 120, 92].map((rx, i) => <ellipse key={i} cx="200" cy="70" rx={rx} ry={rx * 0.34} fill="none" stroke="#7d5f25" strokeWidth="1.1" opacity={0.55 - i * 0.1} />)}
      <circle cx="200" cy="70" r="13" fill="#b08a3c" stroke="#5e461a" strokeWidth="1.4" />
      <circle cx="200" cy="70" r="5" fill="#7d5f25" />
      {[[70, 52], [318, 96], [262, 30], [110, 104]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="9" ry="4" fill="#6e5420" opacity=".25" />)}
      <text x="200" y="128" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#5e461a" opacity=".75" letterSpacing="2">122 · ПАРТИЯ 7</text>
    </svg>
  )
}

/** Кости, чьё значение уже решено (старые сохранения): крутятся, каждое нажатие печати «Заверено» останавливает следующую. */
function DiceTray({ dice, dropped = -1, onAll, size, side, left, right }: { dice: { die: number; value: number }[]; dropped?: number; onAll: () => void; size?: number; side?: boolean; left?: ReactNode; right?: ReactNode }) {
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
      <SealRow
        side={side}
        seal={all ? SEALED : <SealButton onPress={stop} label={dice.length > 1 ? `Заверить кость ${stopped + 1} из ${dice.length}` : 'Заверить бросок'} />}
        note={!all && dice.length > 1 ? `${stopped + 1} из ${dice.length}` : undefined}
        left={all ? left : undefined}
        right={all ? right : side ? tapHint(dice.length) : undefined}
      />
    </>
  )
}

/**
 * Кости касанием (Август, 06.12): грани бегут по случайным последовательностям (dice.ts), каждое касание печати
 * «Заверено» останавливает следующую кость на той грани, что видна в этот миг. Остановлены все — onDone(грани).
 */
function TapTray({ sides, onDone, size, side }: { sides: number[]; onDone: (faces: number[]) => void; size?: number; side?: boolean }) {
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
      <SealRow
        side={side}
        seal={done ? SEALED : <SealButton onPress={stop} label={sides.length > 1 ? `Заверить кость ${faces.length + 1} из ${sides.length}` : 'Заверить бросок'} />}
        note={!done && sides.length > 1 ? `${faces.length + 1} из ${sides.length}` : undefined}
        right={side ? tapHint(sides.length) : undefined}
      />
    </>
  )
}

/**
 * Лист броска (папка): прибит к низу экрана, не шире экрана; если не влезает по высоте — листается внутри папки, а не
 * весь слой (Август, 08.12: папка уезжала вниз и обрезалась справа — у слоя появлялись полосы прокрутки).
 */
function RollSheet({ move, still, onClick, children }: { move?: boolean; still?: boolean; onClick?: () => void; children: ReactNode }) {
  // На фронте — полевой планшет вместо картонной папки.
  const front = useContext(TrayContext) !== 'нарды'
  return (
    <div className="g-overlay g-overlay-roll" onClick={onClick}>
      {/* still — итог броска касанием: та же папка, что была под печатью, — не въезжает снизу заново. */}
      <div className={'mk-roll g-roll' + (move ? ' g-move-panel' : '') + (front ? ' g-front-sheet' : '') + (still ? ' g-still' : '')}>
        <div className="g-roll-body">{children}</div>
      </div>
    </div>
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
  const to = <p className="g-move-to">{where ? `→ ${where}` : `${ev.value} ${ev.value === 1 ? 'шаг' : ev.value < 5 ? 'шага' : 'шагов'}`}</p>
  return (
    <RollSheet move still={!!ev.tap} onClick={() => { if (shown) onNext() }}>
      <p className="mk-roll-what">Ход · D{ev.die}</p>
      {ev.tap
        ? <><Board><Die die={ev.die} value={ev.value} size={84} /></Board><SealRow side seal={SEALED} right={to} /></>
        : <DiceTray dice={[{ die: ev.die, value: ev.value }]} onAll={() => setShown(true)} size={84} side right={to} />}
    </RollSheet>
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
  const verdict = <span className={'mk-stamp-ok big' + (ev.ok ? '' : ' g-fail')}>{ev.ok ? 'Успех' : 'Провал'}</span>
  const next = <button className="mk-main" onClick={onNext}>Дальше</button>
  return (
    <RollSheet still={!!ev.tap}>
      <RollHead look={look} stat={ev.stat} />
      <RollTable look={look} dice={ev.dice.length} kept={shown ? ev.kept : undefined} total={shown ? total : undefined} />
      {ev.adv !== 0 && <p className="g-small">{ADV_NOTE(ev.adv)}</p>}
      {ev.tap
        ? <><Board>{ev.dice.map((d, i) => <Die key={i} die={6} value={d} dim={i === dropped} />)}</Board><SealRow seal={SEALED} left={verdict} right={next} /></>
        : <DiceTray dice={ev.dice.map((d) => ({ die: 6, value: d }))} dropped={dropped} onAll={() => setShown(true)} left={verdict} right={next} />}
    </RollSheet>
  )
}

/** Вопрос «бросок» (кости касанием): ход — одна кость; проверка — разбор поправок до броска, кости, печать. */
export function RollAsk({ req, onAnswer }: { req: Request; onAnswer: (id: string) => void }) {
  const r = req.roll
  if (!r) return null
  const answer = (faces: number[]) => onAnswer(faces.join(','))
  if (r.kind === 'ход') {
    return (
      <RollSheet move>
        <p className="mk-roll-what">Ход · D{r.dice[0]}</p>
        <TapTray sides={r.dice} size={84} onDone={answer} side />
      </RollSheet>
    )
  }
  // Кость таблицы исходов (Рынок молодости): что решается — над полем, бросает сам игрок.
  if (r.kind === 'кость') {
    const [where, what] = (r.what ?? '').split(': ')
    return (
      <RollSheet move>
        <p className="mk-roll-what">{what ? where : 'Бросок'} · D{r.dice[0]}</p>
        <h2 className="g-roll-die-what">{capital(what ?? where ?? '')}</h2>
        <TapTray sides={r.dice} size={84} onDone={answer} side />
      </RollSheet>
    )
  }
  const look = lookOf(r)
  return (
    <RollSheet>
      <RollHead look={look} stat={r.stat} />
      <RollTable look={look} dice={r.dice.length} />
      {!!r.adv && <p className="g-small">{ADV_NOTE(r.adv)}</p>}
      <TapTray sides={r.dice} onDone={answer} />
    </RollSheet>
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
export function CardSheet({ s, card: shown, req, onAnswer, onClose, hideFrom, trumps }: { s: GameState; card: { at: number; end: number; ev: CardEv }; req: Request | null; onAnswer: (id: string) => void; onClose: () => void; hideFrom?: number; trumps?: { before: string[]; after: string[] } }) {
  const [leaving, leave] = useLeave(onClose)
  const card = cardById(shown.ev.id)
  if (!card) return null
  const base = deckBase(shown.ev.deck)
  const color = DECK_COLORS[base] ?? '#A8322B'
  const segWord = shown.ev.deck.split('.')[1]
  const band = shown.ev.deck === 'класс.юность' ? `Класс семьи · ${card.cls}` : `${DECK_NAMES[base] ?? capital(base)}${segWord && SEG_CODE[segWord] ? ` · ${SEG_CODE[segWord]}` : card.cls ? ` · ${card.cls}` : ''}`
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
  const stub = stubFor(shown.ev.deck, card.id)
  const before = !trumps ? [] : choice && !choice.options.some((o) => !o.off && o.check) ? [] : trumps.before
  return (
    <>
    <div className={'g-shade' + (leaving ? ' out' : '')} />
    <article className={'mk-card g-card' + (leaving ? ' out' : '')} style={{ ['--deck' as string]: color }}>
      {leaving && <span className="g-archived">В архив</span>}
      <div className="mk-card-band"><span>{band}</span><span>{KIND[card.kind] ?? ''}</span></div>
      {move?.n !== undefined && <p className="g-card-cell">{move.seg}, клетка {move.n} · {move.type}</p>}
      <h2>{card.title}{card.miracle ? ' ✨' : ''}</h2>
      {stub
        ? <div className="mk-art g-art g-art-img"><img src={artUrl(stub)} alt="" /></div>
        : <div className={`mk-art g-art g-art-${technique.split(' ')[0]}`}><span>Иллюстрация · {technique}</span></div>}
      {card.text && <p className="mk-card-text">{card.text}</p>}
      {head && <div className="mk-card-rule"><SrcLayout src={head} channel={channel} /></div>}
      {/* Какие козыри подходят к этой карте — видно сразу, гадать не надо (Август, 08.12). Козырь к проверке — только если
          проверка есть в открытом варианте: вариант, закрытый характером, козырь не открывает (13.12, «Шуба и часы»). */}
      {trumps && (before.length > 0 || trumps.after.length > 0) && (
        <div className="g-card-trumps" role="note">
          <b>Козыри к этой карте</b>
          {before.length > 0 && <p><small>до броска, к проверке:</small> {before.join(', ')}</p>}
          {trumps.after.length > 0 && <p><small>после броска — смягчить потерю:</small> {trumps.after.join(' ')}</p>}
        </div>
      )}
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
  // Повестка на фронт (режим «Война», призыв) — своим бланком: крупно «Повестка», красная полоса, печать комиссариата.
  const draft = req.type === 'фронт' && /^Повестка/.test(req.text)
  return (
    <div className="g-overlay g-overlay-form">
      <article className={'g-form g-ask' + (draft ? ' g-draft-form' : '')} key={req.n}>
        <p className="mk-form">{draft ? 'Призывная комиссия' : kind} · «{who.call}»</p>
        {draft && <p className="g-draft-title">Повестка<span className="g-draft-stamp" aria-hidden>Призывная<br />комиссия</span></p>}
        {art && <img className="g-meet-art" src={artUrl(art)} alt="" />}
        {meet && <p className="g-ask-what">{meet.b.name} · {quoted(meet.m.title)} <small className="g-muted">{meet.b.ring}</small></p>}
        {action && <p className="g-ask-what">{capital(glyphText(action.label))}</p>}
        {/* Почему спрашивают (право бегства: смена власти, война, карта) — до вопроса (Август, 07.12). */}
        {req.why && <p className="g-ask-why" role="note">{capital(glyphText(req.why))}</p>}
        <p className="g-ask-q"><Rich text={capital(meet ? `${meet.m.text} Как поступаешь?` : draft ? req.text.replace(/^Повестка:\s*/, '') : req.text)} /></p>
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
type SlipProps = { s: GameState; notice: Notice; onClose: () => void; hideFrom?: number }
/** Своя сцена у каждого института (первые из заглушек их колод — art.ts), чтобы карточки не путались. */
const INST_STUB: Record<NonNullable<Notice['inst']>['place'], string> = { 'тюрьма': 'ZD3', 'психбольница': 'ZD2', 'кабала': 'ZD4' }

/** Окно поверх стола: «что вышло», знакомство, конец войны — или карточка тюрьмы, психбольницы, кабалы. */
export function NoticeSlip(props: SlipProps) {
  return props.notice.inst ? <InstSlip {...props} /> : props.notice.kind === 'предчувствие' ? <ForesightSlip {...props} /> : <PlainSlip {...props} />
}

/**
 * «Предчувствие» (Август, 18.12): за круг до мирового хода герой с Мудростью 7+ видит верхнюю карту «Мира», с 10+ — и
 * стабильность своей страны. Лист ложится в начале его хода: видит только он; карта — лицом вверх.
 */
function ForesightSlip({ s, notice, onClose }: SlipProps) {
  const [leaving, leave] = useLeave(onClose)
  const ev = s.log[notice.ids[0]] as Extract<LogEvent, { t: 'предчувствие' }>
  const card = ev.card ? cardById(ev.card) : undefined
  const name = splitName(s.players[notice.who]?.name ?? '')
  const stub = ev.card ? stubFor('мир', ev.card) : undefined
  const pct = ev.stab !== undefined ? Math.round(chance(content.tables.crisis.base + ev.stab) * 100) : undefined
  return (
    <>
    <div className={'g-shade' + (leaving ? ' out' : '')} />
    <article className={'mk-card g-card g-notice g-foresight' + (leaving ? ' out' : '')} style={{ ['--deck' as string]: DECK_COLORS['мир'] }}>
      {leaving && <span className="g-archived">В архив</span>}
      <div className="mk-card-band"><span>Предчувствие</span><span>Видишь только ты</span></div>
      <p className="g-card-cell">{name.no ? `№ ${name.no} · ` : ''}«{name.call}» · Мудрость</p>
      <p className="g-foresight-lead">Через круг — мировой ход. Сверху колоды «Мир» лежит:</p>
      <h2>{card?.title ?? ev.title}</h2>
      {stub && <div className="mk-art g-art g-art-img"><img src={artUrl(stub)} alt="" /></div>}
      {card?.text && <p className="mk-card-text">{card.text}</p>}
      {card?.src && <div className="mk-card-rule"><SrcLayout src={card.src} /></div>}
      {!card && <p className="mk-card-text">Колода «Мир» пуста: год пройдёт тихо.</p>}
      {ev.stab !== undefined && <p className="g-foresight-stab"><b>{ev.country}: стабильность {ev.stab} из 10.</b> Если ничего не изменится, кризис в этот мировой ход — {pct} %.</p>}
      <p className="g-foresight-hint">У тебя один ход: спрятать деньги, уехать или решить, за кого ты.</p>
      {!leaving && <StampButton lines={['В архив']} tone="blue" archive onPress={leave} label="В архив: убрать предчувствие" />}
    </article>
    </>
  )
}

/**
 * Карточка института (Август, 17.12): попал в тюрьму, психбольницу, кабалу или вышел — простая карточка с сообщением,
 * на картинку падает штамп (с ударом печати), убирается печатью «В архив».
 */
function InstSlip({ s, notice, onClose, hideFrom }: SlipProps) {
  const [leaving, leave] = useLeave(onClose)
  const inst = notice.inst!
  const p = s.players[notice.who]
  const name = splitName(p?.name ?? '')
  const note = instNote(inst.place, inst.how, p?.sex === 'ж', inst.turns)
  const stub = `stubs/${INST_STUB[inst.place]}`
  useEffect(() => {
    const t = window.setTimeout(() => sfx('stamp'), 770) // штамп касается карточки (g-inst-slam: .5 с + 60 % от .45 с)
    return () => window.clearTimeout(t)
  }, [])
  const rest = notice.ids.slice(1).filter((i) => i < (hideFrom ?? Number.POSITIVE_INFINITY)).map((i) => s.log[i])
  return (
    <>
    <div className={'g-shade' + (leaving ? ' out' : '')} />
    <article className={'mk-card g-card g-notice g-inst' + (leaving ? ' out' : '')} style={{ ['--deck' as string]: DECK_COLORS[inst.place] }}>
      {leaving && <span className="g-archived">В архив</span>}
      <div className="mk-card-band"><span>{note.band}</span><span>{inst.how === 'вход' ? 'Отметка в деле' : 'Отметка снята'}</span></div>
      <p className="g-card-cell">{name.no ? `№ ${name.no} · ` : ''}«{name.call}»</p>
      <h2>{note.title}</h2>
      {/* Штамп — рядом с картинкой, а не в ней: у .mk-art свои правила для надписей внутри. */}
      <div className="g-inst-art">
        <div className="mk-art g-art g-art-img">{stub && <img src={artUrl(stub)} alt="" />}</div>
        <span className={'g-inst-stamp ' + (inst.how === 'вход' ? 'in' : 'out')}>{note.stamp.map((l, i) => <span key={i}>{l}</span>)}</span>
      </div>
      <p className="mk-card-text">{note.text}</p>
      {rest.length > 0 && <ResultList s={s} events={rest} />}
      {!leaving && hideFrom === undefined && <StampButton lines={['В архив']} tone="blue" archive onPress={leave} label="В архив: убрать карточку" />}
    </article>
    </>
  )
}

function PlainSlip({ s, notice, onClose, hideFrom }: SlipProps) {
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
    <div className="g-overlay g-menu-layer" onClick={onClose}>
      <div className="g-menu" onClick={(ev) => ev.stopPropagation()}>
        <p className="mk-form">Меню · для отладки</p>
        {items.filter(([, , hide]) => !hide).map(([label, fn]) => <button key={label} onClick={() => { onClose(); fn() }}>{label}</button>)}
        <p className="g-small">Зерно партии {s.config.seed} · {s.config.start === 'tale' ? 'Сказка' : 'Быль'} · круг {s.round + 1}</p>
      </div>
    </div>
  )
}

/** Звуки на пульте прослушивания: подпись и вид звука; записи — по номерам, как файлы в public/sfx. */
const BOARD: [string, Sfx][] = [
  ['Карта легла', 'page'], ['Карта ушла в архив', 'page-out'], ['Вкладки дела', 'tab'], ['Печать', 'stamp'], ['Кость', 'die'],
  ['Затяжка «Ледника»', 'drag'], ['Глоток чая', 'sip'],
]

/**
 * Прослушать звуки стола (меню ☰, 18.12): каждая запись — своей кнопкой с номером, чтобы сказать, какую заменить
 * («печать 2»); лампа — с миганием; гомон рынка — включить и выключить. Те же правила: при музыке — тишина.
 */
export function SoundBoard({ onClose }: { onClose: () => void }) {
  const market = useRef<(() => void) | undefined>(undefined)
  const [murmur, setMurmur] = useState(false)
  useEffect(() => () => market.current?.(), [])
  const toggle = () => {
    if (market.current) { market.current(); market.current = undefined; setMurmur(false) } else { market.current = marketOpen(); setMurmur(true) }
  }
  return (
    <div className="g-overlay g-menu-layer" onClick={onClose}>
      <div className="g-menu g-soundboard" onClick={(ev) => ev.stopPropagation()}>
        <p className="mk-form">Звуки стола · прослушать</p>
        {!sfxAllowed() && <p className="g-small">Сейчас играет радио или пластинка (или звуки выключены в меню) — будет тихо.</p>}
        {BOARD.map(([label, kind]) => (
          <div key={kind} className="g-sb-row">
            <span>{label}</span>
            {sfxFiles(kind).map((name, i, all) => <button key={name} onClick={() => sfxFile(kind, name)} aria-label={`${label}, запись ${i + 1}`}>{all.length > 1 ? i + 1 : '▶'}</button>)}
          </div>
        ))}
        <div className="g-sb-row"><span>Лампа барахлит</span><button onClick={lampNow} aria-label="Лампа барахлит">▶</button></div>
        <button onClick={toggle}>{murmur ? 'Гомон рынка: выключить' : 'Гомон рынка: включить'}</button>
        <button onClick={onClose}>Закрыть</button>
      </div>
    </div>
  )
}

