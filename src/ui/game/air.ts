/**
 * Живой звук служебной волны Бюро (Web Audio): помехи, морзянка, перебивки — метроном, часы, осциллограф, шаги, очередь.
 * Порядок эфира и азбука — morse.ts.
 */
import { beats, slotAt, unitMs, type Interlude, type Slot } from './morse.ts'

// ── Живой звук ──────────────────────────────────────────────────────────

type Ctx = AudioContext
const tone = (ctx: Ctx, out: AudioNode, at: number, dur: number, freq: number, gain: number, type: OscillatorType = 'sine') => {
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, at)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(gain, at + 0.005)
  g.gain.setValueAtTime(gain, Math.max(at + 0.005, at + dur - 0.006))
  g.gain.linearRampToValueAtTime(0, at + dur)
  o.connect(g).connect(out)
  o.start(at)
  o.stop(at + dur + 0.02)
}
/** Щелчок шумом через фильтр: метроном, часы, каблуки, выстрел — разной высотой и громкостью. */
const click = (ctx: Ctx, out: AudioNode, noise: AudioBuffer, at: number, dur: number, freq: number, q: number, gain: number) => {
  const src = ctx.createBufferSource()
  src.buffer = noise
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq
  f.Q.value = q
  const g = ctx.createGain()
  g.gain.setValueAtTime(gain, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  src.connect(f).connect(g).connect(out)
  src.start(at, Math.random() * 0.5, dur + 0.02)
}

/** Перебивка: сколько секунд и что звучит (всё строго в счёт). */
function interlude(ctx: Ctx, out: AudioNode, noise: AudioBuffer, at: number, kind: Interlude): number {
  switch (kind) {
    case 'метроном': {
      for (let i = 0; i < 8; i++) click(ctx, out, noise, at + i * 0.75, 0.05, i % 4 ? 1800 : 2600, 8, 0.5)
      return 6.2
    }
    case 'часы': {
      for (let i = 0; i < 10; i++) click(ctx, out, noise, at + i * 0.5, 0.03, i % 2 ? 3200 : 2700, 12, 0.32)
      return 5.4
    }
    case 'осциллограф': {
      for (let i = 0; i < 6; i++) tone(ctx, out, at + i * 0.6, 0.12, 1000 + (i % 3) * 420, 0.09, 'square')
      tone(ctx, out, at + 3.8, 0.9, 440, 0.05, 'sawtooth')
      return 5.2
    }
    case 'шаги': {
      // Отточенная походка по коридору: ровно, каблук — носок, ближе и ближе.
      for (let i = 0; i < 12; i++) click(ctx, out, noise, at + i * 0.52, 0.06, 1400 + (i % 2) * 300, 3, 0.18 + i * 0.03)
      return 6.6
    }
    case 'очередь': {
      // Короткая ровная очередь: восемь выстрелов, один темп, тишина.
      for (let i = 0; i < 8; i++) click(ctx, out, noise, at + 0.4 + i * 0.085, 0.07, 900, 0.8, 0.9)
      return 2.8
    }
  }
}

/**
 * Эфир Бюро: помехи фоном, сообщение морзянкой (16 слов в минуту, 680 Гц), перебивка — и дальше по кругу.
 * news() — свежие строки сводки на момент передачи; onSlot — что сейчас в эфире (для строки на экране).
 */
export class Air {
  private ctx?: AudioContext
  private timer?: ReturnType<typeof setTimeout>
  private step = 0
  private bed?: AudioBufferSourceNode
  private news: () => string[]
  private onSlot: (s: Slot | undefined) => void
  constructor(news: () => string[], onSlot: (s: Slot | undefined) => void) {
    this.news = news
    this.onSlot = onSlot
  }

  start(): void {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    this.ctx ??= new AC()
    void this.ctx.resume()
    const ctx = this.ctx
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    // Помехи: тихий шум через полосу, как эфир на коротких волнах.
    const bed = ctx.createBufferSource()
    bed.buffer = noise
    bed.loop = true
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 0.6
    const g = ctx.createGain()
    g.gain.value = 0.025
    bed.connect(f).connect(g).connect(ctx.destination)
    bed.start()
    this.bed = bed
    this.next(noise)
  }

  private next(noise: AudioBuffer): void {
    const ctx = this.ctx
    if (!ctx) return
    const slot = slotAt(this.step++, this.news())
    this.onSlot(slot)
    const unit = unitMs(16) / 1000
    let at = ctx.currentTime + 0.3
    for (const b of beats(slot.text)) {
      if (b.on) tone(ctx, ctx.destination, at, b.units * unit, 680, 0.16)
      at += b.units * unit
    }
    at += 0.8
    at += interlude(ctx, ctx.destination, noise, at, slot.after)
    this.timer = setTimeout(() => this.next(noise), (at - ctx.currentTime) * 1000)
  }

  stop(): void {
    clearTimeout(this.timer)
    try { this.bed?.stop() } catch { /* уже остановлен */ }
    this.bed = undefined
    void this.ctx?.close()
    this.ctx = undefined
    this.onSlot(undefined)
  }
}
