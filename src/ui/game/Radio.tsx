/**
 * Радио «Общая волна» на столе (этап 5в-4): станция строя страны, сводка Бюро бегущей строкой, кнопка питания;
 * тап по радио — шкала настройки со всеми станциями и правилом режима. Выбор станции у каждого места свой
 * и помнится до новой партии. Музыка — когда у станции есть записи (src/assets/radio, см. docs/RADIO.md).
 */
import { useEffect, useMemo, useState } from 'react'
import type { GameState, Player } from '../../engine/types.ts'
import { bulletin, dialAt, jammedNews, msToHour, nextTrack, notePlayed, tracksOf, tuned, tunerOf, type DialRow, type Station, type Track, type Tuner } from './radio.ts'
import { wires } from './world.ts'
import './radio.css'

// ── Выбор станции: у каждого места свой, до новой партии ───────────────

interface Knob { code?: string; off?: boolean }
const KEY = 'zhizn.radio.v1'

function loadKnobs(seed: number): Record<number, Knob> {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { seed: number; seats: Record<number, Knob> } | null
    return x?.seed === seed ? x.seats : {}
  } catch { return {} }
}

function useKnob(seed: number, seat: number): [Knob, (k: Knob) => void] {
  const [all, setAll] = useState(() => loadKnobs(seed))
  const set = (k: Knob) => {
    const next = { ...all, [seat]: k }
    setAll(next)
    try { localStorage.setItem(KEY, JSON.stringify({ seed, seats: next })) } catch { /* без памяти — не беда */ }
  }
  return [all[seat] ?? {}, set]
}

// ── Музыка ─────────────────────────────────────────────────────────────

/**
 * Динамик: один на телефон, живёт вне React (звук — внешняя система). Играет станцию по кругу, на «Всё спокойно» —
 * гимн в начале часа. Первый запуск — только из нажатия: так требуют браузеры телефонов.
 */
const speaker = {
  el: undefined as HTMLAudioElement | undefined,
  st: undefined as Station | undefined,
  list: [] as Track[],
  hour: undefined as number | undefined,
  /** «Всё спокойно» с одним гимном: ждём следующего часа. */
  wait: undefined as ReturnType<typeof setTimeout> | undefined,
  onTrack: undefined as ((t: Track | undefined) => void) | undefined,
  onFail: undefined as (() => void) | undefined,
  tune(st: Station, list: Track[]): void {
    if (this.st?.code === st.code && this.list === list) return
    this.st = st
    this.list = list
    this.hour = undefined
    this.play()
  },
  play(last?: string): void {
    const st = this.st
    clearTimeout(this.wait)
    if (!st) return
    const now = new Date()
    const t = nextTrack(st, this.list, last, now, this.hour)
    if (!t && st.code === 'police' && this.list.length) {
      // Записан только гимн: между часами эфир молчит, в начале часа гимн звучит снова.
      this.onTrack?.(undefined)
      this.wait = setTimeout(() => this.play(last), msToHour(now) + 500)
      return
    }
    if (!t) { this.stop(); return }
    if (st.code === 'police' && t.n === 1) this.hour = now.getHours()
    const el = (this.el ??= new Audio())
    el.src = t.url
    el.onended = () => this.play(t.id)
    notePlayed(t)
    el.play().catch(() => { this.stop(); this.onFail?.() })
    this.onTrack?.(t)
  },
  stop(): void {
    clearTimeout(this.wait)
    this.el?.pause()
    this.st = undefined
    this.onTrack?.(undefined)
  },
}

function useMusic(st: Station | undefined) {
  const list = useMemo(() => (st ? tracksOf(st) : []), [st])
  const [on, setOn] = useState(false)
  const [track, setTrack] = useState<Track>()
  useEffect(() => {
    speaker.onTrack = setTrack
    speaker.onFail = () => setOn(false)
    return () => { speaker.stop(); speaker.onTrack = undefined; speaker.onFail = undefined }
  }, [])
  // Станция сменилась на ходу (другое место, переворот, переезд) или радио выключили — динамик следом.
  useEffect(() => {
    if (on && st && list.length) speaker.tune(st, list)
    else speaker.stop()
  }, [on, st, list])
  const toggle = () => {
    if (on) { setOn(false); speaker.stop(); return }
    if (!st) return
    setOn(true)
    speaker.tune(st, list) // прямо в нажатии
  }
  return { has: list.length > 0, on, toggle, track }
}

// ── Шкала настройки ────────────────────────────────────────────────────

const at = (st: Station) => `${(dialAt(st) * 100).toFixed(1)}%`
const MARKS = [88, 92, 96, 100, 104, 108]

function airText(r: DialRow, tale: boolean): string {
  if (r.air === 'дома') return 'твоя страна'
  if (r.air === 'нет в мире') return 'такого строя нет в мире'
  if (r.air === 'глушат') return 'глушат'
  return r.where.length ? r.where.join(', ') : tale ? 'в эфире' : ''
}

function Dial({ t, st, off, tale, track, hasMusic, onPick, onPower, onClose }: {
  t: Tuner; st?: Station; off: boolean; tale: boolean; track?: Track; hasMusic: boolean
  onPick: (code: string) => void; onPower: () => void; onClose: () => void
}) {
  return (
    <div className="g-overlay" onClick={onClose}>
      <div className="g-dial" role="dialog" aria-label="Шкала настройки радио" onClick={(ev) => ev.stopPropagation()}>
        <header className="g-dial-head">
          <p className="g-dial-brand">Общая волна</p>
          <button className="g-dial-x" onClick={onClose} aria-label="закрыть">×</button>
        </header>
        <div className={'g-dial-scale' + (off ? ' off' : '')}>
          <div className="g-dial-track">
            {MARKS.map((m) => <span key={m} className="g-dial-mark" style={{ left: `${((m - 88) / 20) * 100}%` }}>{m}</span>)}
            {t.rows.map((r) => <i key={r.st.code} className={r.on ? 'on' : ''} style={{ left: at(r.st) }} />)}
            {st && !off && <b className="g-dial-needle" style={{ left: at(st) }} />}
          </div>
        </div>
        <ul className="g-dial-list">
          {t.rows.map((r) => (
            <li key={r.st.code}>
              <button disabled={!r.on} className={r.st === st && !off ? 'cur' : ''} onClick={() => onPick(r.st.code)}>
                <span className="g-dial-freq">{r.st.freq}</span>
                <span className="g-dial-name">«{r.st.name}»<small>{r.st.genre}</small></span>
                <span className={'g-dial-air' + (r.air === 'дома' ? ' home' : '')}>{airText(r, tale)}</span>
              </button>
            </li>
          ))}
        </ul>
        {st && !off && (
          <p className="g-dial-about">
            <b>«{st.name}».</b> {st.about}
            {track ? <> Сейчас играет: «{track.title}».</> : !hasMusic ? <span className="g-dial-muted"> Пластинки ещё не записаны — пока только сводка.</span> : null}
          </p>
        )}
        <p className="g-dial-rule">{t.rule}</p>
        <button className="g-dial-power" onClick={onPower}>⏻ {off ? 'Включить радио' : 'Выключить радио'}</button>
      </div>
    </div>
  )
}

// ── Полоса радио на столе ──────────────────────────────────────────────

export function Radio({ s, p }: { s: GameState; p: Player }) {
  const t = tunerOf(s, p)
  const [knob, setKnob] = useKnob(s.config.seed, p.seat)
  const st = tuned(t, knob.code)
  const off = !!knob.off || !st
  const music = useMusic(off ? undefined : st)
  const [dial, setDial] = useState(false)
  const text = st ? bulletin(wires(s.log), st, jammedNews(s, p)) : ''
  return (
    <div className={'mk-radio g-radio' + (off ? ' off' : '')}>
      <button className="g-radio-tune" onClick={() => setDial(true)} aria-label="шкала настройки радио">
        <span className="mk-grille" />
        <span className="g-radio-body">
          <small>{off || !st ? 'Общая волна · выключено' : `«${st.name}» · ${st.freq} · ${music.track ? `♪ ${music.track.title}` : st.genre}`}</small>
          <span className="mk-ticker">{!off && <span key={text} style={{ animationDuration: `${Math.max(18, Math.round(text.length * 0.13))}s` }}>{text}</span>}</span>
        </span>
      </button>
      {music.has && !off && <button className={'g-radio-btn' + (music.on ? ' on' : '')} onClick={music.toggle} aria-label={music.on ? 'остановить музыку' : 'включить музыку'}>{music.on ? '❚❚' : '▶'}</button>}
      <button className={'g-radio-btn power' + (off ? '' : ' on')} onClick={() => setKnob({ ...knob, off: !off })} aria-label={off ? 'включить радио' : 'выключить радио'}>⏻</button>
      {dial && (
        <Dial
          t={t} st={st} off={off} tale={s.config.start === 'tale'} track={music.track} hasMusic={music.has}
          onPick={(code) => setKnob({ code, off: false })}
          onPower={() => setKnob({ ...knob, off: !off })}
          onClose={() => setDial(false)}
        />
      )}
    </div>
  )
}
