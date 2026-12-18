/**
 * Рынок картой Города (этап 5в-5, Август 04.12): поле «Город» настолки — три кольца, лавки со значками действий и ценой.
 * Поле двигается пальцем (мышью — перетаскиванием), есть крупнее/мельче. Открытая лавка — листом с вариантами
 * (галочка и печать «Принято»); закрытое — квитанцией отказа «словно штраф»; риск (характер не пустит, облава) —
 * квитанцией-предупреждением. Второй вид — список по местам (переключатель в шапке, выбор запоминается):
 * в нём закрытое из-за денег собрано в плашку «Недоступно. Нет денег», прочее — в «Недоступно сейчас».
 */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { G } from '../../engine/core.ts'
import type { GameState, Option, Player, Request } from '../../engine/types.ts'
import { capital, glyphText } from '../text.ts'
import { artUrl, placeArt, placeNote } from './art.ts'
import {
  budgetOf, buildingArt, DECOR, isMeetPick, LEGEND, LEGEND_NOTE, MAP, meetNote, placeById, priceSpan, refusal, RINGS, shortLabel, SIGN,
  redundantPlace, stallOfAction, stallsOf, stallTitle, ticketNo, TILES, tileSlots, tileState, tileTicket, VICE, warning, WORK_IDS, workTile, YOUTH,
  type Budget, type DecorKind, type Stall, type Ticket, type TileState,
} from './city.ts'
import { drawing, sign, type Drawing, type Scripts } from './script.ts'
import { useScripts } from './scriptsData.ts'
import { marketOpen } from './sfx.ts'
import { actionById, content, splitName } from './content.ts'
import { useChoice } from './choice.ts'
import { AskForm, OptionRow, SHOWN_OFF, StampButton } from './Sheets.tsx'
import { CostChips, SlotIcon } from './Slots.tsx'
import './city.css'

const RING_CODE: Record<string, string> = { 'окраина': 'out', 'середина': 'mid', 'центр': 'core', 'за городом': 'wild' }
const DECOR_CODE: Record<DecorKind, string> = {
  'дома': 'houses', 'стадион': 'stadium', 'завод': 'plant', 'лес': 'forest', 'рельсы': 'rail', 'кварталы': 'blocks', 'река': 'river', 'лавки': 'shops', 'площадь': 'square',
}
const STATE_CODE: Record<TileState, string> = { 'открыто': 'open', 'нет денег': 'broke', 'закрыто': 'shut', 'пусто': 'idle' }
const ZOOMS = [0.5, 0.65, 0.8, 1]

// ── Настройки вида и память поля ────────────────────────────────────────

type View = 'карта' | 'список'
interface Pref { market?: View; zoom?: number }
const PREF_KEY = 'zhizn.ui.v1'
function readPref(): Pref {
  try { return JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') as Pref } catch { return {} }
}
function writePref(patch: Pref): void {
  try { localStorage.setItem(PREF_KEY, JSON.stringify({ ...readPref(), ...patch })) } catch { /* приватный режим — без памяти */ }
}

/** Куда игрок пошёл знакомиться с карты: следующий вопрос «Куда идёшь знакомиться?» отвечается сам. */
let meetIntent: { building: string; n: number } | null = null
/** Где стояло поле: после каждого действия вопрос рынка приходит заново — поле остаётся на месте. */
let mapAt: { seat: number; left: number; top: number } | null = null

// ── Экран рынка ─────────────────────────────────────────────────────────

/** Главный вопрос рынка и выбор здания для знакомства. */
export function MarketForm({ s, g, req, onAnswer }: { s: GameState; g: G; req: Request; onAnswer: (id: string) => void }) {
  // Гомон Города, пока открыт рынок с лавками (Август, 17.12; молчит, если играет музыка).
  useEffect(() => marketOpen(), [])
  if (isMeetPick(req)) return <MeetPick s={s} req={req} onAnswer={onAnswer} />
  return <Market key={req.n} s={s} g={g} req={req} p={s.players[req.player]} onAnswer={onAnswer} />
}

function Market({ s, g, req, p, onAnswer }: { s: GameState; g: G; req: Request; p: Player; onAnswer: (id: string) => void }) {
  const [view, setView] = useState<View>(() => readPref().market ?? 'карта')
  const [stallId, setStallId] = useState<string | null>(null)
  const [ticket, setTicket] = useState<Ticket | null>(null)
  // Новый вопрос рынка — прежнее намерение познакомиться (если знакомиться оказалось негде) уже не действует.
  useEffect(() => { if (meetIntent && meetIntent.n !== req.n) meetIntent = null }, [req.n])
  const answer = (id: string) => {
    const meet = /^знакомство@(.+)$/.exec(id)
    if (!meet) { onAnswer(id); return }
    meetIntent = { building: meet[1], n: req.n }
    onAnswer('знакомство')
  }
  const { sel, done, choose, confirm, now } = useChoice(answer)
  const stalls = stallsOf(req, g, p)
  const budget = budgetOf(req)
  const who = splitName(p.name)
  const stall = stallId ? stalls.get(stallId) : undefined
  const youth = stalls.get(YOUTH)
  const no = (place: string) => ticketNo(req.n, place)
  const switchTo = (v: View) => { setView(v); writePref({ market: v }); setStallId(null); choose(null) }
  const openTile = (id: string) => {
    const st = stalls.get(id)
    if (!st) return
    if (tileState(st) === 'открыто') { choose(null); setStallId(id) } else setTicket(tileTicket(g, p, st))
  }
  const back = () => { choose(null); setStallId(null) }
  const pick = { sel, done, choose: (id: string) => choose(id), confirm }
  return (
    <div className="g-overlay g-overlay-form g-mk-overlay">
      <article className={'g-form g-ask g-mk' + (view === 'карта' ? ' map' : ' list')}>
        <header className="g-mk-head">
          <div className="g-mk-top">
            <p className="mk-form">Рынок · «{who.call}»</p>
            <div className="g-mk-switch" role="group" aria-label="Вид рынка">
              {(['карта', 'список'] as View[]).map((v) => <button key={v} className={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => switchTo(v)}>{v === 'карта' ? 'Карта' : 'Список'}</button>)}
            </div>
          </div>
          <BudgetBar b={budget} vozm={p.vozm} />
          <LegendPlate />
        </header>
        <div className="g-mk-body">
          {view === 'карта' ? (
            <>
              {youth && <button className="g-youth-banner" onClick={() => openTile(YOUTH)}><SlotIcon s="◆" size={14} /> Рынок молодости <small>решений за ход: {budget.youth}</small></button>}
              <CityMap stalls={stalls} seat={p.seat} work={workTile(g, p)} onTile={openTile} />
              {stall && <StallSheet g={g} p={p} st={stall} pick={pick} onBack={back} onTicket={setTicket} />}
            </>
          ) : <MarketList g={g} p={p} req={req} pick={pick} onTicket={setTicket} />}
        </div>
        <footer className="g-mk-foot">
          {req.options.some((o) => o.id === 'конец') && <button className="mk-main g-end" onClick={() => now('конец')} disabled={done}>Закончить ход</button>}
        </footer>
        {ticket && <TicketView t={ticket} no={no(ticket.place)} country={countryName(s, p)} onClose={() => setTicket(null)} />}
      </article>
    </div>
  )
}

const countryName = (s: GameState, p: Player): string => s.world.countries[p.country]?.name ?? ''

interface Pick { sel: string | null; done: boolean; choose: (id: string) => void; confirm: () => void }

// ── Шапка: остаток хода и легенда ───────────────────────────────────────

/** Сколько осталось: два действия ▲▲ (полные — есть, контур — потрачено), работа ■ раз за ход, жетоны ◆, деньги. */
function BudgetBar({ b, vozm }: { b: Budget; vozm: number }) {
  const total = content.tables.turnActions
  const work = b.work > 0 && b.acts > 0
  return (
    <div className="g-budget">
      <span className="g-budget-acts" aria-label={`Действий осталось: ${b.acts} из ${total}`}>
        {Array.from({ length: total }, (_, i) => <SlotIcon key={i} s="▲" size={17} hollow={i >= b.acts} />)}
        <small>действия {b.acts} из {total}</small>
      </span>
      <span className={'g-budget-work' + (work ? '' : ' spent')} aria-label={work ? 'работа в этом ходу — можно' : 'работы в этом ходу больше нет'}>
        <SlotIcon s="■" size={14} hollow={!work} />
        <small>{work ? 'работа' : 'работа была'}</small>
      </span>
      {b.youth > 0 && <span className="g-budget-youth"><SlotIcon s="◆" size={14} /><small>×{b.youth}</small></span>}
      <span className="g-budget-money"><b>{vozm < 0 ? `−${-vozm}` : vozm}</b> <small>возм.</small></span>
    </div>
  )
}

/** Плашка «Ход на рынке» — как на поле: свёрнута в формулу, по касанию — целиком. */
function LegendPlate() {
  return (
    <details className="g-legend">
      <summary>
        <SlotIcon s="■" /> = <SlotIcon s="▲" /> <small>раз за ход</small> · <SlotIcon s="▲" /><SlotIcon s="▲" /> = <small>весь ход</small> · <SlotIcon s="◆" /> <small>молодость</small>
      </summary>
      <p className="g-legend-h">Ход на рынке</p>
      {LEGEND.map(([s, text]) => (
        <p key={s} className="g-legend-row">
          <span className="g-legend-ico">{[...s].map((x, i) => <SlotIcon key={i} s={x as '■' | '▲' | '◆'} size={13} />)}</span>
          <span>{text}</span>
        </p>
      ))}
      <p className="g-legend-note">{LEGEND_NOTE}</p>
    </details>
  )
}

// ── Поле ────────────────────────────────────────────────────────────────

function CityMap({ stalls, seat, work, onTile }: { stalls: Map<string, Stall>; seat: number; work: string; onTile: (id: string) => void }) {
  const scripts = useScripts()
  const box = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(() => (ZOOMS.includes(readPref().zoom ?? 0) ? readPref().zoom! : ZOOMS[1]))
  const center = useRef<{ x: number; y: number } | null>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number; id: number; moved: boolean } | null>(null)
  // Поле на месте; в первый раз — по середине Города.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    if (mapAt && mapAt.seat === seat) { el.scrollLeft = mapAt.left; el.scrollTop = mapAt.top; return }
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
  }, [seat])
  // Крупнее/мельче — вокруг той же точки.
  useLayoutEffect(() => {
    const el = box.current
    const c = center.current
    if (!el || !c) return
    center.current = null
    el.scrollLeft = c.x * zoom - el.clientWidth / 2
    el.scrollTop = c.y * zoom - el.clientHeight / 2
  }, [zoom])
  const zoomBy = (d: number) => {
    const el = box.current
    const z = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + d))]
    if (!el || z === zoom) return
    center.current = { x: (el.scrollLeft + el.clientWidth / 2) / zoom, y: (el.scrollTop + el.clientHeight / 2) / zoom }
    setZoom(z)
    writePref({ zoom: z })
  }
  const remember = () => { const el = box.current; if (el) mapAt = { seat, left: el.scrollLeft, top: el.scrollTop } }
  // Мышь тащит поле; палец — прокручивает сам (touch-action). Захват — только когда поле поехало, иначе пропал бы щелчок по лавке.
  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, left: box.current!.scrollLeft, top: box.current!.scrollTop, id: e.pointerId, moved: false }
  }
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    const el = box.current
    if (!d || !el) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 5) { d.moved = true; el.setPointerCapture(d.id) }
    if (d.moved) { el.scrollLeft = d.left - dx; el.scrollTop = d.top - dy }
  }
  const up = () => { drag.current = null }
  return (
    <div className="g-city-wrap">
      <div className="g-city" ref={box} onScroll={remember} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="g-city-size" style={{ width: MAP.w * zoom, height: MAP.h * zoom }}>
          <div className="g-city-map" style={{ width: MAP.w, height: MAP.h, transform: `scale(${zoom})` }}>
            {RINGS.map((r) => (
              <div key={r.ring} className={`g-ring r-${RING_CODE[r.ring]}`} style={{ left: r.x, top: r.y, width: r.w, height: r.h }}>
                <span className="g-ring-label">{r.label}</span>
              </div>
            ))}
            {DECOR.map((d) => (
              <div key={d.name} className={`g-decor d-${DECOR_CODE[d.kind]}`} style={{ left: d.x, top: d.y, width: d.w, height: d.h }}>
                <span>{d.name}</span>{d.small && <small>{d.small}</small>}
              </div>
            ))}
            {TILES.map((t) => <Tile key={t.id} id={t.id} x={t.x} y={t.y} st={stalls.get(t.id)} work={t.id === work && hasWork(stalls.get(t.id))} scripts={scripts} onOpen={onTile} />)}
          </div>
        </div>
      </div>
      <div className="g-zoom">
        <button onClick={() => zoomBy(-1)} disabled={zoom === ZOOMS[0]} aria-label="Мельче">−</button>
        <button onClick={() => zoomBy(1)} disabled={zoom === ZOOMS[ZOOMS.length - 1]} aria-label="Крупнее">+</button>
      </div>
    </div>
  )
}

/** В лавке есть работа ■ (найм или своё дело — открытая, закрытая или уже сделанная в этом ходу). */
const hasWork = (st?: Stall): boolean => !!st && [...st.options.map((o) => o.id), ...st.missing.map((m) => m.id)].some((id) => WORK_IDS.has(id) || id === 'дело')

/** Вывеска письмом: столбик знаков, в пределах полосы 16 × 64 точки; линии не тоньше 0,9 точки. */
const SIGN_BOX = { w: 16, h: 64 }
const signs = new Map<string, Drawing>()
function Sign({ scripts, id, name }: { scripts: Scripts; id: string; name: string }) {
  const culture = SIGN[id]
  let d = signs.get(id)
  if (!d) {
    const w = sign(scripts, culture, name)
    const [x0, y0, x1, y1] = w.box
    const fit = Math.min(SIGN_BOX.w / (x1 - x0), SIGN_BOX.h / (y1 - y0))
    d = drawing(w, fit, 'currentColor')
    d.paths = d.paths.map((p) => (p.sw ? { ...p, sw: Math.max(p.sw, 0.9 / fit) } : p))
    signs.set(id, d)
  }
  return (
    <span className="g-tile-sign" title={`Вывеска: ${culture}`}>
      <svg viewBox={d.viewBox} width={d.width} height={d.height} aria-hidden>
        {d.paths.map((p, i) => <path key={i} d={p.d} transform={p.transform} fill={p.fill} stroke={p.stroke} strokeWidth={p.sw} strokeLinecap={p.cap} strokeLinejoin={p.join} />)}
      </svg>
    </span>
  )
}

/**
 * Плитка лавки — плакат, как на поле «Город»: имя в полосе кольца (пороки — красная), картинка в тонкой белой рамке,
 * справа за белой чертой — вывеска письмом одной из семи культур; внизу значки действий и цена, 📇 — знакомство,
 * зелёный ■ — здесь работа героя.
 */
function Tile({ id, x, y, st, work, scripts, onOpen }: { id: string; x: number; y: number; st?: Stall; work: boolean; scripts?: Scripts; onOpen: (id: string) => void }) {
  const place = placeById(id)
  const state = tileState(st)
  const art = buildingArt(id)
  const ring = place?.ring ?? 'окраина'
  const price = priceSpan(st)
  const name = place?.name ?? id
  return (
    <button
      className={`g-tile r-${RING_CODE[ring]} s-${STATE_CODE[state]}${VICE.has(id) ? ' vice' : ''}${work ? ' work' : ''}`}
      style={{ left: x, top: y }} onClick={() => onOpen(id)} disabled={state === 'пусто'}
      aria-label={`${name}: ${state}${price ? `, ${price}` : ''}${work ? ', здесь твоя работа' : ''}`}
    >
      <span className="g-tile-name">{name}</span>
      <span className="g-tile-art">
        <span className="g-tile-pic">{art ? <img src={artUrl(art)} alt="" loading="lazy" draggable={false} /> : <i>{name.slice(0, 1)}</i>}</span>
        {scripts && SIGN[id] && <Sign scripts={scripts} id={id} name={name} />}
      </span>
      <span className="g-tile-foot">
        <span className="g-tile-slots">{tileSlots(st).map((k) => <span key={k}>{[...k].map((x2, i) => <SlotIcon key={i} s={x2 as '■' | '▲' | '◆'} size={11} />)}</span>)}</span>
        {price && <b>{price}</b>}
      </span>
      {work && <span className="g-tile-work" title="здесь твоя работа"><SlotIcon s="■" size={13} /></span>}
      {st?.meet && <span className={'g-tile-meet' + (st.meet.open ? '' : ' shut')} title={st.meet.open ? 'здесь можно познакомиться' : `знакомство: ${st.meet.off}`}>📇</span>}
      {state === 'нет денег' && <span className="g-tile-stamp">нет денег</span>}
      {state === 'закрыто' && <span className="g-tile-stamp grey">закрыто</span>}
    </button>
  )
}

// ── Лавка ───────────────────────────────────────────────────────────────

/** Лист лавки поверх поля (поле остаётся на месте): открытые варианты — графами, закрытые — по касанию квитанция. */
function StallSheet({ g, p, st, pick, onBack, onTicket }: { g: G; p: Player; st: Stall; pick: Pick; onBack: () => void; onTicket: (t: Ticket) => void }) {
  const youth = st.id === YOUTH
  const place = youth ? undefined : placeById(st.id)
  const name = youth ? YOUTH : place?.name ?? st.id
  const art = youth ? undefined : buildingArt(st.id)
  const meet: Option | undefined = st.meet && {
    id: `знакомство@${st.id}`, label: 'Знакомство', note: meetNote(st.id, st.meet), cost: { slots: ['▲'], price: 0 },
    ...(st.meet.open ? {} : { off: st.meet.off ?? 'закрыто' }),
  }
  const all = [...st.options, ...(meet ? [meet] : [])]
  const open = all.filter((o) => !o.off)
  const shut = all.filter((o) => o.off)
  return (
    <section className="g-stall" aria-label={name}>
      <button className="g-stall-back" onClick={onBack}>← К карте</button>
      {art && <img className="g-stall-art" src={artUrl(art)} alt="" />}
      <h3 className="g-stall-h">{name}{place && <small> · {place.ring}</small>}</h3>
      {youth && <p className="g-stall-about">Только в Молодости: каждое решение один раз; три жетона ◆ на вход в Молодость, одно за ход; на выходе сгорают.</p>}
      {place?.about && <p className="g-stall-about">{place.about}</p>}
      <div className="mk-options">
        {open.map((o) => <Choice key={o.id} g={g} p={p} o={o} place={name} building={st.id} pick={pick} />)}
        {shut.map((o) => <ShutRow key={o.id} label={shortLabel(o, st.id)} why={o.off!} cost={o.cost} onTap={() => onTicket(refusal(g, p, name, o.off!, o.cost?.price))} />)}
        {st.missing.map((m) => <ShutRow key={m.id} label={m.label} why={m.why} cost={{ slots: m.slots, price: 0 }} onTap={() => onTicket(refusal(g, p, name, m.why))} />)}
      </div>
      {pick.sel && !pick.done && <StampButton lines={['Принято']} onPress={pick.confirm} label="Поставить печать: принять отмеченное" />}
    </section>
  )
}

/** Открытый вариант: графа, а под отмеченной — квитанция-предупреждение, если есть риск. */
function Choice({ g, p, o, place, building, pick }: { g: G; p: Player; o: Option; place: string; building: string; pick: Pick }) {
  const picked = pick.sel === o.id
  const warn = picked ? warning(g, p, place, o) : undefined
  return (
    <>
      <OptionRow o={o} picked={picked} stamped={pick.done && picked} onPick={() => pick.choose(o.id)} market place={redundantPlace(o, building)} />
      {warn && <TicketView t={warn} inline />}
    </>
  )
}

/** Закрытый вариант: виден, но вместо галочки — квитанция с причиной. */
function ShutRow({ label, why, cost, onTap }: { label: string; why: string; cost?: Option['cost']; onTap: () => void }) {
  return (
    <button className="mk-option g-opt off g-shut" onClick={onTap}>
      <span className="mk-box" />
      {cost && <CostChips cost={cost} />}
      <span className="mk-option-text">{capital(glyphText(label))}</span>
      <span className="g-opt-note">— {why}</span>
    </button>
  )
}

// ── Квитанция ───────────────────────────────────────────────────────────

/** Квитанция «словно штраф»: отказ — красная печать «Отказано», предупреждение — «Внимание». */
function TicketView({ t, no, country, onClose, inline }: { t: Ticket; no?: string; country?: string; onClose?: () => void; inline?: boolean }) {
  const body = (
    <div className={`g-ticket ${t.kind === 'отказ' ? 'refuse' : 'warn'}${inline ? ' inline' : ''}`} role={inline ? 'note' : 'alertdialog'} aria-label={t.title} onClick={(e) => e.stopPropagation()}>
      {!inline && <p className="g-ticket-top"><span>Квитанция № {no}</span><span>{t.place}</span></p>}
      <p className="g-ticket-title">{t.title}</p>
      {t.lines.map((l, i) => <p key={i} className="g-ticket-line">{l}</p>)}
      {t.rows && (
        <table className="g-ticket-rows"><tbody>{t.rows.map((r, i) => <tr key={i}><td>{capital(glyphText(r.what))}</td><td>{r.why}</td></tr>)}</tbody></table>
      )}
      {!inline && <p className="g-ticket-sign"><span>Город{country ? ` · ${country}` : ''}</span><span>кассир ________</span></p>}
      <span className="g-ticket-stamp">{t.kind === 'отказ' ? 'Отказано' : 'Внимание'}</span>
      {onClose && <button className="g-ticket-ok" onClick={onClose}>Понятно</button>}
    </div>
  )
  if (inline) return <div className="g-ticket-drop inline">{body}</div>
  return <div className="g-ticket-shade" onClick={onClose}><div className="g-ticket-drop">{body}</div></div>
}

// ── Список (второй вид) ─────────────────────────────────────────────────

/** Рынок списком по местам: открытое — графами с ценой значками; закрытое из-за денег — в плашке «Недоступно. Нет денег». */
function MarketList({ g, p, req, pick, onTicket }: { g: G; p: Player; req: Request; pick: Pick; onTicket: (t: Ticket) => void }) {
  const groups = new Map<string, Option[]>()
  for (const o of req.options) {
    if (o.id === 'конец' || o.id === 'скупка') continue
    const a = actionById(o.id.replace(/@знакомство$/, ''))
    // По зданиям, как на карте (Август 07.12: «Вокзал» и «Путешествие» были разными разделами); работа — там, где работает герой.
    const place = o.id === 'знакомство' ? 'Знакомство в Городе' : (a && stallOfAction(g, p, a)) ?? a?.place ?? 'Прочее'
    groups.set(place, [...(groups.get(place) ?? []), o])
  }
  const sell = req.options.find((o) => o.id === 'скупка')
  const broke = req.options.filter((o) => o.off === 'нет денег')
  const hidden = req.options.filter((o) => o.off && o.off !== 'нет денег' && !SHOWN_OFF.test(o.off))
  return (
    <div className="g-market g-mk-list">
      {[...groups.entries()].map(([place, list]) => {
        const open = list.filter((o) => !o.off)
        const shown = list.filter((o) => o.off && o.off !== 'нет денег' && SHOWN_OFF.test(o.off))
        if (!open.length && !shown.length) return null
        const art = buildingArt(place) ?? placeArt(place)
        const title = stallTitle(place)
        const note = place === 'Дом культуры' ? placeNote('Обряд культуры') : undefined
        return (
          <section key={place} className="g-place">
            <h3 className="g-place-h">{art && <img src={artUrl(art)} alt="" />}<span>{title}{note && <small> ({note})</small>}</span></h3>
            <div className="mk-options">
              {open.map((o) => <Choice key={o.id} g={g} p={p} o={o} place={title} building={place} pick={pick} />)}
              {shown.map((o) => <ShutRow key={o.id} label={shortLabel(o, place)} why={o.off!} cost={o.cost} onTap={() => onTicket(refusal(g, p, title, o.off!, o.cost?.price))} />)}
            </div>
          </section>
        )
      })}
      {sell && <div className="mk-options g-sell"><Choice g={g} p={p} o={sell} place="Барахолка" building="Барахолка" pick={pick} /></div>}
      {broke.length > 0 && (
        <details className="g-closed g-broke">
          <summary>Недоступно. Нет денег ({broke.length})</summary>
          <p className="g-broke-have">У вас: {p.vozm < 0 ? `−${-p.vozm}` : p.vozm} возм.</p>
          {broke.map((o) => <p key={o.id} className="g-broke-row">{o.cost && <CostChips cost={o.cost} size={10} />}<span>{capital(glyphText(o.label))}</span></p>)}
        </details>
      )}
      {hidden.length > 0 && (
        <details className="g-closed"><summary>Недоступно сейчас ({hidden.length})</summary>{hidden.map((o) => <p key={o.id}>{capital(glyphText(o.label))} <span className="g-muted">— {o.off}</span></p>)}</details>
      )}
      {pick.sel && !pick.done && <StampButton lines={['Принято']} onPress={pick.confirm} label="Поставить печать: принять отмеченное" />}
    </div>
  )
}

// ── Знакомство: выбор здания ────────────────────────────────────────────

/** «Куда идёшь знакомиться?» — если здание уже выбрано на карте, ответ уходит сам; иначе — обычный бланк. */
function MeetPick({ s, req, onAnswer }: { s: GameState; req: Request; onAnswer: (id: string) => void }) {
  const intent = meetIntent
  const auto = intent && intent.n + 1 === req.n && req.options.some((o) => o.id === intent.building && !o.off) ? intent : null
  const latest = useRef(onAnswer)
  useEffect(() => { latest.current = onAnswer })
  useEffect(() => {
    if (!auto) return
    // Через таймер: в строгом режиме React эффект запускается дважды — ответ уйдёт один раз.
    const t = window.setTimeout(() => {
      if (meetIntent !== auto) return
      meetIntent = null
      latest.current(auto.building)
    }, 120)
    return () => window.clearTimeout(t)
  }, [auto])
  if (!auto) return <AskForm s={s} req={req} onAnswer={onAnswer} />
  return (
    <div className="g-overlay g-overlay-form">
      <article className="g-form g-ask">
        <p className="mk-form">Знакомство в Городе</p>
        <p className="g-ask-q">Идёшь: {placeById(auto.building)?.name ?? auto.building}…</p>
      </article>
    </div>
  )
}

