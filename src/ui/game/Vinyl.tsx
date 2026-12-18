/**
 * Полка пластинок в шкафу Бюро (Август, 09.12). Касание пластинки — опускается игла, пластинка крутится, трек играет;
 * второе касание — игла поднимается; трек кончился — пластинка встаёт. Слушать можно только здесь: закрыл полку —
 * игла поднимается сама, а приёмник на столе молчит, пока полка открыта (флажок hush в vinyl.ts).
 */
import { useEffect, useRef, useState } from 'react'
import { Air, audio, needle, VOLUME } from './air.ts'
import { CIPHERS, type Slot } from './morse.ts'
import type { Track } from './radio.ts'
import { setMusic } from './sfx.ts'
import { BUREAU_SLOTS, clock, hush, recordsWord, sleeves, type Paint, type Sleeve } from './vinyl.ts'

const SLEEVES = sleeves()
const keyOf = (sl: Sleeve, t: Track) => `${sl.st.code}/${t.id}`

/** Пластинка: цветной винил с бороздками, бумажное яблоко с полосой (по ней видно, что крутится), блик на месте, тонарм. */
function Disc({ paint, spin, n }: { paint: Paint; spin: boolean; n: string }) {
  const inner = 15
  const bands = paint.kind === 'полосы' ? paint.colors : [paint.color]
  const step = (48 - inner) / bands.length
  const mark = paint.kind === 'полосы' ? paint.colors[paint.colors.length - 1] : paint.color
  return (
    <svg className={'g-vinyl-disc' + (spin ? ' spin' : '')} viewBox="0 0 118 100" aria-hidden="true">
      <g className="g-vinyl-rot">
        {bands.map((c, i) => <circle key={i} cx="50" cy="50" r={48 - i * step} fill={c} />)}
        <circle cx="50" cy="50" r="48" fill="none" stroke="rgba(0,0,0,.45)" strokeWidth="0.8" />
        <circle cx="50" cy="50" r="46.3" fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="0.5" />
        {[43, 39.5, 36, 32, 28.5, 24, 20].map((r) => <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="rgba(0,0,0,.2)" strokeWidth="0.55" />)}
        {[41, 34, 26].map((r) => <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="0.4" />)}
        <circle cx="50" cy="50" r={inner} fill="#F3EFE6" stroke="rgba(0,0,0,.35)" strokeWidth="0.6" />
        <rect x="37" y="42.5" width="26" height="3.2" fill={mark} />
        <text x="50" y="40" textAnchor="middle" className="g-vinyl-lbl">БЮРО</text>
        <text x="50" y="56.5" textAnchor="middle" className="g-vinyl-no">№ {n}</text>
        <circle cx="50" cy="50" r="1.7" fill="#1E1E24" />
      </g>
      {/* Блик от лампы стоит на месте, пластинка крутится под ним. */}
      <path d="M50 50 L22 13 A48 48 0 0 1 37 4 Z M50 50 L78 87 A48 48 0 0 1 63 96 Z" fill="rgba(255,255,255,.16)" />
      <g className="g-vinyl-arm">
        <circle cx="108" cy="9" r="6" fill="#CFCAC0" stroke="#1E1E24" strokeWidth="0.8" />
        <circle cx="108" cy="9" r="2" fill="#1E1E24" />
        <path d="M108 9 L108 52 L104.5 60" fill="none" stroke="#1E1E24" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M108 9 L108 52 L104.5 60" fill="none" stroke="#D8D3C9" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="100.5" y="58.5" width="7" height="5" rx="1" fill="#1E1E24" transform="rotate(25 104 61)" />
      </g>
    </svg>
  )
}

/** Записка Предшественника, приколотая к полке (Август, 09.12: письмо передаётся, как и пластинки). */
function Note() {
  return (
    <aside className="g-vinyl-note">
      <p className="g-vinyl-note-head">Записка от Предшественника</p>
      <p>Мой предшественник писал, что, когда он принял дела, эти пластинки уже стояли в кабинете. Своего предшественника он в глаза не видел — как и я своего, как и ты меня: нам всем достаётся только письмо в верхнем ящике. Пластинки были до нас и будут после тебя. В описи их нет, откуда они — не спрашивай.</p>
      <p>А пока они отлично помогают заполнять отчёты.</p>
      <p>Конверты подписаны моей рукой, на слух. Выйдешь из кабинета — игла поднимется сама: проигрыватель не для коридора. Приёмник на это время замолкает. Двух эфиров в одном кабинете не бывает.</p>
    </aside>
  )
}

export function Vinyl() {
  const [on, setOn] = useState<string>()
  const [time, setTime] = useState<[number, number]>([0, NaN])
  const [slot, setSlot] = useState<Slot>()
  const el = useRef<HTMLAudioElement | undefined>(undefined)
  const air = useRef<Air | undefined>(undefined)

  const halt = () => {
    air.current?.stop()
    air.current = undefined
    const a = el.current
    if (a) { a.onended = null; a.ontimeupdate = null; a.onloadedmetadata = null; a.pause() }
  }

  // Полка открыта — радио молчит; закрыта — игла поднимается, радио снова ловит станцию.
  useEffect(() => {
    hush.set(true)
    return () => { halt(); hush.set(false) }
  }, [])

  // Пластинка играет — звуки стола молчат, как при радио (Август, 17.12).
  useEffect(() => { setMusic('vinyl', !!on); return () => setMusic('vinyl', false) }, [on])

  const lift = () => { halt(); setOn(undefined); setSlot(undefined) }

  const drop = (sl: Sleeve, t: Track) => {
    const key = keyOf(sl, t)
    if (on === key) { needle(false); lift(); return }
    halt()
    audio() // звук просыпается прямо в нажатии
    needle(true)
    setOn(key)
    setTime([0, NaN])
    setSlot(undefined)
    if (sl.st.kind === 'бюро') {
      // Запись служебной волны: шифровки морзянкой с перебивками, с случайной передачи; кончилась — пластинка встаёт.
      const rec = new Air(() => [], (x) => { if (x) setSlot(x) }, { from: Math.floor(Math.random() * CIPHERS.length), limit: BUREAU_SLOTS, onEnd: () => { air.current = undefined; needle(false); setOn(undefined); setSlot(undefined) } })
      air.current = rec
      rec.start()
      return
    }
    const a = (el.current ??= new Audio())
    a.src = t.url
    a.volume = VOLUME
    a.onloadedmetadata = () => setTime([0, a.duration])
    a.ontimeupdate = () => setTime(([s, d]) => (Math.floor(a.currentTime) === s ? [s, d] : [Math.floor(a.currentTime), a.duration]))
    a.onended = () => { needle(false); lift() }
    a.play().catch(() => lift())
  }

  return (
    <div className="g-vinyl">
      <Note />
      {SLEEVES.map((sl) => (
        <section key={sl.st.code} className="g-vinyl-sleeve">
          <header>
            <h4>{sl.label}</h4>
            <small>{recordsWord(sl.tracks.length)}</small>
          </header>
          <ul>
            {sl.tracks.map((t) => {
              const key = keyOf(sl, t)
              const playing = on === key
              return (
                <li key={key} className={playing ? 'on' : ''}>
                  <div className="g-vinyl-title">
                    <span>«{t.title}»</span>
                    {playing && (sl.st.kind === 'бюро'
                      ? <small>{slot ? `${slot.kind}: ${slot.text}` : 'помехи…'}</small>
                      : <small>{clock(time[0])} / {clock(time[1])}</small>)}
                  </div>
                  <button className="g-vinyl-btn" aria-pressed={playing} aria-label={playing ? `снять пластинку «${t.title}»` : `поставить пластинку «${t.title}»`} onClick={() => drop(sl, t)}>
                    <Disc paint={sl.paint} spin={playing} n={t.id === 'эфир' ? '000' : t.id} />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
