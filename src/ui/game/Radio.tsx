/**
 * Радио «Общая волна» на столе (этап 5в-4): станция строя страны, сводка Бюро бегущей строкой, кнопка питания;
 * тап по радио — шкала настройки со всеми станциями и правилом режима. Выбор станции у каждого места свой
 * и помнится до новой партии. Музыка — когда у станции есть записи (src/assets/radio, см. docs/RADIO.md).
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { GameState, Player } from '../../engine/types.ts'
import { Air, audio, staticBurst, VOLUME } from './air.ts'
import { toMorse, type Slot } from './morse.ts'
import { bulletin, bureauNews, dialAt, entryPoint, jammedNews, msToHour, nextTrack, notePlayed, specialMoments, tracksOf, tuned, tunedShared, tunerOf, type DialRow, type Station, type Track, type Tuner } from './radio.ts'
import { setMusic } from './sfx.ts'
import { hush } from './vinyl.ts'
import { wires } from './world.ts'
import './radio.css'

// ── Выбор станции: у каждого места свой, до новой партии ───────────────

interface Knob { code?: string; off?: boolean }
const KEY = 'zhizn.radio.v1'
/** Место «одной станции на всех»: при смене игрока радио не переключается (Август, 08.12). */
const COMMON = -1

interface Knobs { seats: Record<number, Knob>; shared?: boolean }
function loadKnobs(seed: number): Knobs {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as ({ seed: number } & Knobs) | null
    return x?.seed === seed ? { seats: x.seats, shared: x.shared } : { seats: {} }
  } catch { return { seats: {} } }
}

function useKnob(seed: number, seat: number): { knob: Knob; set: (k: Knob) => void; shared: boolean; share: (on: boolean, now?: Knob) => void } {
  const [all, setAll] = useState(() => loadKnobs(seed))
  const save = (next: Knobs) => {
    setAll(next)
    try { localStorage.setItem(KEY, JSON.stringify({ seed, ...next })) } catch { /* без памяти — не беда */ }
  }
  const at = all.shared ? COMMON : seat
  return {
    knob: all.seats[at] ?? {},
    set: (k) => save({ ...all, seats: { ...all.seats, [at]: k } }),
    shared: !!all.shared,
    // Одна на всех: запоминаем ту станцию, что играет сейчас, — даже если её не выбирали на шкале, а она играла «по
    // умолчанию» (станция страны этого игрока). Иначе общая волна пустая и у каждого играет станция его страны —
    // радио перескакивало при каждой передаче хода (Август, 14.12).
    share: (on, now) => save({ shared: on, seats: on ? { ...all.seats, [COMMON]: { ...(all.seats[seat] ?? {}), ...now } } : all.seats }),
  }
}

/** Чьё радио слушаем: новый игрок — через 3 секунды после того, как его дело легло на стол (Август, 08.12). */
function useHeardSeat(seat: number): number {
  const [heard, setHeard] = useState(seat)
  useEffect(() => {
    if (seat === heard) return
    const t = window.setTimeout(() => setHeard(seat), 3000)
    return () => window.clearTimeout(t)
  }, [seat, heard])
  return heard
}

// ── Музыка ─────────────────────────────────────────────────────────────

/**
 * Динамик: один на телефон, живёт вне React (звук — внешняя система). Как настоящее радио (Август, 08.12): при настройке —
 * 1–3 секунды шипения, станция «уже играет» — ловим случайный трек с середины, дальше треки вразнобой; на «Всё спокойно» —
 * гимн в начале часа. Первый запуск — только из нажатия: так требуют браузеры телефонов (под шипением трек уже идёт без
 * звука, чтобы телефон не счёл его запуском без касания).
 */
const speaker = {
  el: undefined as HTMLAudioElement | undefined,
  /** Служебная волна Бюро: эфир синтезируется (морзянка и перебивки), записей нет. */
  air: undefined as Air | undefined,
  news: [] as string[],
  onSlot: undefined as ((s: Slot | undefined) => void) | undefined,
  /** Особая редакция ждёт своего повода: следующим треком станции, где она есть (Август, 07.12). */
  special: false,
  st: undefined as Station | undefined,
  list: [] as Track[],
  hour: undefined as number | undefined,
  /** «Всё спокойно» с одним гимном: ждём следующего часа. */
  wait: undefined as ReturnType<typeof setTimeout> | undefined,
  onTrack: undefined as ((t: Track | undefined) => void) | undefined,
  onFail: undefined as (() => void) | undefined,
  /** Шипение настройки: пока оно идёт, трек звучит без звука; потом — звук. */
  hiss: undefined as ReturnType<typeof setTimeout> | undefined,
  /** Что уже звучало на каждой станции — чтобы вразнобой не повторялся. */
  heard: {} as Record<string, string[]>,
  tune(st: Station, list: Track[]): void {
    if (this.st?.code === st.code && this.list === list) return
    this.halt()
    this.st = st
    this.list = list
    // Час, с которого станция играет: гимн «Всё спокойно» — когда наступит следующий.
    this.hour = new Date().getHours()
    const sec = 1 + Math.random() * 2
    staticBurst(sec)
    if (st.kind === 'бюро') {
      this.onTrack?.(undefined)
      this.wait = setTimeout(() => {
        this.air = new Air(() => this.news, (x) => this.onSlot?.(x))
        this.air.start()
      }, sec * 1000)
      return
    }
    this.play(undefined, true)
    this.hiss = setTimeout(() => { if (this.el) this.el.muted = false }, sec * 1000)
  },
  play(last?: string, entry = false): void {
    const st = this.st
    clearTimeout(this.wait)
    if (!st) return
    const now = new Date()
    const heard = (this.heard[st.code] ??= [])
    const t = nextTrack(st, this.list, last, now, this.hour, undefined, this.special && !!st.special, { rand: Math.random, history: heard })
    if (t && st.special && t.id === st.special) this.special = false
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
    el.volume = VOLUME
    el.muted = entry
    if (entry) el.addEventListener('loadedmetadata', () => { el.currentTime = entryPoint(st, t, el.duration, Math.random) }, { once: true })
    el.onended = () => this.play(t.id)
    notePlayed(t)
    heard.push(t.id)
    if (heard.length > 40) heard.splice(0, heard.length - 40)
    el.play().catch(() => { this.stop(); this.onFail?.() })
    this.onTrack?.(t)
  },
  /** Тишина без забывания станции: запись на паузе, эфир Бюро выключен. */
  halt(): void {
    clearTimeout(this.wait)
    clearTimeout(this.hiss)
    this.el?.pause()
    this.air?.stop()
    this.air = undefined
  },
  stop(): void {
    this.halt()
    this.st = undefined
    this.onTrack?.(undefined)
  },
}

/** Полка пластинок открыта — приёмник молчит (Август, 09.12). */
const useHushed = (): boolean => useSyncExternalStore(hush.subscribe, hush.get, hush.get)

function useMusic(st: Station | undefined, hushed = false) {
  const list = useMemo(() => (st ? tracksOf(st) : []), [st])
  const [on, setOn] = useState(false)
  const [track, setTrack] = useState<Track>()
  const [slot, setSlot] = useState<Slot>()
  const live = st?.kind === 'бюро'
  useEffect(() => {
    speaker.onTrack = setTrack
    speaker.onSlot = setSlot
    speaker.onFail = () => setOn(false)
    return () => { speaker.stop(); speaker.onTrack = undefined; speaker.onSlot = undefined; speaker.onFail = undefined }
  }, [])
  // Станция сменилась на ходу (другое место, переворот, переезд) или радио выключили — динамик следом. Открыли полку
  // пластинок — короткая помеха и тишина; закрыли — приёмник снова ловит станцию, как при настройке (Август, 09.12).
  const sounding = on && !!st && !hushed && (list.length > 0 || live)
  useEffect(() => {
    if (sounding && st) speaker.tune(st, list)
    else {
      if (hushed && speaker.st) staticBurst(0.35)
      speaker.stop()
    }
  }, [sounding, st, list, hushed])
  // Звуки стола молчат, пока играет радио (Август, 17.12: чтобы не было какофонии).
  useEffect(() => { setMusic('radio', sounding); return () => setMusic('radio', false) }, [sounding])
  const toggle = () => {
    if (on) { setOn(false); speaker.stop(); return }
    if (!st || hushed) return
    setOn(true)
    audio() // звук просыпается прямо в нажатии
    speaker.tune(st, list)
  }
  return { has: list.length > 0 || live, on, toggle, track, slot: live && on ? slot : undefined }
}

/** Свежая сводка для служебной волны: строки без «бу-бу», по одной на передачу. */
function useBureauNews(key: string): void {
  useEffect(() => { speaker.news = key ? key.split('\n') : [] }, [key])
}

/** Особые поводы, что уже прозвучали в этой партии (по номеру партии): раз на повод (Август, 07.12). */
const SPECIAL_KEY = 'zhizn.radio.special.v1'
function useSpecial(s: GameState, p: Player): void {
  const key = specialMoments(s, p).join('|')
  const seed = s.config.seed
  useEffect(() => {
    const now = key ? key.split('|') : []
    if (!now.length) return
    let done: { seed: number; moments: string[] } = { seed, moments: [] }
    try {
      const x = JSON.parse(localStorage.getItem(SPECIAL_KEY) ?? 'null') as typeof done | null
      if (x?.seed === seed) done = x
    } catch { /* без памяти */ }
    const fresh = now.filter((m) => !done.moments.includes(m))
    if (!fresh.length) return
    speaker.special = true
    try { localStorage.setItem(SPECIAL_KEY, JSON.stringify({ seed, moments: [...done.moments, ...fresh] })) } catch { /* без памяти */ }
  }, [key, seed])
}

// ── Шкала настройки ────────────────────────────────────────────────────

const at = (st: Station) => `${(dialAt(st) * 100).toFixed(1)}%`
const MARKS = [88, 92, 96, 100, 104, 108]

function airText(r: DialRow, tale: boolean): string {
  if (r.st.kind === 'бюро') return 'везде и всегда'
  if (r.st.kind === 'культура' && r.air === 'нет в мире') return 'только в мультикультурной стране'
  if (r.air === 'дома') return 'твоя страна'
  if (r.air === 'нет в мире') return 'такого строя нет в мире'
  if (r.air === 'глушат') return 'глушат'
  return r.where.length ? r.where.join(', ') : tale ? 'в эфире' : ''
}

function Dial({ t, st, off, tale, track, hasMusic, shared, onShare, onPick, onPower, onClose }: {
  t: Tuner; st?: Station; off: boolean; tale: boolean; track?: Track; hasMusic: boolean
  /** Есть только в партии нескольких людей: у каждого своя станция или одна на всех. */
  shared?: boolean; onShare: (on: boolean) => void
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
        {shared !== undefined && (
          <div className="g-dial-share" role="group" aria-label="радио при смене игрока">
            <span>Когда ход переходит к другому:</span>
            <button className={shared ? '' : 'cur'} aria-pressed={!shared} onClick={() => onShare(false)}>у каждого своя станция</button>
            <button className={shared ? 'cur' : ''} aria-pressed={shared} onClick={() => onShare(true)}>одна станция на всех</button>
            <small>Одна на всех не переключается, пока её ловят у нового игрока: служебную волну ловят все, «Семь земель» — в многокультурных странах; в одной стране — вся шкала общая. Не ловится — играет его родная станция.</small>
          </div>
        )}
        <button className="g-dial-power" onClick={onPower}>⏻ {off ? 'Включить радио' : 'Выключить радио'}</button>
      </div>
    </div>
  )
}

// ── Полоса радио на столе ──────────────────────────────────────────────

export function Radio({ s, p: shown, humans = 1 }: { s: GameState; p: Player; humans?: number }) {
  const p = s.players[useHeardSeat(shown.seat)] ?? shown
  const t = tunerOf(s, p)
  const { knob, set: setKnob, shared, share } = useKnob(s.config.seed, p.seat)
  const st = shared ? tunedShared(t, knob.code) : tuned(t, knob.code)
  const off = !!knob.off || !st
  // Общая волна без станции (включили до 15.12 или играла «по умолчанию») — запоминаем играющую: иначе у каждого
  // игрока заиграет станция его страны и радио перескочит на передаче хода.
  useEffect(() => { if (shared && !knob.code && st) setKnob({ ...knob, code: st.code }) }, [shared, knob, st, setKnob])
  const hushed = useHushed()
  const music = useMusic(off ? undefined : st, hushed)
  useSpecial(s, p)
  const [dial, setDial] = useState(false)
  const ws = wires(s.log)
  useBureauNews(bureauNews(ws).join('\n'))
  // Служебная волна: в строке — точки и тире того, что сейчас в эфире, и расшифровка.
  const text = music.slot ? `${toMorse(music.slot.text)} — ${music.slot.kind === 'шифровка' ? 'шифровка' : 'расшифровка'}: ${music.slot.text}` : st ? bulletin(ws, st, jammedNews(s, p)) : ''
  return (
    <div className={'mk-radio g-radio' + (off || hushed ? ' off' : '')}>
      <button className="g-radio-tune" onClick={() => setDial(true)} aria-label="шкала настройки радио">
        <span className="mk-grille" />
        <span className="g-radio-body">
          <small>{off || !st ? 'Общая волна · выключено' : hushed ? 'Общая волна · молчит: играет проигрыватель' : `«${st.name}» · ${st.freq} · ${music.slot ? '▪ передаёт' : music.track ? `♪ ${music.track.title}` : st.genre}`}</small>
          <span className="mk-ticker">{!off && !hushed && <span key={text} style={{ animationDuration: `${Math.max(18, Math.round(text.length * 0.13))}s` }}>{text}</span>}</span>
        </span>
      </button>
      {music.has && !off && !hushed && <button className={'g-radio-btn' + (music.on ? ' on' : '')} onClick={music.toggle} aria-label={music.on ? 'остановить музыку' : 'включить музыку'}>{music.on ? '❚❚' : '▶'}</button>}
      <button className={'g-radio-btn power' + (off ? '' : ' on')} onClick={() => setKnob({ ...knob, off: !off })} aria-label={off ? 'включить радио' : 'выключить радио'}>⏻</button>
      {dial && (
        <Dial
          t={t} st={st} off={off} tale={s.config.start === 'tale'} track={music.track} hasMusic={music.has}
          shared={humans > 1 ? shared : undefined} onShare={(on) => share(on, { ...(st ? { code: st.code } : {}), off })}
          onPick={(code) => setKnob({ code, off: false })}
          onPower={() => setKnob({ ...knob, off: !off })}
          onClose={() => setDial(false)}
        />
      )}
    </div>
  )
}
