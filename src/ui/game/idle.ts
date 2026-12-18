/**
 * Простой (Август, 17.12): игрок задумался или зачитался на одной вкладке или карте — стол живёт сам. Барахлит лампа
 * (свет приложения проседает, как при скачке напряжения, и гудит проводка), слышна затяжка «Ледника», глоток
 * «Киперного чая». Первый раз — через 75 секунд без касаний, дальше — раз в 35–70 секунд, пока игрок не коснётся.
 *
 * Звуки — по правилам sfx.ts (молчат, пока играет музыка). Мигание мягкое: свет не гаснет, проседает до 70–85 %, не
 * больше двух провалов в секунду; его нет, если выключено в меню или система просит меньше движения. Мигает тёмная
 * шторка поверх стола, а не фильтр на приложении: фильтр сбил бы закреплённые листы (карты, меню).
 * На ПК и планшете с полным столом звуки привяжутся к анимации предметов — лампы, пепельницы, стакана.
 */
import { sfx } from './sfx.ts'

export const IDLE_AFTER = 75_000
export const IDLE_EVERY: readonly [number, number] = [35_000, 70_000]
/** Длина мигания — та же, что у записи lamp.mp3 (tools/sfx-build.py: провалы 0,10–0,22, 0,75–0,85, 1,60–1,90 с). */
const FLICKER_MS = 2200

export type Moment = 'lamp' | 'drag' | 'sip'

const KEY = 'zhizn.lamp.v1'
let lamp = ((): boolean => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } })()
const subs = new Set<() => void>()

/** Лампа мигает на простое (меню ☰). Выключена — остаются только затяжка и глоток. */
export const lampSetting = {
  get: (): boolean => lamp,
  set(on: boolean): void {
    if (on === lamp) return
    lamp = on
    try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* без памяти */ }
    for (const f of subs) f()
  },
  subscribe(f: () => void): () => void { subs.add(f); return () => { subs.delete(f) } },
}

/** Что случится на столе: не то же, что в прошлый раз; лампа — только если она включена. */
export function pickMoment(rand: () => number, last: Moment | undefined, lampOn: boolean): Moment {
  const pool = (lampOn ? ['lamp', 'drag', 'sip'] : ['drag', 'sip']).filter((m) => m !== last) as Moment[]
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))]
}

const calm = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function flicker(): void {
  if (calm()) return
  let shade = document.querySelector<HTMLDivElement>('.g-lamp-shade')
  if (!shade) {
    shade = document.createElement('div')
    shade.className = 'g-lamp-shade'
    shade.setAttribute('aria-hidden', 'true')
    document.body.appendChild(shade)
  }
  shade.classList.remove('on')
  void shade.offsetWidth // перезапуск анимации
  shade.classList.add('on')
  window.setTimeout(() => shade?.classList.remove('on'), FLICKER_MS + 50)
}

/** Лампа барахлит сейчас: свет проседает и гудит проводка (простой; меню «Прослушать звуки стола»). */
export function lampNow(): void {
  flicker()
  sfx('lamp')
}

/** Запустить простой на время партии; вернуть остановку. */
export function startIdle(): () => void {
  let timer = 0
  let last: Moment | undefined
  const schedule = (ms: number) => { window.clearTimeout(timer); timer = window.setTimeout(tick, ms) }
  const wake = () => schedule(IDLE_AFTER)
  function tick(): void {
    if (document.visibilityState !== 'visible') { schedule(IDLE_EVERY[0]); return }
    const m = pickMoment(Math.random, last, lamp)
    last = m
    if (m === 'lamp') lampNow()
    else sfx(m)
    schedule(IDLE_EVERY[0] + Math.random() * (IDLE_EVERY[1] - IDLE_EVERY[0]))
  }
  const events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const
  for (const ev of events) window.addEventListener(ev, wake, { capture: true, passive: true })
  wake()
  return () => {
    window.clearTimeout(timer)
    for (const ev of events) window.removeEventListener(ev, wake, { capture: true })
  }
}
