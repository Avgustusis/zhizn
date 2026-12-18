/**
 * Стол Генерального инспектора (этап 5б-2): мировые часы, личное дело (Дело, Предметы, Паспорт, Смысл, Мир, Журнал, Бюро),
 * заведение личного дела при рождении (радио «Общая волна» — Radio.tsx). Вид — макет 5а (src/ui/mock), данные — состояние движка.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CHAR_AXES, CULTURE_AXES, SEGMENTS, STATS } from '../../data/schema.ts'
import type { Item } from '../../data/schema.ts'
import { effStat, profileOf } from '../../engine/cond.ts'
import type { Engine } from '../../engine/engine.ts'
import { meaningOf, meaningStatus } from '../../engine/meaning.ts'
import type { GameState, Held, LogEvent, Player } from '../../engine/types.ts'
import { describe } from '../log.ts'
import { Rich } from '../Rich.tsx'
import { glyphText } from '../text.ts'
import { artUrl, countryColor, countryShort, itemLook, portraitOf, stampLines, type DocKind } from './art.ts'
import { staffOf } from './staff.ts'
import { lastMove } from './beats.ts'
import { content, signed, splitName, yearOf } from './content.ts'
import { roundsPerWorldTurnOf, totalRounds } from '../../engine/pace.ts'
import { Bureau } from './Bureau.tsx'
import { Paper } from './Paper.tsx'
import { Passport } from './Passport.tsx'
import { DieChip } from './Sheets.tsx'
import { FrontSheet } from './Front.tsx'
import { sfx } from './sfx.ts'
import { frontCell } from './tray.ts'
import './tabs.css'

const caps = content.tables.caps
const hasP = (ev: LogEvent): ev is Extract<LogEvent, { p: number }> => 'p' in ev && typeof ev.p === 'number'

/** Мировые часы: год Счёта, круг, мировой ход, стабильность стран (своя подчёркнута), война. */
export function Clock({ s, mine, year }: { s: GameState; mine?: number; year?: number }) {
  const rounds = totalRounds(content.tables, s.config)
  const turns = Math.max(1, Math.round(rounds / roundsPerWorldTurnOf(content.tables, s.config)))
  const war = s.war && s.war.over === undefined ? s.war : undefined
  const names = (ids: number[]) => ids.map((id) => s.world.countries[id]?.name).join(', ')
  return (
    <header className="mk-clock">
      <div className="mk-clock-time"><span title="Год Счёта: 312 + возраст героя">Сч. {year ?? content.tables.age.year}</span><span>Круг {Math.min(s.round + 1, rounds)} / {rounds}</span><span>МХ {s.worldTurns} / {turns}</span></div>
      <div className="mk-clock-track" style={{ gridTemplateColumns: `repeat(${turns}, 1fr)` }}>{Array.from({ length: turns }, (_, i) => <i key={i} className={i < s.worldTurns ? 'past' : i === s.worldTurns ? 'now' : ''} />)}</div>
      <div className="mk-stab">
        {s.world.countries.map((c) => (
          <span key={c.id} className={c.id === mine ? 'mine' : ''} title={`${c.name}: ${c.ideology}, стабильность ${c.stability}`}>
            <b style={{ background: countryColor(c.name) }}>{c.stability}</b>{countryShort(c.name)}
          </span>
        ))}
      </div>
      {war && <p className="g-war">⚔ {war.kind === 'мировая' ? 'Мировая война' : 'Война'}: {names(war.sides[0])} против {names(war.sides[1])}</p>}
    </header>
  )
}

/** Круг параметра: мало — красный, много — синий (штемпельная синяя — антипод красной, Август 04.12), иначе чёрный. */
function Dial({ label, value, min, max, warn, good }: { label: string; value: number; min: number; max: number; warn?: boolean; good?: boolean }) {
  const share = Math.max(0, Math.min(1, (value - min) / (max - min)))
  return (
    <div className={'mk-dial' + (warn ? ' warn' : good ? ' good' : '')}>
      <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" className="track" /><circle cx="20" cy="20" r="16" className="fill" strokeDasharray={`${share * 100.5} 100.5`} transform="rotate(-90 20 20)" /></svg>
      <b>{label === 'Счастье' ? value : signed(value)}</b>
      <small>{label}</small>
    </div>
  )
}

/** Шкала семьи −3…+3: квадратики, как на планшете; −3 — красным, +3 — синим, у нуля меняется только рамка. */
export function Scale({ label, value }: { label: string; value: number }) {
  const tone = value <= -3 ? ' lo' : value >= 3 ? ' hi' : ''
  return (
    <span className={'g-scale' + tone} title={`${label} ${signed(value)}`}>
      <small>{label}</small>
      <span>{[-3, -2, -1, 0, 1, 2, 3].map((v) => <i key={v} className={(v === 0 ? 'zero ' : '') + (value !== 0 && Math.sign(v) === Math.sign(value) && Math.abs(v) <= Math.abs(value) ? 'on' : '')} />)}</span>
      <b>{signed(value)}</b>
    </span>
  )
}

/**
 * Характеристики полными словами: 4 и меньше — красным, 5–8 — чёрным, 9 и больше — синим (Август, 04.12).
 * Красота в событиях (канон страны, болезненный вид) иная, чем в Деле, — мелко под числом: «в событиях 6».
 */
export function Stats({ p, beauty }: { p: Player; beauty?: number }) {
  return (
    <div className="mk-stats g-stats">
      {STATS.map((st) => {
        const v = p.stats[st]
        const ev = st === 'Красота' && beauty !== undefined && beauty !== v ? beauty : undefined
        return (
          <span key={st} className={p.predisp === st ? 'g-pre' : ''} title={ev !== undefined ? `${st}: ${v}; в событиях этой страны — ${ev} (канон красоты, здоровье)` : p.predisp === st ? `${st}: предрасположенность` : st}>
            <small>{st}</small><b className={v <= 4 ? 'lo' : v >= 9 ? 'hi' : ''}>{v}</b>
            {ev !== undefined && <em className="g-stat-ev">в событиях {ev}</em>}
            {p.predisp === st && <i className="g-pre-mark" aria-label="предрасположенность">*</i>}
          </span>
        )
      })}
    </div>
  )
}

/** Печать в две строки (стигма, статус): квадратнее, чем длинная лента. */
export function Stamp({ text, kind, big, title }: { text: string; kind: 'stigma' | 'status'; big?: boolean; title?: string }) {
  const lines = stampLines(text)
  const len = Math.max(...lines.map((l) => l.length))
  return (
    <span className={(kind === 'stigma' ? 'mk-stigma' : 'mk-status') + ' g-stamp' + (big ? ' big' : '') + (lines.length > 1 ? ' two' : '')} style={{ ['--len' as string]: len }} title={title}>
      {lines.map((l, i) => <span key={i}>{l}</span>)}
    </span>
  )
}

const poles = (vals: number[], axes: readonly (readonly [string, string])[]) =>
  [2, 1].flatMap((lvl) => axes.flatMap(([a, b], i) => (Math.abs(vals[i]) === lvl ? [`${vals[i] < 0 ? a : b}${lvl === 2 ? ' (сильно)' : ''}`] : [])))

type Tab = 'фронт' | 'дело' | 'журнал' | 'предметы' | 'паспорт' | 'смысл' | 'мир' | 'бюро'
/**
 * Вкладки: свои листы дела, газета «Мир», журнал, шкаф «Бюро». Август 04.12: «Мир» — правее «Смысла»; 06.12: «Журнал» —
 * правее «Мира» (открывают реже; 08.12 — кусочек журнала с лицевой стороны «Дела» убран).
 */
const TABS: [Tab, string][] = [['дело', 'Дело'], ['предметы', 'Предметы'], ['паспорт', 'Паспорт'], ['смысл', 'Смысл'], ['мир', 'Мир'], ['журнал', 'Журнал'], ['бюро', 'Бюро']]
/** Вкладки со своей бумагой: газета, паспортная книжка, шкаф. Шапка формы Ж-1 у них не нужна. */
const OWN_PAPER: Partial<Record<Tab, string>> = { 'фронт': 'g-sheet-front', 'паспорт': 'g-sheet-pass', 'мир': 'g-sheet-news', 'бюро': 'g-sheet-bureau' }

/** Личное дело (форма Ж-1). own — дело того, кто сейчас держит телефон: только ему видна вкладка «Смысл». */
export function Dossier({ e, p, own }: { e: Engine; p: Player; own: boolean }) {
  // На фронте первой идёт вкладка «Фронт» (08.12) и открывается сама, когда солдат туда попадает.
  const onFront = frontCell(e.state, p) !== undefined
  const [tab, setTab] = useState<Tab>(onFront ? 'фронт' : 'дело')
  const [wasFront, setWasFront] = useState(onFront)
  if (onFront !== wasFront) { setWasFront(onFront); if (onFront) setTab('фронт') }
  const strip = useRef<HTMLDivElement | null>(null)
  const sheet = useRef<HTMLDivElement | null>(null)
  const name = splitName(p.name)
  const stamp = !p.alive ? ['Дело', 'закрыто'] : p.finished ? ['Финал', 'пройден'] : ['Дело', 'открыто']
  const tabs: [Tab, string][] = [...(onFront ? [['фронт', 'Фронт ★'] as [Tab, string]] : []), ...TABS.filter(([id]) => own || id !== 'смысл')]
  const shown = tabs.some(([id]) => id === tab) ? tab : 'дело'
  // Вкладок больше, чем влезает в телефон: выбранная прокручивается в полосе на виду, лист — к началу.
  useEffect(() => {
    strip.current?.querySelector('.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    sheet.current?.scrollTo?.({ top: 0 })
  }, [shown])
  const paper = OWN_PAPER[shown]
  return (
    <section className="mk-folder">
      <div className="mk-tabs g-tabs" ref={strip} role="tablist">{tabs.map(([id, label]) => <button key={id} role="tab" aria-selected={shown === id} className={shown === id ? 'on' : ''} onClick={() => { if (id !== shown) sfx('tab'); setTab(id) }}>{label}</button>)}</div>
      <div className={'mk-sheet' + (paper ? ` ${paper}` : '')} ref={sheet}>
        {!paper && (
          <>
            <div className="mk-sheet-head">
              <span className="mk-form">Бюро переписи · форма Ж-1</span>
              <span className={'mk-stamp-open' + (!p.alive ? ' g-ink' : '')}>{stamp[0]}<br />{stamp[1]}</span>
            </div>
            {name.no && <h1 className="mk-no">№ {name.no}</h1>}
            <p className="mk-call">«{name.call}»</p>
          </>
        )}
        {shown === 'фронт' && <FrontSheet s={e.state} p={p} />}
        {shown === 'дело' && <Front e={e} p={p} />}
        {shown === 'журнал' && <Journal s={e.state} p={p} all />}
        {shown === 'предметы' && <Items p={p} />}
        {shown === 'паспорт' && <Passport e={e} p={p} />}
        {shown === 'смысл' && own && <Meaning e={e} p={p} />}
        {shown === 'мир' && <Paper s={e.state} country={p.country} seat={p.seat} year={yearOf(p)} />}
        {shown === 'бюро' && <Bureau staff={own ? staffOf(e.state, p.seat) : undefined} />}
      </div>
    </section>
  )
}

function Front({ e, p }: { e: Engine; p: Player }) {
  const s = e.state
  const c = s.world.countries[p.country]
  const seg = content.board.segments[p.seg]
  const cell = seg?.cells[p.cell]
  // Клетки «Класс» добавлены сверх тридцати и без номера: «из 30» считает только номерные.
  const cells = seg?.cells.filter((x) => x.n).length ?? 30
  const where = cell?.n ? `клетка ${cell.n} из ${cells}` : `клетка «${cell?.type === 'класс' ? 'Класс' : cell?.type ?? '—'}»`
  const cult = poles(profileOf(e.g, p), CULTURE_AXES)
  const chars = poles(p.character, CHAR_AXES)
  const statuses = p.items.filter((h) => content.items.find((x) => x.name === h.name)?.kind === 'статус')
  const stigmas = p.items.filter((h) => content.items.find((x) => x.name === h.name)?.kind === 'стигма')
  const vozmMax = p.cls === 'Олигархи' ? caps.vozmOligarch : caps.vozm
  // Срыв: до конца отрезка рынок закрыт, кроме лечения, — печатью рядом со званиями и долгом (Август, 06.12).
  const broke = !!p.rules['срыв']
  const inst = p.inst ? (p.inst.kind === 'фронт' ? `на «Фронте»${p.inst.foreign ? ' (доброволец)' : ''}` : p.inst.kind) : ''
  const portrait = portraitOf(p)
  return (
    <>
      <div className="mk-id">
        <figure className="mk-photo">{portrait && <img src={artUrl(portrait)} alt={p.race} />}<span className="mk-clip" /></figure>
        <dl>
          <dt>Пол</dt><dd>{p.sex === 'м' ? 'Мужчина' : 'Женщина'}</dd>
          <dt>Раса</dt><dd>{p.race}</dd>
          <dt>Культура</dt><dd>{p.culture}{p.culture2 ? ` и ${p.culture2}` : ''}</dd>
          <dt>Страна</dt><dd>{c?.name} · <i>{c?.ideology}</i></dd>
          <dt>Гражданство</dt><dd>{p.citizenship.map((id) => s.world.countries[id]?.name).join(', ') || <span className="g-red">нет</span>}</dd>
          <dt>Класс</dt><dd>{p.cls}{p.familyCls !== p.cls ? <span className="g-muted"> · семья: {p.familyCls}</span> : null}</dd>
          <dt>Отрезок</dt><dd>{SEGMENTS[p.seg]}, {where}<span className="mk-progress"><i style={{ width: `${Math.min(100, ((p.cell + 1) / (seg?.cells.length ?? 30)) * 100)}%` }} /></span></dd>
        </dl>
      </div>
      {(inst || !p.alive) && <p className="g-status-line">{!p.alive ? `Умер: ${p.death?.cause}, ${p.death?.seg}` : `Сейчас: ${inst}`}</p>}
      <div className="mk-dials">
        <Dial label="Физ." value={p.phys} min={caps.death} max={caps.health} warn={p.phys <= -5} good={p.phys >= caps.health / 2} />
        <Dial label="Псих." value={p.psy} min={caps.death} max={caps.health} warn={p.psy <= -5} good={p.psy >= caps.health / 2} />
        <Dial label="Возм." value={p.vozm} min={caps.bondage} max={vozmMax} warn={p.vozm < 0} good={p.vozm >= vozmMax / 2} />
        <Dial label="Счастье" value={p.happiness} min={0} max={10} />
      </div>
      <Stats p={p} beauty={effStat(e.g, p, 'Красота')} />
      <div className="g-family">
        <Scale label="Сплочённость" value={p.coh} /><Scale label="Финансы" value={p.fin} /><Scale label="Положение" value={p.pos} />
      </div>
      {/* Анкета (Август, 08.12: вместо кусочка журнала — поработать над видом после «Положения»). */}
      <div className="g-traits">
        <div className="g-trait"><small>Культура</small><span>{cult.length ? cult.map((x) => <i key={x} className="g-pole">{x}</i>) : <em>ровная</em>}</span></div>
        <div className="g-trait"><small>Характер</small><span>{chars.length ? chars.map((x) => <i key={x} className="g-pole">{x}</i>) : <em>ровный</em>}</span></div>
        <div className="g-trait"><small>Стаж</small><span className="g-stazh"><Tally n={p.stazh} /><b>{p.stazh}</b></span></div>
      </div>
      {(statuses.length > 0 || stigmas.length > 0 || broke) && (
        <div className="mk-marks">
          {statuses.map((h) => <Stamp key={h.uid} text={h.name} kind="status" />)}
          {stigmas.map((h) => <Stamp key={h.uid} text={h.name} kind="stigma" />)}
          {broke && <Stamp text="Срыв" kind="stigma" title="Срыв: до конца отрезка открыты только больница, психолог, семья и Дом культуры" />}
        </div>
      )}
    </>
  )
}

/** Стаж палочками, по пять с перечёркиванием, как отметки в табеле (до 30; дальше — только число). */
function Tally({ n }: { n: number }) {
  const shown = Math.min(Math.max(0, n), 30)
  const groups = Array.from({ length: Math.ceil(shown / 5) }, (_, g) => Math.min(5, shown - g * 5))
  return (
    <span className="g-tally" aria-hidden>
      {groups.map((k, g) => (
        <svg key={g} viewBox="0 0 22 14" width="22" height="14">
          {Array.from({ length: Math.min(k, 4) }, (_, i) => <line key={i} x1={3 + i * 4.5} y1="1.5" x2={3 + i * 4.5} y2="12.5" />)}
          {k === 5 && <line x1="0.5" y1="11" x2="19.5" y2="3" />}
        </svg>
      ))}
    </span>
  )
}

/** Журнал жизни: свои строки, колонкой целиком (вкладка «Журнал»; с лицевой стороны убран — Август, 08.12). */
export function Journal({ s, p, all }: { s: GameState; p: Player; all?: boolean }) {
  const end = useRef<HTMLDivElement | null>(null)
  const rows: { i: number; ev: LogEvent }[] = []
  s.log.forEach((ev, i) => { if (hasP(ev) && ev.p === p.seat && ev.t !== 'пропуск') rows.push({ i, ev }) })
  const shown = all ? rows.slice(-160) : rows.filter((r) => r.ev.t !== 'бросок' && r.ev.t !== 'ход').slice(-3)
  useEffect(() => { if (all) end.current?.scrollIntoView({ block: 'nearest' }) }, [all, rows.length])
  return (
    <div className={'mk-journal' + (all ? ' g-journal-all' : '')}>
      <h3>Журнал жизни</h3>
      {shown.map(({ i, ev }) => {
        if (ev.t === 'ход') return <p key={i} className="g-j-head">Круг {ev.round}</p>
        if (ev.t === 'бросок') return <p key={i} className="g-j-quiet"><DieChip die={ev.die} value={ev.value} /> {ev.why}</p>
        const d = describe(ev, s)
        return <p key={i} className={d.kind === 'loud' ? 'g-j-loud' : ''}><Rich text={d.text.replace(/^./, (ch) => ch.toUpperCase())} /></p>
      })}
      {all && shown.length === 0 && <p className="mk-muted">Пока пусто.</p>}
      <div ref={end} />
    </div>
  )
}

const KIND_ORDER: [string, (it: Item | undefined) => boolean][] = [
  ['Связи', (it) => it?.kind === 'связь'], ['Знакомые', (it) => it?.kind === 'знакомый'], ['Статусы', (it) => it?.kind === 'статус'],
  ['Козыри', (it) => it?.kind === 'козырь' && it.deck === 'каталог'], ['Верхи', (it) => it?.deck === 'Верхи'], ['Дно', (it) => it?.deck === 'Дно'],
  ['Вещи', (it) => it?.kind === 'вещь'], ['Своё дело', (it) => it?.kind === 'дело'], ['Стигмы', (it) => it?.kind === 'стигма'],
]

/** Строки носителя сведений («Верхи», «Дно»): факс, записка у телефона, морзянка, шифр, визитка. */
function docLines(item: Item | undefined, kind: DocKind, name: string, year: number): string[] {
  const flavor = item?.src['На карте'] ?? ''
  const effect = Object.entries(item?.src ?? {}).filter(([k]) => k !== 'На карте').map(([, v]) => v)[0] ?? ''
  switch (kind) {
    case 'fax': return [`Факс · Сч. ${year} · 03:14`, name.toUpperCase(), effect]
    case 'phone': return [flavor || name, effect]
    case 'morse': return ['·−· −−− ··· ·· ·−', `Расшифровка: ${flavor || name}`]
    case 'cipher': return ['41 07 93 22 58 · 16 80 35 74 09', `Ключ: «${name}»`, effect]
    case 'card': return [name, effect]
  }
}

function Items({ p }: { p: Player }) {
  const groups = KIND_ORDER.map(([title, pred]) => ({ title, list: p.items.filter((h) => pred(content.items.find((x) => x.name === h.name))) })).filter((g) => g.list.length)
  if (!groups.length) return <p className="mk-muted">Предметов пока нет.</p>
  return (
    <div className="g-items">
      {groups.map((g) => (
        <section key={g.title}>
          <h3 className="g-items-h">{g.title}</h3>
          <div className="mk-items">{g.list.map((h) => <ItemTile key={h.uid} h={h} year={yearOf(p)} />)}</div>
        </section>
      ))}
    </div>
  )
}

export function ItemTile({ h, year = content.tables.age.year }: { h: Held; year?: number }) {
  const item = content.items.find((x) => x.name === h.name)
  const look = itemLook(content.items, h.name, { spouse: !!h.spouse, grown: !!h.grown })
  const caption = `${h.name}${h.spouse ? ' · Супруг(а)' : ''}${h.grown ? ' · выросло' : ''}`
  const details = Object.entries(item?.src ?? {}).filter(([k]) => k !== 'На карте')
  let body: ReactNode
  if ('img' in look) body = <figure><img src={artUrl(look.img)} alt={h.name} /><figcaption>{caption}</figcaption></figure>
  else if ('doc' in look) body = <figure className={`mk-doc mk-doc-${look.doc}`}><div className="mk-doc-body">{docLines(item, look.doc, h.name, year).map((l, i) => <p key={i}>{glyphText(l)}</p>)}</div><figcaption>{caption}</figcaption></figure>
  else if ('stamp' in look) body = <div className="mk-stigma-box"><Stamp text={h.name} kind="stigma" big /></div>
  else body = <div className="g-item-plain">{caption}</div>
  return (
    <div className="mk-item">
      {body}
      {details.length > 0 && (
        <details className="g-item-more"><summary>Что даёт</summary>{details.map(([k, v]) => <p key={k}><b>{k}:</b> <Rich text={v} /></p>)}</details>
      )}
    </div>
  )
}

function Meaning({ e, p }: { e: Engine; p: Player }) {
  const m = meaningOf(e.g, p)
  if (!m) return (
    <div className="mk-meaning">
      <p className="mk-secret">Видно<br />только тебе</p>
      <h2>Смысл не найден</h2>
      <p className="mk-muted">Смысл ищут броском на входе в отрезки (и при рождении); без смысла жизнь идёт «как у людей» — в архиве такие папки помечены словом «Серость».</p>
    </div>
  )
  const conds = meaningStatus(e.g, p)
  const verdict = p.meaning?.verdict ? (p.meaning.verdict > 0 ? 'Культура одобряет' : 'Культура осуждает') : 'Культура не судит'
  return (
    <div className="mk-meaning">
      <p className="mk-secret">Видно<br />только тебе</p>
      <h2>{m.title}</h2>
      <p className="mk-muted">{verdict} · счастье {p.happiness} из 10</p>
      <ul>{conds.map((k, i) => <li key={i} className={k.met ? 'met' : ''}><span>{k.met ? '✓' : '·'}</span>{k.text}<small>{k.kind} · {k.points}</small></li>)}</ul>
    </div>
  )
}

/** Строка последнего хода над радио: «Ход: [D6 4] → Детство, клетка 7 · возраст». */
export function MoveStrip({ s, p }: { s: GameState; p: Player }) {
  const m = lastMove(s.log, p.seat)
  if (!m || m.die === undefined || !m.seg) return null
  return <p className="g-move">Ход: <DieChip die={6} value={m.die} /> → {m.seg}{m.n ? `, клетка ${m.n}` : ''}{m.type ? ` · ${m.type}` : ''}</p>
}

/**
 * Заведение личного дела (форма Ж-1): снимок семьи на день рождения героя — один раз в начале партии. До 15.12 звалось
 * «Метрикой М-3»; в книге «Метрика» — бланк на ребёнка, а герой при рождении получает Личное дело Ж-1 (соавтор, 15.12).
 */
export function Metrika({ e, p, onAccept }: { e: Engine; p: Player; onAccept: () => void }) {
  const s = e.state
  const c = s.world.countries[p.birthCountry]
  const name = splitName(p.name)
  const firstTurn = s.log.findIndex((ev) => ev.t === 'ход')
  const birthLog = s.log.slice(0, firstTurn < 0 ? s.log.length : firstTurn)
  const search = birthLog.find((ev): ev is Extract<LogEvent, { t: 'проверка' }> => ev.t === 'проверка' && ev.p === p.seat && ev.what === 'поиск смысла')
  const m = meaningOf(e.g, p)
  const portrait = portraitOf(p)
  return (
    <div className="g-setup">
      <article className="g-form g-metrika">
        <div className="mk-sheet-head">
          <span className="mk-form">Бюро переписи · форма Ж-1</span>
          <span className="mk-stamp-open">Дело<br />заведено</span>
        </div>
        <h1 className="g-form-title">Личное дело</h1>
        {name.no && <p className="mk-no">№ {name.no}</p>}
        <p className="mk-call">«{name.call}»</p>
        <div className="mk-id">
          <figure className="mk-photo">{portrait && <img src={artUrl(portrait)} alt={p.race} />}<span className="mk-clip" /></figure>
          <dl>
            <dt>{p.sex === 'м' ? 'Родился' : 'Родилась'}</dt><dd>{p.sex === 'м' ? 'мальчик' : 'девочка'}</dd>
            <dt>Раса</dt><dd>{p.race}</dd>
            <dt>Культура</dt><dd>{p.culture}</dd>
            <dt>Страна</dt><dd>{c?.name}</dd>
            <dt>Строй</dt><dd>{c?.ideology} · {glyphText(c?.pos ?? '')}</dd>
            <dt>Семья</dt><dd>{p.familyCls}</dd>
          </dl>
        </div>
        <div className="g-family">
          <Scale label="Сплочённость" value={p.coh} /><Scale label="Финансы" value={p.fin} /><Scale label="Положение" value={p.pos} />
        </div>
        <Stats p={p} />
        <p className="g-line"><small>Предрасп.</small>{p.predisp}</p>
        <p className="g-line"><small>При рождении</small>{p.items.map((h) => h.name).join(', ') || 'ничего'}</p>
        <p className="g-line"><small>Смысл</small>{m ? `«${m.title}»` : search ? `поиск: ${search.kept + search.mod} из ${search.dc} — не найден` : 'не найден'}</p>
        {p.items.length > 0 && <div className="mk-items g-metrika-items">{p.items.map((h) => <ItemTile key={h.uid} h={h} />)}</div>}
        <div className="g-sign"><button className="mk-main" onClick={onAccept}>Принять дело</button></div>
      </article>
    </div>
  )
}
