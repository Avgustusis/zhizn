/**
 * Начало партии (этап 5б-1): бланк Бюро «Распоряжение о назначении». Позывной печатается машинкой — «Случайно» набирает
 * номер Бюро по букве (как ввод имени на бланке в Buckshot Roulette, ориентир Августа 29.11). Места за столом: человек или
 * ИИ (уровень, архетип), режим «Быль» или «Сказка», зерно — в «служебном». Подпись ставит штамп и начинает партию.
 * Сохранённая партия — папкой «Незакрытое дело» сверху (Август, 06.12: «в игре нет сохранения» — кнопку не было видно).
 */
import { useEffect, useRef, useState } from 'react'
import { ARCHETYPES, bureauName } from '../../engine/ai/persona.ts'
import { PRESETS, type Preset } from '../../engine/presets.ts'
import type { GameConfig, SeatConfig } from '../../engine/types.ts'
import { SEGMENTS } from '../../data/schema.ts'
import { artUrl, portraitOf } from './art.ts'
import { STARTERS } from './staff.ts'
import { splitName } from './content.ts'

/** Сводка сохранённой партии — для папки: кто за столом, режим, круг, год Счёта, когда сохранено. */
export interface SavedInfo { names: string[]; mode: string; round: number; rounds: number; year?: number; over?: boolean; at?: number }

/** Папка «Незакрытое дело»: сохранённая партия — продолжить или убрать (второе — с подтверждением). */
function OpenCase({ info, onResume, onDiscard }: { info: SavedInfo; onResume: () => void; onDiscard: () => void }) {
  const [sure, setSure] = useState(false)
  const when = info.at ? new Date(info.at).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : ''
  const who = info.names.map((n) => `«${splitName(n).call}»`).join(', ')
  return (
    <article className={'g-case' + (info.over ? ' over' : '')} aria-label={info.over ? 'закрытое дело' : 'незакрытое дело'}>
      <span className="g-case-stamp">Дело<br />не закрыто</span>
      {/* Партия окончена (Древность прожита), дело досмотрено — поверх «не закрыто» печать «Дело закрыто», внизу «Архив» (Август, 07.12). */}
      {info.over && <span className="g-case-stamp closed" aria-hidden>Дело<br />закрыто</span>}
      {info.over && <span className="g-case-archive" aria-hidden>Архив</span>}
      <p className="mk-form">Бюро переписи · {info.over ? 'дело закрыто' : 'незакрытое дело'}</p>
      <h2 className="g-case-who">{who || 'Партия'}</h2>
      <p className="g-case-meta">{[info.mode, info.rounds ? `круг ${Math.min(info.round, info.rounds)} из ${info.rounds}` : '', info.year ? `Сч. ${info.year}` : '', info.over ? 'партия окончена' : ''].filter(Boolean).join(' · ')}</p>
      {when && <p className="g-case-when">Сохранено {when}</p>}
      <div className="g-sign">
        <button className="mk-main" onClick={onResume}>{info.over ? 'Посмотреть дело' : 'Продолжить дело'}</button>
        <button className="g-chip ghost" onClick={() => (sure ? onDiscard() : setSure(true))}>{sure ? 'Точно убрать?' : 'Убрать в архив'}</button>
      </div>
    </article>
  )
}

const AI_LEVELS: [NonNullable<SeatConfig['ai']>, string][] = [['easy', 'Легко'], ['normal', 'Нормально'], ['hard', 'Сложно']]
const randomArchetype = () => ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)].id
const aiSeat = (): SeatConfig => ({ name: bureauName(), ai: 'normal', archetype: randomArchetype(), inspector: Math.random() < 0.5 ? 'ж' : 'м' })

export function Setup({ onStart, onResume, onDiscard, saved }: { onStart: (c: GameConfig) => void; onResume: () => void; onDiscard: () => void; saved?: SavedInfo }) {
  const [seats, setSeats] = useState<SeatConfig[]>(() => [{ name: '' }, aiSeat()])
  // «Война» (Август, 08.12) — «Быль» с режимом войны: детство и юность за минуту, в Молодости — повестка.
  const [mode, setMode] = useState<'dice' | 'tale' | 'war'>('dice')
  const start = mode === 'tale' ? 'tale' : 'dice'
  // Режим «Фронт» — один игрок и один из четырёх готовых героев (Август, 08.12).
  const [preset, setPreset] = useState<Preset>('призывник')
  const war = mode === 'war'
  // Течение жизни (Август, 13.12): «Насыщенная» — ход на D4, партия длиннее, событий больше; мировых ходов те же 10.
  const [rich, setRich] = useState(false)
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 100000))
  const [typing, setTyping] = useState<number | null>(null)
  const [signed, setSigned] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const setSeat = (i: number, patch: Partial<SeatConfig>) => setSeats((t) => t.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  /** Печатная машинка: позывной появляется по букве. */
  const typeName = (i: number, text = bureauName()) => {
    window.clearInterval(timer.current)
    setTyping(i)
    let k = 0
    setSeat(i, { name: '' })
    timer.current = window.setInterval(() => {
      k += 1
      setSeat(i, { name: text.slice(0, k) })
      if (k >= text.length) { window.clearInterval(timer.current); setTyping(null) }
    }, 38)
  }
  // Первый позывной набирается сам, как будто машинистка уже вставила бланк (чуть погодя — бланк сначала ложится на стол).
  useEffect(() => {
    const t = window.setTimeout(() => typeName(0), 300)
    return () => { window.clearTimeout(t); window.clearInterval(timer.current) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const humans = seats.filter((x) => !x.ai).length
  // «Кто вы?» — у каждого человека за столом выбран портрет служащего Бюро (14.12).
  const chosen = (war ? seats.slice(0, 1) : seats).every((x) => x.ai || x.inspector)
  const ready = chosen && (war ? !!seats[0]?.name.trim() && typing === null : humans > 0 && seats.every((x) => x.name.trim()) && typing === null)
  const sign = () => {
    if (!ready || signed) return
    setSigned(true)
    const config: GameConfig = war
      ? { span: 'one', start: 'dice', seed, seats: [{ name: seats[0].name.trim(), ...(seats[0].inspector ? { inspector: seats[0].inspector } : {}) }], scenario: 'война', preset }
      : { span: 'one', start, seed, seats: seats.map((x) => ({ ...x, name: x.name.trim() })), ...(rich ? { pace: 'насыщенная' as const } : {}) }
    window.setTimeout(() => onStart(config), 650)
  }

  return (
    <div className="g-setup">
      {saved && <OpenCase info={saved} onResume={onResume} onDiscard={onDiscard} />}
      <article className="g-form">
        <p className="mk-form">Бюро переписи · Распоряжение о назначении</p>
        <h1 className="g-form-title">Назначение инспекторов</h1>
        <p className="g-form-lead">Настоящим назначаются ведущие Летописи мира на эпоху. В документах служащего есть только табельный номер.</p>

        <h2 className="g-form-h">{war ? 'Позывной' : 'Места за столом'}</h2>
        <ol className={'g-seats' + (war ? ' g-seats-one' : '')}>
          {(war ? seats.slice(0, 1) : seats).map((t, i) => (
            <li key={i} className="g-seat">
              <div className="g-type-line">
                <span className={'g-typed' + (typing === i ? ' typing' : '')}>{t.name || <span className="g-typed-empty">позывной</span>}</span>
              </div>
              <div className="g-seat-row">
                <button className="g-chip" onClick={() => typeName(i)}>Случайно</button>
                <input className="g-seat-input" value={t.name} onChange={(ev) => setSeat(i, { name: ev.target.value })} aria-label="позывной вручную" placeholder="или вписать от руки" />
              </div>
              {!t.ai && (
                <div className="g-whoami" role="radiogroup" aria-label="Кто вы?">
                  <span className="g-whoami-q">Кто вы?</span>
                  {STARTERS.map((x) => (
                    <button key={x.sex} role="radio" aria-checked={t.inspector === x.sex} className={'g-whoami-pick' + (t.inspector === x.sex ? ' on' : '')} onClick={() => setSeat(i, { inspector: x.sex })}>
                      <img src={artUrl(x.img)} alt="" /><small>{x.title}</small>
                    </button>
                  ))}
                </div>
              )}
              {!war && <div className="g-seat-row">
                <select value={t.ai ?? ''} onChange={(ev) => setSeat(i, { ai: (ev.target.value || undefined) as SeatConfig['ai'], ...(ev.target.value && !t.archetype ? { archetype: randomArchetype() } : {}), ...(ev.target.value && !t.inspector ? { inspector: Math.random() < 0.5 ? 'ж' as const : 'м' as const } : {}) })}>
                  <option value="">Человек</option>
                  {AI_LEVELS.map(([id, label]) => <option key={id} value={id}>ИИ · {label}</option>)}
                </select>
                {t.ai && (
                  <select value={t.archetype ?? ''} onChange={(ev) => setSeat(i, { archetype: ev.target.value })}>
                    {ARCHETYPES.map((a) => <option key={a.id} value={a.id}>{a.name} — {a.meaning}</option>)}
                  </select>
                )}
                {!t.ai && start === 'tale' && (
                  <label className="g-small">Год рождения игрока <input type="number" value={t.born ?? ''} placeholder="—" onChange={(ev) => setSeat(i, { born: ev.target.value ? Number(ev.target.value) : undefined })} /></label>
                )}
                {seats.length > 1 && <button className="g-chip ghost" onClick={() => setSeats((x) => x.filter((_, j) => j !== i))} aria-label="убрать место">✕</button>}
              </div>}
            </li>
          ))}
        </ol>
        {!war && seats.length < 6 && (
          <div className="g-seat-row">
            <button className="g-chip" onClick={() => setSeats((x) => [...x, aiSeat()])}>+ Место ИИ</button>
            <button className="g-chip" onClick={() => { setSeats((x) => [...x, { name: '' }]); window.setTimeout(() => typeName(seats.length), 0) }}>+ Место человека</button>
          </div>
        )}
        {!war && humans === 0 && <p className="g-warn">Нужен хотя бы один человек за столом.</p>}
        {!chosen && <p className="g-warn">Каждому человеку за столом — ответить «Кто вы?»: портрет служащего Бюро на обложке дела.</p>}

        <h2 className="g-form-h">Порядок эпохи</h2>
        <div className="g-modes">
          <label className={mode === 'dice' ? 'on' : ''}><input type="radio" checked={mode === 'dice'} onChange={() => setMode('dice')} /> <b>Быль</b> · «Биография»<small>Мир и рождение — по кубикам.</small></label>
          <label className={mode === 'tale' ? 'on' : ''}><input type="radio" checked={mode === 'tale'} onChange={() => setMode('tale')} /> <b>Сказка</b> · «Легенда»<small>Мир собирают люди за столом по очереди, начиная с младшего; героя каждый собирает сам.</small></label>
          <label className={'g-mode-war' + (mode === 'war' ? ' on' : '')}><input type="radio" checked={mode === 'war'} onChange={() => { setMode('war'); if (seats[0]?.ai) setSeat(0, { ai: undefined }) }} /> <b>Фронт</b> · «Война»<small>Один игрок и готовый герой. Мир — пять строёв, среди них военная диктатура, госсоциализм, национализм и теократия (у них свои правила на фронте). Партия начинается с повестки и кончается с войной.</small></label>
          <label className="off"><input type="radio" disabled /> <b>Род</b> · «Родословная», «Сага»<small>Поколения — после интерфейса.</small></label>
        </div>

        {!war && (
          <>
            <h2 className="g-form-h">Течение жизни</h2>
            <div className="g-modes">
              <label className={!rich ? 'on' : ''}><input type="radio" checked={!rich} onChange={() => setRich(false)} /> <b>{mode === 'tale' ? 'Обычная Сказка' : 'Обычная Быль'}</b><small>Ход — D6. Партия — 50 кругов, мировой ход раз в 5 кругов.</small></label>
              <label className={rich ? 'on' : ''}><input type="radio" checked={rich} onChange={() => setRich(true)} /> <b>{mode === 'tale' ? 'Насыщенная Легенда' : 'Насыщенная Биография'}</b><small>Ход — D4: по полю медленнее, событий на треть больше. Партия длиннее — 70 кругов, мировой ход раз в 7 кругов: мировых ходов те же 10, мир меняется в том же темпе жизни.</small></label>
            </div>
          </>
        )}

        {war && (
          <>
            <h2 className="g-form-h">Кто идёт на фронт</h2>
            <div className="g-presets" role="radiogroup" aria-label="герой режима «Фронт»">
              {PRESETS.map((x) => {
                // Герои «Фронта» — взрослые в армейской форме, какой бы ни был класс (Август, 13.12).
                const art = portraitOf({ ...x, seg: SEGMENTS.indexOf(x.seg), cls: 'Армия' })
                return (
                  <button key={x.id} role="radio" aria-checked={preset === x.id} className={'g-preset' + (preset === x.id ? ' on' : '')} onClick={() => setPreset(x.id)}>
                    {art && <img src={artUrl(art)} alt="" />}
                    <span className="g-preset-text">
                      <b>{x.title}</b>
                      <small className="g-preset-meta">{x.rank} · {x.sex === 'м' ? 'мужчина' : 'женщина'}, {x.race.toLowerCase()} · {x.seg} · {x.cls}</small>
                      <span className="g-preset-legend">{x.legend}</span>
                      {x.items.length > 0 && <small className="g-preset-kit">{x.items.map((n) => `«${n}»`).join(', ')}</small>}
                    </span>
                  </button>
                )
              })}
            </div>
          </>
        )}

        <details className="g-service">
          <summary>Служебное</summary>
          <label className="g-small">Зерно партии <input type="number" value={seed} onChange={(ev) => setSeed(Number(ev.target.value) || 0)} /></label>
          <p className="g-small">Одно и то же зерно с теми же ответами даёт ту же партию: если что-то пошло не так, назови зерно.</p>
        </details>

        <div className="g-sign">
          <button className="mk-main" disabled={!ready} onClick={sign}>Подписать и начать</button>
          {signed && <span className="g-stamp-sign">Назначен</span>}
        </div>
      </article>
    </div>
  )
}
