/**
 * Начало партии (этап 5б-1): бланк Бюро «Распоряжение о назначении». Позывной печатается машинкой — «Случайно» набирает
 * номер Бюро по букве (как ввод имени на бланке в Buckshot Roulette, ориентир Августа 29.11). Места за столом: человек или
 * ИИ (уровень, архетип), режим «Быль» или «Сказка», зерно — в «служебном». Подпись ставит штамп и начинает партию.
 */
import { useEffect, useRef, useState } from 'react'
import { ARCHETYPES, bureauName } from '../../engine/ai/persona.ts'
import type { GameConfig, SeatConfig } from '../../engine/types.ts'

const AI_LEVELS: [NonNullable<SeatConfig['ai']>, string][] = [['easy', 'Легко'], ['normal', 'Нормально'], ['hard', 'Сложно']]
const randomArchetype = () => ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)].id
const aiSeat = (): SeatConfig => ({ name: bureauName(), ai: 'normal', archetype: randomArchetype() })

export function Setup({ onStart, onResume, canResume }: { onStart: (c: GameConfig) => void; onResume?: () => void; canResume: boolean }) {
  const [seats, setSeats] = useState<SeatConfig[]>(() => [{ name: '' }, aiSeat()])
  const [start, setStart] = useState<'dice' | 'tale'>('dice')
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
  const ready = humans > 0 && seats.every((x) => x.name.trim()) && typing === null
  const sign = () => {
    if (!ready || signed) return
    setSigned(true)
    window.setTimeout(() => onStart({ span: 'one', start, seed, seats: seats.map((x) => ({ ...x, name: x.name.trim() })) }), 650)
  }

  return (
    <div className="g-setup">
      <article className="g-form">
        <p className="mk-form">Бюро переписи · Распоряжение о назначении</p>
        <h1 className="g-form-title">Назначение инспекторов</h1>
        <p className="g-form-lead">Настоящим назначаются ведущие Летописи мира на эпоху. В документах служащего есть только табельный номер.</p>

        <h2 className="g-form-h">Места за столом</h2>
        <ol className="g-seats">
          {seats.map((t, i) => (
            <li key={i} className="g-seat">
              <div className="g-type-line">
                <span className={'g-typed' + (typing === i ? ' typing' : '')}>{t.name || <span className="g-typed-empty">позывной</span>}</span>
              </div>
              <div className="g-seat-row">
                <button className="g-chip" onClick={() => typeName(i)}>Случайно</button>
                <input className="g-seat-input" value={t.name} onChange={(ev) => setSeat(i, { name: ev.target.value })} aria-label="позывной вручную" placeholder="или вписать от руки" />
              </div>
              <div className="g-seat-row">
                <select value={t.ai ?? ''} onChange={(ev) => setSeat(i, { ai: (ev.target.value || undefined) as SeatConfig['ai'], ...(ev.target.value && !t.archetype ? { archetype: randomArchetype() } : {}) })}>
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
              </div>
            </li>
          ))}
        </ol>
        {seats.length < 6 && (
          <div className="g-seat-row">
            <button className="g-chip" onClick={() => setSeats((x) => [...x, aiSeat()])}>+ Место ИИ</button>
            <button className="g-chip" onClick={() => { setSeats((x) => [...x, { name: '' }]); window.setTimeout(() => typeName(seats.length), 0) }}>+ Место человека</button>
          </div>
        )}
        {humans === 0 && <p className="g-warn">Нужен хотя бы один человек за столом.</p>}

        <h2 className="g-form-h">Порядок эпохи</h2>
        <div className="g-modes">
          <label className={start === 'dice' ? 'on' : ''}><input type="radio" checked={start === 'dice'} onChange={() => setStart('dice')} /> <b>Быль</b> · «Биография»<small>Мир и рождение — по кубикам.</small></label>
          <label className={start === 'tale' ? 'on' : ''}><input type="radio" checked={start === 'tale'} onChange={() => setStart('tale')} /> <b>Сказка</b> · «Легенда»<small>Мир собирают люди за столом по очереди, начиная с младшего; героя каждый собирает сам.</small></label>
          <label className="off"><input type="radio" disabled /> <b>Род</b> · «Родословная», «Сага»<small>Поколения — после интерфейса.</small></label>
        </div>

        <details className="g-service">
          <summary>Служебное</summary>
          <label className="g-small">Зерно партии <input type="number" value={seed} onChange={(ev) => setSeed(Number(ev.target.value) || 0)} /></label>
          <p className="g-small">Одно и то же зерно с теми же ответами даёт ту же партию: если что-то пошло не так, назови зерно.</p>
        </details>

        <div className="g-sign">
          <button className="mk-main" disabled={!ready} onClick={sign}>Подписать и начать</button>
          {canResume && onResume && <button className="g-chip" onClick={onResume}>Продолжить дело</button>}
          {signed && <span className="g-stamp-sign">Назначен</span>}
        </div>
      </article>
    </div>
  )
}
