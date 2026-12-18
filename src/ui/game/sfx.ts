/**
 * Звуки стола (Август, 17.12): лист переворачивается, когда карта события ложится на стол и уходит в архив; шорох папки —
 * смена вкладок дела; удар печати; стук кости, которую бросил сам игрок; гомон, пока открыт рынок с лавками. На простое —
 * лампа, затяжка «Ледника», глоток чая (idle.ts).
 *
 * Правило Августа: звуки — только когда музыка молчит (радио выключено или на паузе, пластинка не стоит), чтобы не было
 * какофонии. Записи — CC0 (public/sfx/LICENSES.md), собирает tools/sfx-build.py.
 */
import { audio, whenRunning } from './air.ts'

export type Sfx = 'page' | 'page-out' | 'tab' | 'stamp' | 'die' | 'lamp' | 'drag' | 'sip'

/** Сколько записей у звука (page-1…page-4 и т. д.): каждый раз — случайная, чтобы не надоедало. */
export const VARIANTS: Record<Sfx, number> = { page: 4, 'page-out': 3, tab: 3, stamp: 3, die: 3, lamp: 1, drag: 1, sip: 1 }
/** Громкость: фон стола, тише радио. */
const LEVEL: Record<Sfx, number> = { page: 0.5, 'page-out': 0.4, tab: 0.32, stamp: 0.65, die: 0.7, lamp: 0.3, drag: 0.45, sip: 0.45 }
const MARKET_LEVEL = 0.3

export const sfxFiles = (kind: Sfx): string[] => (VARIANTS[kind] > 1 ? Array.from({ length: VARIANTS[kind] }, (_, i) => `${kind}-${i + 1}`) : [kind])
const url = (name: string): string => `${import.meta.env?.BASE_URL ?? '/'}sfx/${name}.mp3`

// ── Настройка и музыка ───────────────────────────────────────────────────

const KEY = 'zhizn.sfx.v1'
let enabled = ((): boolean => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } })()
const music = { radio: false, vinyl: false }
const subs = new Set<() => void>()

/** Звуки стола включены (меню ☰). */
export const sfxSetting = {
  get: (): boolean => enabled,
  set(on: boolean): void {
    if (on === enabled) return
    enabled = on
    try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* без памяти */ }
    for (const f of subs) f()
    refreshMarket()
  },
  subscribe(f: () => void): () => void { subs.add(f); return () => { subs.delete(f) } },
}

/** Радио или проигрыватель заиграли или замолчали (Radio.tsx, Vinyl.tsx). */
export function setMusic(kind: keyof typeof music, on: boolean): void {
  if (music[kind] === on) return
  music[kind] = on
  refreshMarket()
}

/** Можно звучать: звуки включены и музыка молчит. */
export const sfxAllowed = (): boolean => enabled && !music.radio && !music.vinyl

// ── Записи ───────────────────────────────────────────────────────────────

const cache = new Map<string, Promise<AudioBuffer | undefined>>()
function buffer(ctx: AudioContext, name: string): Promise<AudioBuffer | undefined> {
  let p = cache.get(name)
  if (!p) {
    p = fetch(url(name))
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((b) => new Promise<AudioBuffer>((ok, fail) => { void ctx.decodeAudioData(b, ok, fail) }))
      .catch(() => undefined)
    cache.set(name, p)
  }
  return p
}

let preloaded = false
/** Короткие звуки подгружаются разом с первым звуком: следующий прозвучит без задержки. */
function preload(ctx: AudioContext): void {
  if (preloaded) return
  preloaded = true
  for (const k of ['page', 'page-out', 'tab', 'stamp', 'die'] as Sfx[]) for (const n of sfxFiles(k)) void buffer(ctx, n)
}

let bus: GainNode | undefined
const output = (ctx: AudioContext): GainNode => {
  if (!bus) { bus = ctx.createGain(); bus.connect(ctx.destination) }
  return bus
}

const last: Partial<Record<Sfx, number>> = {}

/** Прозвучать один раз (если можно). Тот же звук чаще раза в 60 мс не повторяется — не трещит очередью. */
export function sfx(kind: Sfx, delay = 0): void {
  if (!sfxAllowed()) return
  const now = performance.now()
  if (now - (last[kind] ?? -1e9) < 60) return
  last[kind] = now
  const files = sfxFiles(kind)
  sfxFile(kind, files[Math.floor(Math.random() * files.length)], delay)
}

/** Одна запись звука по имени (page-2, stamp-3…) — для прослушивания в меню: так можно сказать, какую заменить. */
export function sfxFile(kind: Sfx, name: string, delay = 0): void {
  if (!sfxAllowed()) return
  const ctx = audio()
  if (!ctx) return
  preload(ctx)
  void buffer(ctx, name).then((b) => {
    if (!b || !sfxAllowed() || ctx.state !== 'running') return
    const src = ctx.createBufferSource()
    src.buffer = b
    src.playbackRate.value = 0.96 + Math.random() * 0.08
    const g = ctx.createGain()
    g.gain.value = LEVEL[kind] * (0.9 + Math.random() * 0.2)
    src.connect(g).connect(output(ctx))
    src.start(ctx.currentTime + delay)
  })
}

// ── Гомон рынка ──────────────────────────────────────────────────────────

/**
 * Петля без шва: MP3 даёт тишину кодера в начале и конце — её срезаем, а хвост вплетаем в начало (0,3 с), иначе раз
 * в 32 секунды гомон бы «икал».
 */
export function seamless(data: Float32Array[], rate: number): Float32Array[] {
  const quiet = 1e-4
  const loud = (i: number) => data.some((d) => Math.abs(d[i]) > quiet)
  let a = 0
  while (a < data[0].length && !loud(a)) a++
  let z = data[0].length - 1
  while (z > a && !loud(z)) z--
  const x = Math.min(Math.floor(0.3 * rate), Math.floor((z - a + 1) / 4))
  const len = z - a + 1 - x
  return data.map((d) => {
    const out = d.slice(a, a + len)
    for (let i = 0; i < x; i++) {
      const t = i / x
      out[i] = d[a + i] * Math.sqrt(t) + d[a + len + i] * Math.sqrt(1 - t)
    }
    return out
  })
}

let open = 0
let loop: { src: AudioBufferSourceNode; gain: GainNode } | undefined
let looped: Promise<AudioBuffer | undefined> | undefined
let waiting: (() => void) | undefined

function marketBuffer(ctx: AudioContext): Promise<AudioBuffer | undefined> {
  looped ??= buffer(ctx, 'market').then((b) => {
    if (!b) return undefined
    const chans = seamless(Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)), b.sampleRate)
    const out = ctx.createBuffer(chans.length, chans[0].length, b.sampleRate)
    chans.forEach((d, c) => out.copyToChannel(d as Float32Array<ArrayBuffer>, c))
    return out
  })
  return looped
}

function refreshMarket(): void {
  const want = open > 0 && sfxAllowed() && (typeof document === 'undefined' || document.visibilityState === 'visible')
  if (!want) {
    waiting?.(); waiting = undefined
    if (loop) {
      const { src, gain } = loop
      loop = undefined
      const ctx = src.context
      gain.gain.cancelScheduledValues(ctx.currentTime)
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.18)
      src.stop(ctx.currentTime + 0.9)
    }
    return
  }
  if (loop || waiting) return
  const ctx = audio()
  if (!ctx) return
  // Браузер телефона даёт звучать только после касания: гомон начнётся с первого касания экрана.
  let now = false
  const cancel = whenRunning(ctx, () => {
    now = true
    waiting = undefined
    void marketBuffer(ctx).then((b) => {
      if (!b || loop || !(open > 0 && sfxAllowed())) return
      const src = ctx.createBufferSource()
      src.buffer = b
      src.loop = true
      const gain = ctx.createGain()
      gain.gain.value = 0
      gain.gain.setTargetAtTime(MARKET_LEVEL, ctx.currentTime, 0.4)
      src.connect(gain).connect(output(ctx))
      src.start(ctx.currentTime, Math.random() * b.duration)
      loop = { src, gain }
    })
  })
  if (!now) waiting = cancel
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', refreshMarket)

/**
 * Рынок открыт: гомон идёт, пока не вызвана возвращённая функция (React: эффект при показе рынка). Закрыли — гомон
 * стихает через секунду: между двумя вопросами рынка подряд он не обрывается.
 */
export function marketOpen(): () => void {
  open++
  refreshMarket()
  return () => { window.setTimeout(() => { open = Math.max(0, open - 1); refreshMarket() }, 1000) }
}
