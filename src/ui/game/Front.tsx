/**
 * Фронт для солдата (Август, 08.12: «фронт — не просто броски и карточки»): своя вкладка в деле и свой лист приказа.
 * Схема участка рисуется по метке трека: линия траншей ползёт к чужому городу или к своему, позади остаются воронки,
 * подбитая техника и старые окопы, горит сторона, которая отходит. Под схемой — трек войны −7…+7 с фишкой и названием
 * клетки (поле соавтора «Фронт», src/data/front.json), ниже — донесения. Правила хода — движок (src/engine/war.ts).
 */
import type { ReactNode } from 'react'
import type { GameState, LogEvent, Player, Request } from '../../engine/types.ts'
import { capital, glyphText } from '../text.ts'
import { countryColor } from './art.ts'
import { useChoice } from './choice.ts'
import { content } from './content.ts'
import { StampButton } from './Sheets.tsx'
import { frontCell } from './tray.ts'
import { warSummary } from './frontData.ts'
import './front.css'

const TRACK = content.tables.war.track
const cellTitle = (c: number) => content.front.cells.find((x) => x.cell === c)?.title ?? ''
const signed = (c: number) => (c > 0 ? `+${c}` : c < 0 ? `−${-c}` : '0')

/** Генератор для расстановки воронок и деревьев: одна война — одна и та же схема. */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── Схема участка ───────────────────────────────────────────────────────

const W = 360, H = 320
/** Высота линии фронта на схеме: свой город внизу, чужой наверху; клетка +7 — у чужих стен. */
const yLine = (c: number) => 160 - c * 17

/** Траншея — зубцами, как на штабной карте. */
function trench(y: number, step = 16, depth = 4): string {
  let d = `M0 ${y}`
  for (let x = 0; x < W; x += step) d += ` h${step / 4} v${-depth} h${step / 2} v${depth} h${step / 4}`
  return d
}

function City({ y, color, own, burning }: { y: number; color: string; own: boolean; burning: boolean }) {
  const r = rng(own ? 17 : 29)
  const houses = Array.from({ length: 16 }, (_, i) => ({ x: 22 + i * 20 + r() * 6, w: 10 + r() * 8, h: 8 + r() * 14 }))
  return (
    <g>
      {houses.map((b, i) => <rect key={i} x={b.x} y={own ? y : y + 26 - b.h} width={b.w} height={b.h} fill={color} opacity=".55" stroke="#2c2a26" strokeWidth=".5" />)}
      <path d={own ? `M176 ${y} l4 -10 l4 10 z` : `M176 ${y + 26 - 22} l4 -12 l4 12 z`} fill={color} stroke="#2c2a26" strokeWidth=".5" />
      {burning && [60, 140, 230, 300].map((x, i) => <Fire key={i} x={x} y={own ? y + 4 : y + 20} s={1.3} />)}
    </g>
  )
}

function Fire({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="6" cy="-20" rx="7" ry="4" fill="#5a5650" opacity=".28" />
      <ellipse cx="11" cy="-28" rx="9" ry="5" fill="#5a5650" opacity=".2" />
      <path d="M0 0 C -5 -5, -2 -9, 0 -15 C 2 -10, 6 -7, 4 -3 C 6 -5, 7 -2, 0 0 Z" fill="#d9662a" />
      <path d="M0 -1 C -2 -4, -1 -6, 0 -9 C 1 -6, 3 -4, 0 -1 Z" fill="#f2c24e" />
    </g>
  )
}

function Wreck({ x, y, a }: { x: number; y: number; a: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${a})`} opacity=".75">
      <rect x="-7" y="-4" width="14" height="8" rx="1.5" fill="#3d3b36" />
      <circle cx="0" cy="0" r="3" fill="#56534c" />
      <line x1="2" y1="0" x2="11" y2="-1.5" stroke="#3d3b36" strokeWidth="1.6" />
    </g>
  )
}

/** Схема участка: где линия фронта, что позади, где горит. prev — где метка стояла до последнего сдвига. */
export function FrontMap({ cell, prev, own, foe, seed }: { cell: number; prev?: number; own: string; foe: string; seed: number }) {
  const r = rng(seed * 977 + 13)
  const ownC = countryColor(own), foeC = countryColor(foe)
  const y = yLine(cell)
  const y0 = yLine(0)
  const lo = Math.min(y, y0), hi = Math.max(y, y0)
  // Поле боя: воронки по всей пройденной полосе и у линии — с обеих сторон.
  const craters = Array.from({ length: 26 + Math.abs(cell) * 6 }, () => ({ x: 8 + r() * (W - 16), y: lo - 22 + r() * (hi - lo + 44), r: 1.8 + r() * 3.6 }))
  const stumps = Array.from({ length: 10 + Math.abs(cell) * 3 }, () => ({ x: 8 + r() * (W - 16), y: lo - 16 + r() * (hi - lo + 32) }))
  const wrecks = Array.from({ length: Math.min(7, 1 + Math.abs(cell)) }, () => ({ x: 20 + r() * (W - 40), y: lo - 8 + r() * (hi - lo + 16), a: r() * 360 }))
  const old = Array.from({ length: Math.abs(cell) }, (_, i) => yLine(Math.sign(cell) * i))
  // Горит тот, кто отходит; на линии соприкосновения — понемногу у обоих.
  const fireSide = cell > 0 ? -1 : cell < 0 ? 1 : 0
  const fires = Array.from({ length: fireSide ? 4 : 2 }, (_, i) => ({ x: 30 + r() * (W - 60), y: fireSide ? y + fireSide * (16 + r() * 26) : y + (i % 2 ? 18 : -14) }))
  const forest = Array.from({ length: 7 }, (_, i) => ({ x: i % 2 ? 18 + r() * 50 : W - 70 + r() * 50, y: 40 + r() * 240 }))
  const riverY = yLine(1.6)
  const moved = prev !== undefined && prev !== cell
  return (
    <svg className="g-front-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Схема участка: клетка ${signed(cell)} «${cellTitle(cell)}»`}>
      <rect width={W} height={H} fill="#E9E1C8" />
      {/* Сетка штабной карты. */}
      <g stroke="#c4b591" strokeWidth=".5" opacity=".7">
        {Array.from({ length: 11 }, (_, i) => <line key={'v' + i} x1={30 + i * 30} y1="0" x2={30 + i * 30} y2={H} />)}
        {Array.from({ length: 10 }, (_, i) => <line key={'h' + i} x1="0" y1={30 + i * 30} x2={W} y2={30 + i * 30} />)}
      </g>
      {/* Чья земля: своя — снизу, их — сверху. */}
      <rect x="0" y="0" width={W} height={y} fill={foeC} opacity=".09" />
      <rect x="0" y={y} width={W} height={H - y} fill={ownC} opacity=".09" />
      {/* Местность: высоты, река с мостом, лес, дорога между городами. */}
      {[0, 1, 2].map((i) => <ellipse key={'e' + i} cx="104" cy={yLine(3)} rx={34 - i * 10} ry={15 - i * 4.5} fill="none" stroke="#9c8762" strokeWidth=".7" />)}
      {[0, 1, 2].map((i) => <ellipse key={'o' + i} cx="262" cy={yLine(-2.4)} rx={30 - i * 9} ry={13 - i * 4} fill="none" stroke="#9c8762" strokeWidth=".7" />)}
      <text x="104" y={yLine(3) + 3} textAnchor="middle" className="g-fm-tiny">выс. 212</text>
      <text x="262" y={yLine(-2.4) + 3} textAnchor="middle" className="g-fm-tiny">выс. 147</text>
      <path d={`M0 ${riverY} C 60 ${riverY - 9}, 120 ${riverY + 9}, 180 ${riverY} S 300 ${riverY - 9}, ${W} ${riverY}`} fill="none" stroke="#8aaac2" strokeWidth="7" opacity=".85" />
      <rect x="226" y={riverY - 7} width="14" height="14" fill="#9a7d55" opacity=".8" />
      <path d={`M180 ${H} C 170 240, 196 200, 184 160 S 170 80, 180 0`} fill="none" stroke="#9a7d55" strokeWidth="1.6" strokeDasharray="5 3" opacity=".8" />
      {forest.map((f, i) => <g key={'f' + i} fill="#6f7f52" opacity=".5">{[0, 1, 2, 3, 4].map((k) => <circle key={k} cx={f.x + (k % 3) * 5} cy={f.y + Math.floor(k / 3) * 5} r="3" />)}</g>)}
      {/* Что оставила война: старые окопы, воронки, пни, подбитая техника. */}
      {old.map((oy, i) => <path key={'t' + i} d={trench(oy)} fill="none" stroke="#7d756a" strokeWidth=".9" strokeDasharray="3 3" opacity=".55" />)}
      {craters.map((c, i) => <circle key={'c' + i} cx={c.x} cy={c.y} r={c.r} fill="#6b5f4a" fillOpacity=".25" stroke="#4c4334" strokeOpacity=".5" strokeWidth=".6" />)}
      {stumps.map((s, i) => <path key={'s' + i} d={`M${s.x} ${s.y} v-4 M${s.x - 2} ${s.y - 3} l2 1`} stroke="#2f2b25" strokeWidth=".9" opacity=".6" />)}
      {wrecks.map((w, i) => <Wreck key={'w' + i} {...w} />)}
      {/* Города по краям: у стен — «ПОБЕДА!» или «Разгром». */}
      <City y={2} color={foeC} own={false} burning={cell >= TRACK} />
      <City y={H - 24} color={ownC} own burning={cell <= -TRACK} />
      {/* Линия фронта: их траншея, проволока на нейтральной полосе, наша траншея. */}
      <path d={trench(y - 9)} fill="none" stroke={foeC} strokeWidth="2.2" />
      <path d={trench(y + 9, 16, -4)} fill="none" stroke={ownC} strokeWidth="2.2" />
      <path d={`M0 ${y} ${Array.from({ length: 45 }, (_, i) => `L${i * 8 + 4} ${y + (i % 2 ? 1.5 : -1.5)}`).join(' ')}`} fill="none" stroke="#3a352d" strokeWidth=".7" />
      {Array.from({ length: 22 }, (_, i) => <path key={'x' + i} d={`M${i * 16 + 6} ${y - 2} l3 4 M${i * 16 + 9} ${y - 2} l-3 4`} stroke="#3a352d" strokeWidth=".7" />)}
      {fires.map((f, i) => <Fire key={'fi' + i} x={f.x} y={f.y} />)}
      {/* Флаги сторон у своих траншей. */}
      <g><line x1="36" y1={y + 9} x2="36" y2={y - 7} stroke="#2c2a26" strokeWidth="1" /><rect x="36" y={y - 7} width="12" height="7" fill={ownC} stroke="#2c2a26" strokeWidth=".5" /></g>
      <g><line x1="324" y1={y - 9} x2="324" y2={y - 25} stroke="#2c2a26" strokeWidth="1" /><rect x="324" y={y - 25} width="12" height="7" fill={foeC} stroke="#2c2a26" strokeWidth=".5" /></g>
      {/* Последний сдвиг метки — стрелкой: вперёд — цветом своих, назад — цветом чужих. */}
      {moved && (
        <g className="g-fm-arrow">
          <line x1="300" y1={yLine(prev!)} x2="300" y2={y + (cell > prev! ? 6 : -6)} stroke={cell > prev! ? ownC : foeC} strokeWidth="3" />
          <path d={cell > prev! ? `M292 ${y + 8} L300 ${y - 2} L308 ${y + 8} Z` : `M292 ${y - 8} L300 ${y + 2} L308 ${y - 8} Z`} fill={cell > prev! ? ownC : foeC} />
          <text x="288" y={(yLine(prev!) + y) / 2 + 3} textAnchor="end" className="g-fm-move">{signed(cell - prev!)}</text>
        </g>
      )}
      <g transform={`translate(180 ${cell > -5 ? y + 26 : y - 22})`}>
        <rect x="-74" y="-9" width="148" height="14" rx="2" fill="#F6F1E2" stroke="#3b3a33" strokeWidth=".6" opacity=".95" />
        <text x="0" y="1.5" textAnchor="middle" className="g-fm-cell">{signed(cell)} · {cellTitle(cell)}</text>
      </g>
      <text x="8" y="44" className="g-fm-side">{foe}</text>
      <text x="8" y={H - 30} className="g-fm-side">{own}</text>
      <g transform={`translate(${W - 16} 46)`}><path d="M0 -10 L5 6 L0 3 L-5 6 Z" fill="#3b3a33" /><text x="0" y="16" textAnchor="middle" className="g-fm-tiny">С</text></g>
      <rect x="1" y="1" width={W - 2} height={H - 2} fill="none" stroke="#3b3a33" strokeWidth="1.4" />
    </svg>
  )
}

// ── Трек войны ──────────────────────────────────────────────────────────

/** Трек −7…+7 со своего края: фишка на клетке метки, название клетки под треком. */
export function FrontTrack({ cell, own }: { cell: number; own: string }) {
  const cells = Array.from({ length: TRACK * 2 + 1 }, (_, i) => i - TRACK)
  return (
    <div className="g-ft">
      <div className="g-ft-ends"><span>Разгром</span><span>ПОБЕДА!</span></div>
      <ol className="g-ft-cells">
        {cells.map((c) => (
          <li key={c} className={(c === cell ? 'on ' : '') + (c < 0 ? 'neg' : c > 0 ? 'pos' : 'zero')} title={`${signed(c)} «${cellTitle(c)}»`}>
            <span>{signed(c)}</span>
            {c === cell && <b className="g-ft-token" style={{ background: countryColor(own) }} aria-label="фишка">★</b>}
          </li>
        ))}
      </ol>
      <p className="g-ft-title"><b>{signed(cell)}</b> «{cellTitle(cell)}» <small>— событие хода читается с этой клетки</small></p>
    </div>
  )
}

// ── Вкладка «Фронт» ─────────────────────────────────────────────────────

type FrontEv = Extract<LogEvent, { t: 'фронт' }>

/** С какой записи журнала идёт эта война (её объявление). */
function warStart(s: GameState): number {
  for (let i = s.log.length - 1; i >= 0; i--) { const ev = s.log[i]; if (ev.t === 'мир' && ev.kind === 'война' && /война: .* против /.test(ev.text)) return i }
  return 0
}

/** Где стояла метка до последнего сдвига (со своего края). */
function prevCell(s: GameState, side: 0 | 1, from: number): number | undefined {
  const w = s.war!
  const marks = s.log.slice(from).filter((ev): ev is FrontEv & { mark: number } => ev.t === 'фронт' && typeof (ev as FrontEv).mark === 'number').map((ev) => ev.mark)
  let i = marks.length - 1
  while (i >= 0 && marks[i] === w.mark) i--
  const m = i >= 0 ? marks[i] : marks.length ? 0 : undefined
  return m === undefined ? undefined : side === 0 ? m : -m
}

function Bar({ label, value, note }: { label: string; value: number; note: string }) {
  const death = content.tables.caps.death, top = content.tables.caps.health
  const at = (v: number) => `${((v - death) / (top - death)) * 100}%`
  return (
    <div className="g-fs-bar">
      <span className="g-fs-label">{label} <b>{value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0'}</b></span>
      <span className="g-fs-scale">
        <i className="g-fs-fill" style={{ width: at(value) }} />
        <i className="g-fs-mark com" style={{ left: at(content.tables.war.commission) }} />
        <i className="g-fs-mark die" style={{ left: at(death) }} />
      </span>
      <small>{note}</small>
    </div>
  )
}

/** Вкладка «Фронт» в деле солдата. */
export function FrontSheet({ s, p }: { s: GameState; p: Player }) {
  const cell = frontCell(s, p)
  const w = s.war
  if (cell === undefined || !w || p.inst?.side === undefined) return <p className="g-small">Сейчас не на фронте.</p>
  const side = p.inst.side
  const from = warStart(s)
  const own = s.world.countries[w.sides[side][0]].name
  const foe = s.world.countries[w.sides[1 - side][0]].name
  const allies = w.sides[side].slice(1).map((id) => s.world.countries[id].name)
  const officer = p.items.some((h) => h.name === 'Офицерское звание')
  const tactic = p.inst.tactic ? { 'атака': 'В атаку', 'держать': 'Держать позицию', 'беречь': 'Беречь себя' }[p.inst.tactic] : undefined
  const reports = s.log.slice(from).flatMap((ev): string[] => {
    if (ev.t === 'фронт' && !/^метка →/.test(ev.text)) return [ev.text]
    if (ev.t === 'карта' && ev.deck === 'фронт' && ev.p === p.seat) return [`событие: «${ev.title}»`]
    return []
  }).slice(-7).reverse()
  const com = content.tables.war.commission
  return (
    <div className="g-front">
      <header className="g-front-head">
        <p className="g-front-form">Действующая армия · полевой лист № {w.n}</p>
        <h2><span style={{ color: countryColor(own) }}>{own}</span> <small>против</small> <span style={{ color: countryColor(foe) }}>{foe}</span></h2>
        <p className="g-front-sub">{w.kind === 'мировая' ? 'Мировая война' : 'Война'}{allies.length ? ` · союзники: ${allies.join(', ')}` : ''} · {officer ? 'офицер' : 'рядовой'}{p.inst.foreign ? ' · доброволец на чужой войне' : ''} · {p.inst.turn === 0 ? 'только прибыл' : `на фронте ${p.inst.turn} ${p.inst.turn % 10 === 1 && p.inst.turn % 100 !== 11 ? 'ход' : [2, 3, 4].includes(p.inst.turn % 10) && ![12, 13, 14].includes(p.inst.turn % 100) ? 'хода' : 'ходов'}`}</p>
      </header>
      <FrontMap cell={cell} prev={prevCell(s, side, from)} own={own} foe={foe} seed={w.n} />
      <FrontTrack cell={cell} own={own} />
      <div className="g-front-status">
        <Bar label="Физ." value={p.phys} note={`комиссия на ${com}, гибель на ${content.tables.caps.death}`} />
        <Bar label="Псих." value={p.psy} note={`комиссия на ${com}`} />
        <p className="g-small">{tactic ? `Прошлый приказ: «${tactic}». ` : ''}{officer ? 'Офицер: строка «Офицер» в событиях, переброс d4 шагов, потери физ. на 1 меньше. ' : ''}Вещи на фронте не работают; связи, козыри и «Боевые друзья» — работают.</p>
      </div>
      {reports.length > 0 && (
        <div className="g-front-log">
          <h3>Донесения</h3>
          <ol>{reports.map((t, i) => <li key={i}>{capital(t)}</li>)}</ol>
        </div>
      )}
    </div>
  )
}

// ── Приказ на ход ───────────────────────────────────────────────────────

const ORDER_ICON: Record<string, ReactNode> = {
  'атака': <path d="M6 30 L26 10 M20 8 L28 8 L28 16 M8 18 L18 28" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" />,
  'держать': <g fill="currentColor"><rect x="4" y="20" width="12" height="7" rx="3" /><rect x="18" y="20" width="12" height="7" rx="3" /><rect x="11" y="12" width="12" height="7" rx="3" /></g>,
  'беречь': <path d="M5 22 C 5 12, 29 12, 29 22 L 32 24 L 2 24 Z M14 10 L20 10" fill="currentColor" stroke="currentColor" strokeWidth="1.5" />,
  'генштаб': <path d="M17 4 L20 13 L30 13 L22 19 L25 29 L17 23 L9 29 L12 19 L4 13 L14 13 Z" fill="currentColor" />,
}

/** Вопрос «Тактика?» на фронте — боевым приказом: схема, трек и три (четыре) приказа с печатью. */
export function FrontOrders({ s, req, onAnswer }: { s: GameState; req: Request; onAnswer: (id: string) => void }) {
  const { sel, done, choose, confirm } = useChoice(onAnswer)
  const p = s.players[req.player]
  const cell = frontCell(s, p)
  const w = s.war
  const side = p.inst?.side
  return (
    <div className="g-overlay g-overlay-form">
      <article className="g-form g-front-orders" key={req.n}>
        <p className="mk-form">Действующая армия · боевой приказ</p>
        {cell !== undefined && w && side !== undefined && (
          <>
            <FrontMap cell={cell} prev={prevCell(s, side, warStart(s))} own={s.world.countries[w.sides[side][0]].name} foe={s.world.countries[w.sides[1 - side][0]].name} seed={w.n} />
            <FrontTrack cell={cell} own={s.world.countries[w.sides[side][0]].name} />
          </>
        )}
        <h2 className="g-orders-h">Приказ на ход</h2>
        <div className="g-orders">
          {req.options.map((o) => (
            <button key={o.id} className={`g-order o-${o.id}` + (sel === o.id ? ' picked' : '') + (o.off ? ' off' : '')} disabled={!!o.off || done} onClick={() => choose(o.id)}>
              <svg viewBox="0 0 34 34" className="g-order-icon" aria-hidden>{ORDER_ICON[o.id] ?? ORDER_ICON['атака']}</svg>
              <b>{capital(glyphText(o.label))}</b>
              {o.note && <small>{glyphText(o.note)}</small>}
              {o.off && <em>{o.off}</em>}
              {done && sel === o.id && <span className="g-order-stamp">Принято</span>}
            </button>
          ))}
        </div>
        {sel && !done && <StampButton lines={['Принято']} onPress={confirm} label="Поставить печать: принять приказ" />}
      </article>
    </div>
  )
}


// ── Итог войны (режим «Фронт») ──────────────────────────────────────────

/** Как ушёл с фронта — словами, в роде героя (пол героя задан игрой). */
function fateText(fate: string, f: boolean): string {
  const a = (m: string, w: string) => (f ? w : m)
  const t: Record<string, string> = {
    'домой (победа)': `${a('вернулся', 'вернулась')} домой с победой`, 'домой (разгром)': `${a('вернулся', 'вернулась')} домой после разгрома`,
    'домой (мир)': `${a('вернулся', 'вернулась')} домой: заключён мир`, 'комиссия (физ.)': `${a('комиссован', 'комиссована')} по ранению`,
    'комиссия (псих.)': `${a('комиссован', 'комиссована')}: нервы`, 'демобилизация': `${a('демобилизован', 'демобилизована')} по возрасту`,
    'генштаб': `${a('отозван', 'отозвана')} с фронта «Другом в Генштабе»`, 'товарный вагон': `${a('ушёл', 'ушла')} с фронта «Товарным вагоном»`,
    'плен': `${a('попал', 'попала')} в плен`, 'трибунал': `${a('ушёл', 'ушла')} под трибунал`, 'психбольница': `${a('попал', 'попала')} в психбольницу`,
    'обмен пленными': `${a('вернулся', 'вернулась')} по обмену пленными`, 'погиб на войне': `${a('погиб', 'погибла')} на войне`,
  }
  return t[fate] ?? fate
}

/** Плашка «Итог войны»: исход, судьба героя, что было на фронте; дальше — посмотреть дело или в архив. */
export function WarResult({ s, onNew, onLook }: { s: GameState; onNew: () => void; onLook: () => void }) {
  const w = warSummary(s)
  const p = s.players[0]
  const stamp = w.result === 'победа' ? 'Победа' : w.result === 'поражение' ? 'Поражение' : 'Мир'
  return (
    <div className="g-overlay g-overlay-form">
      <article className="g-form g-war-result">
        <p className="mk-form">Действующая армия · итог войны</p>
        <h2><span style={{ color: countryColor(w.own) }}>{w.own}</span> <small>против</small> <span style={{ color: countryColor(w.foe) }}>{w.foe}</span></h2>
        <span className={`g-war-stamp r-${w.result}`}>{stamp}</span>
        {w.end && <p className="g-war-end">{capital(w.end)}</p>}
        {w.outcome.length > 0 && <ul className="g-war-outcome">{w.outcome.slice(0, 4).map((t, i) => <li key={i}>{capital(t)}</li>)}</ul>}
        <p className="g-war-fate">«{p.name.replace(/^№ \d+ /, '').replace(/[«»]/g, '')}» — {fateText(w.fate, p.sex === 'ж')}.</p>
        <table className="g-war-table">
          <tbody>
            <tr><td>Ходов на фронте</td><td>{w.turns}</td></tr>
            <tr><td>Дальше всего дошли</td><td>{signed(w.best)} «{cellTitle(w.best)}»</td></tr>
            <tr><td>Глубже всего отходили</td><td>{signed(w.worst)} «{cellTitle(w.worst)}»</td></tr>
            <tr><td>Приказы: в атаку / держать / беречь себя</td><td>{w.attacks} / {w.holds} / {w.saves}</td></tr>
            <tr><td>Награды</td><td>{w.awards}</td></tr>
            {w.blood && <tr><td>Отметка</td><td className="g-red">«Кровь на руках»</td></tr>}
            <tr><td>Здоровье</td><td>{w.alive ? `физ. ${w.phys > 0 ? '+' : ''}${w.phys}, псих. ${w.psy > 0 ? '+' : ''}${w.psy}` : '—'}</td></tr>
          </tbody>
        </table>
        <div className="g-war-actions">
          <button className="mk-main" onClick={onNew}>В архив</button>
          <button className="g-chip" onClick={onLook}>Посмотреть дело</button>
        </div>
      </article>
    </div>
  )
}
