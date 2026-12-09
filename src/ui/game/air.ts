/**
 * Живой звук радио (Web Audio): шипение настройки и эфир служебной волны Бюро — помехи, морзянка, перебивки
 * (метроном, часы, осциллограф, шаги, очередь). Порядок эфира и азбука — morse.ts.
 *
 * Один звуковой контекст на всё приложение. Браузеры телефонов дают ему звучать только после касания экрана: пока
 * его нет, эфир ждёт и начинается с первого касания (Август, 08.12: морзянка однажды молчала до первого броска).
 */
import { beats, slotAt, unitMs, type Interlude, type Slot } from './morse.ts'

/** Общая громкость радио: фон, а не концерт (Август, 08.12: −10 %). */
export const VOLUME = 0.9

let shared: AudioContext | undefined
let noiseBuf: AudioBuffer | undefined

/** Звуковой контекст приложения (создаётся при первом обращении; в нажатии — сразу и просыпается). */
export function audio(): AudioContext | undefined {
  if (typeof window === 'undefined') return undefined
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return undefined
  shared ??= new AC()
  if (shared.state !== 'running') void shared.resume().catch(() => undefined)
  return shared
}

/** Секунда белого шума — сырьё для помех, щелчков и выстрелов. */
function noise(ctx: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  noiseBuf = b
  return b
}

/**
 * Сделать fn, когда контекст звучит: сразу, или с первого касания/клавиши. Возвращает отмену.
 */
export function whenRunning(ctx: AudioContext, fn: () => void): () => void {
  if (ctx.state === 'running') { fn(); return () => undefined }
  let done = false
  const wake = () => { void ctx.resume().catch(() => undefined) }
  const check = () => { if (!done && ctx.state === 'running') { cancel(); fn() } }
  const cancel = () => {
    done = true
    ctx.removeEventListener('statechange', check)
    for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) document.removeEventListener(ev, wake, true)
  }
  ctx.addEventListener('statechange', check)
  for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) document.addEventListener(ev, wake, true)
  wake()
  return cancel
}

/** Выход: общая громкость и мягкий ограничитель, чтобы выстрел не рвал динамик телефона. */
function output(ctx: AudioContext, gain: number): GainNode {
  const g = ctx.createGain()
  g.gain.value = gain
  const lim = ctx.createDynamicsCompressor()
  lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.15
  g.connect(lim).connect(ctx.destination)
  return g
}

/**
 * Шипение при переключении станции (Август, 08.12: «1–3 секунды, радио всё же»): шум с плывущей полосой, как стрелка
 * идёт по шкале, к концу затихает. Без звучащего контекста — тишина (пауза всё равно выдерживается).
 */
export function staticBurst(sec: number): void {
  const ctx = shared
  if (!ctx || ctx.state !== 'running') return
  const at = ctx.currentTime + 0.02
  const out = output(ctx, VOLUME)
  const src = ctx.createBufferSource()
  src.buffer = noise(ctx)
  src.loop = true
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'; f.Q.value = 0.9
  f.frequency.setValueAtTime(900 + Math.random() * 600, at)
  f.frequency.linearRampToValueAtTime(2600 + Math.random() * 1200, at + sec * 0.45)
  f.frequency.linearRampToValueAtTime(1200 + Math.random() * 800, at + sec)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(0.32, at + 0.06)
  g.gain.setValueAtTime(0.3, at + sec * 0.7)
  g.gain.linearRampToValueAtTime(0, at + sec)
  src.connect(f).connect(g).connect(out)
  // Свист гетеродина: короткий плывущий тон посреди шума.
  const o = ctx.createOscillator()
  const og = ctx.createGain()
  o.frequency.setValueAtTime(2200 + Math.random() * 1500, at + sec * 0.2)
  o.frequency.exponentialRampToValueAtTime(500 + Math.random() * 400, at + sec * 0.6)
  og.gain.setValueAtTime(0, at + sec * 0.2)
  og.gain.linearRampToValueAtTime(0.025, at + sec * 0.3)
  og.gain.linearRampToValueAtTime(0, at + sec * 0.6)
  o.connect(og).connect(out)
  src.start(at, Math.random() * 0.5)
  src.stop(at + sec + 0.05)
  o.start(at + sec * 0.2)
  o.stop(at + sec * 0.62)
  setTimeout(() => out.disconnect(), (sec + 0.4) * 1000)
}

// ── Эфир Бюро ───────────────────────────────────────────────────────────

const tone = (ctx: AudioContext, out: AudioNode, at: number, dur: number, freq: number, gain: number, type: OscillatorType = 'sine', drop?: number) => {
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, at)
  if (drop) o.frequency.exponentialRampToValueAtTime(drop, at + dur)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(gain, at + 0.004)
  g.gain.setValueAtTime(gain, Math.max(at + 0.004, at + dur - 0.006))
  g.gain.linearRampToValueAtTime(0, at + dur)
  o.connect(g).connect(out)
  o.start(at)
  o.stop(at + dur + 0.02)
}
/** Удар шумом через фильтр: щелчок, каблук, выстрел — разной высотой, шириной и затуханием. */
const hit = (ctx: AudioContext, out: AudioNode, at: number, dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass') => {
  const src = ctx.createBufferSource()
  src.buffer = noise(ctx)
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  const g = ctx.createGain()
  g.gain.setValueAtTime(gain, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  src.connect(f).connect(g).connect(out)
  src.start(at, Math.random() * 0.5, dur + 0.02)
}

/**
 * Перебивка: что звучит и сколько секунд. Громче, чем было (Август, 08.12: «почти не слышно»): у узкой полосы шума
 * мало силы, поэтому у щелчков — тон-«тело» под шумом. Очередь — крупным калибром: низкий удар и долгий хвост.
 */
function interlude(ctx: AudioContext, out: AudioNode, at: number, kind: Interlude): number {
  switch (kind) {
    case 'метроном': {
      for (let i = 0; i < 8; i++) {
        const t = at + i * 0.75
        tone(ctx, out, t, 0.045, i % 4 ? 1250 : 1750, 0.42, 'triangle')
        hit(ctx, out, t, 0.04, i % 4 ? 2200 : 3000, 4, 1.6)
      }
      return 6.2
    }
    case 'часы': {
      for (let i = 0; i < 10; i++) {
        const t = at + i * 0.5
        tone(ctx, out, t, 0.018, i % 2 ? 3400 : 2800, 0.3, 'square')
        hit(ctx, out, t, 0.03, i % 2 ? 4200 : 3500, 5, 1.4)
      }
      return 5.4
    }
    case 'осциллограф': {
      for (let i = 0; i < 6; i++) tone(ctx, out, at + i * 0.6, 0.12, 1000 + (i % 3) * 420, 0.16, 'square')
      tone(ctx, out, at + 3.8, 0.9, 440, 0.12, 'sawtooth')
      return 5.2
    }
    case 'шаги': {
      // Отточенная походка по коридору: каблук — носок, ровно, ближе и ближе.
      for (let i = 0; i < 12; i++) {
        const t = at + i * 0.52
        const near = 0.45 + i * 0.05
        tone(ctx, out, t, 0.05, 150, 0.5 * near, 'sine', 70)
        hit(ctx, out, t, 0.07, 1900 + (i % 2) * 400, 1.6, 2.2 * near)
      }
      return 6.6
    }
    case 'очередь': {
      // Короткая ровная очередь крупного калибра: семь выстрелов в одном темпе, низкий удар, хвост эха — и тишина.
      for (let i = 0; i < 7; i++) {
        const t = at + 0.4 + i * 0.12
        tone(ctx, out, t, 0.16, 120, 1.1, 'sine', 38)
        hit(ctx, out, t, 0.22, 1400, 0.7, 3.2, 'lowpass')
        hit(ctx, out, t + 0.01, 0.06, 3200, 0.8, 1.4)
        hit(ctx, out, t + 0.05, 0.5, 500, 0.5, 0.5, 'lowpass')
      }
      return 3.4
    }
  }
}

/** Запись эфира, а не эфир: с какой передачи начать, сколько их и что делать в конце. */
export interface AirOptions { from?: number; limit?: number; onEnd?: () => void }

/**
 * Эфир Бюро: помехи фоном, сообщение морзянкой (16 слов в минуту, 680 Гц), перебивка, тишина помех — и дальше по кругу.
 * Между сообщениями 7–10 секунд (Август, 08.12). news() — свежие строки сводки; onSlot — что сейчас в эфире.
 */
export class Air {
  private timer?: ReturnType<typeof setTimeout>
  private step = 0
  private sent = 0
  private bed?: AudioBufferSourceNode
  private out?: GainNode
  private cancel?: () => void
  private alive = false
  private news: () => string[]
  private onSlot: (s: Slot | undefined) => void
  private opts: AirOptions
  constructor(news: () => string[], onSlot: (s: Slot | undefined) => void, opts: AirOptions = {}) {
    this.news = news
    this.onSlot = onSlot
    this.opts = opts
    this.step = opts.from ?? 0
  }

  start(): void {
    const ctx = audio()
    if (!ctx) return
    this.alive = true
    this.cancel = whenRunning(ctx, () => { if (this.alive) this.begin(ctx) })
  }

  private begin(ctx: AudioContext): void {
    const out = output(ctx, VOLUME)
    this.out = out
    // Помехи: тихий шум через полосу, как эфир на коротких волнах.
    const bed = ctx.createBufferSource()
    bed.buffer = noise(ctx)
    bed.loop = true
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 0.6
    const g = ctx.createGain()
    g.gain.value = 0.03
    bed.connect(f).connect(g).connect(out)
    bed.start()
    this.bed = bed
    this.next(ctx)
  }

  private next(ctx: AudioContext): void {
    const out = this.out
    if (!this.alive || !out) return
    // Пластинка служебной волны: передач столько, сколько записано, — и игла поднимается.
    if (this.opts.limit !== undefined && this.sent >= this.opts.limit) { this.stop(); this.opts.onEnd?.(); return }
    this.sent++
    const slot = slotAt(this.step++, this.news())
    this.onSlot(slot)
    const unit = unitMs(16) / 1000
    let at = ctx.currentTime + 0.3
    // Морзянка на 15 % громче прежнего (Август, 08.12).
    for (const b of beats(slot.text)) {
      if (b.on) tone(ctx, out, at, b.units * unit, 680, 0.185)
      at += b.units * unit
    }
    const pause = 7 + Math.random() * 3
    const before = 1.4 + Math.random() * 0.6
    const d = interlude(ctx, out, at + before, slot.after)
    at += Math.max(pause, before + d + 1.2)
    this.timer = setTimeout(() => this.next(ctx), (at - ctx.currentTime) * 1000)
  }

  stop(): void {
    this.alive = false
    this.cancel?.()
    clearTimeout(this.timer)
    try { this.bed?.stop() } catch { /* уже остановлен */ }
    this.bed = undefined
    this.out?.disconnect()
    this.out = undefined
    this.onSlot(undefined)
  }
}

// ── Проигрыватель (Август, 09.12) ──────────────────────────────────────

/**
 * Игла: опускается — глухой стук и треск пыли по первым бороздкам; поднимается — короткий щелчок. Без звучащего
 * контекста ждёт первого касания (вызывается из нажатия, так что обычно звучит сразу).
 */
export function needle(down: boolean): void {
  const ctx = audio()
  if (!ctx) return
  whenRunning(ctx, () => {
    const out = output(ctx, VOLUME)
    const at = ctx.currentTime + 0.02
    if (down) {
      tone(ctx, out, at, 0.1, 95, 0.32, 'sine', 45)
      hit(ctx, out, at, 0.05, 1600, 1.2, 0.8)
      for (let i = 0; i < 22; i++) {
        const t = at + 0.08 + Math.random() * 1.7
        hit(ctx, out, t, 0.006 + Math.random() * 0.012, 2400 + Math.random() * 3800, 2.2, (0.35 + Math.random() * 0.6) * (1 - (t - at) / 2.2))
      }
      // Шорох поверхности: тихий тёплый шум, к концу затихает.
      const src = ctx.createBufferSource()
      src.buffer = noise(ctx)
      src.loop = true
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'; f.frequency.value = 3200
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(0.035, at + 0.12)
      g.gain.linearRampToValueAtTime(0, at + 1.9)
      src.connect(f).connect(g).connect(out)
      src.start(at)
      src.stop(at + 2)
      setTimeout(() => out.disconnect(), 2400)
    } else {
      hit(ctx, out, at, 0.035, 1500, 1.4, 0.7)
      tone(ctx, out, at, 0.05, 130, 0.18, 'sine', 60)
      setTimeout(() => out.disconnect(), 500)
    }
  })
}
