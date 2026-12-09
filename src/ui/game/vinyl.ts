/**
 * Полка пластинок в шкафу Генерального инспектора (Август, 09.12): все треки радио, разложенные по конвертам станций.
 * Конверты подписаны рукой Предшественника — не именами станций; названия пластинок — те же, что в эфире. Пластинка —
 * цвета строя своей станции; служебная — серая; «культурная» — полосами всех цветов строёв, от светлого с краю к тёмному
 * у яблока. Чистые данные и флажок «в кабинете играет проигрыватель» — без React.
 */
import type { Ideo } from '../../engine/types.ts'
import { STATIONS, tracksOf, type Station, type Track } from './radio.ts'

/** Цвета строёв — с жетонов соавтора (reference/components/Tokens.dc.html). */
export const IDEO_COLOR: Record<Ideo, string> = {
  'Либеральная демократия': '#E3B505',
  'Социал-демократия': '#E995AE',
  'Национализм': '#7A4A1E',
  'Теократия': '#2E8B57',
  'Госсоциализм': '#C0282D',
  'Военная диктатура': '#6B7A2E',
  'Клептократия': '#7B4A9E',
  'Технократия': '#2A7FA8',
  'Полицейское государство': '#3B4A66',
  'Вольница': '#D9772B',
}
/** Служебная волна Бюро — серая. */
export const BUREAU_GREY = '#8E8B84'

/** Относительная яркость цвета (sRGB, 0 — чёрный, 1 — белый). */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Полосы «культурной» пластинки: все цвета строёв, от самого светлого (край) к самому тёмному (у яблока). */
export const CULTURE_BANDS: string[] = Object.values(IDEO_COLOR).sort((a, b) => luminance(b) - luminance(a))

export type Paint = { kind: 'цвет'; color: string } | { kind: 'полосы'; colors: string[] }

export function paintOf(st: Station): Paint {
  if (st.kind === 'культура') return { kind: 'полосы', colors: CULTURE_BANDS }
  return { kind: 'цвет', color: st.ideology ? IDEO_COLOR[st.ideology] : BUREAU_GREY }
}

/** Подписи конвертов — рукой Предшественника, на слух: не имена станций (Август, 09.12). */
export const LABELS: Record<string, string> = {
  liberal: 'Дорога, закусочные, танцы до утра',
  socdem: 'Для кухни и набережной',
  nation: 'Марши и напевы с полей',
  theo: 'Под куполом. Ставить негромко',
  statesoc: 'Днём хор, вечером кухня',
  military: 'Строевые. Будят лучше будильника',
  klepto: 'Ресторанные. Для тех, кто решает вопросы',
  techno: 'Будущее, каким его ждали',
  police: 'Успокоительное',
  volnica: 'У костра, без начальства',
  culture: 'Где поёт сама земля',
  bureau: 'Служебное. В описи не значится',
}

/**
 * Запись служебной волны: файла нет, эфир синтезируется (морзянка и перебивки, как в приёмнике), но у пластинки есть
 * конец — несколько передач, и игла поднимается.
 */
export const BUREAU_RECORD: Track = { n: 1, id: 'эфир', title: 'Служебная волна. Запись без даты', url: '' }
/** Сколько передач на служебной пластинке — около трёх минут. */
export const BUREAU_SLOTS = 3

export interface Sleeve { st: Station; label: string; paint: Paint; tracks: Track[] }

/**
 * Конверты по порядку станций: десять строёв, «культурная», служебная. Пустых конвертов нет — пластинка появляется
 * на полке, как только у станции записан трек.
 */
export function sleeves(files?: Record<string, string>): Sleeve[] {
  const out: Sleeve[] = []
  // Служебная — в самом низу полки, за всеми.
  for (const st of [...STATIONS.filter((x) => x.kind !== 'бюро'), ...STATIONS.filter((x) => x.kind === 'бюро')]) {
    const tracks = st.kind === 'бюро' ? [BUREAU_RECORD] : tracksOf(st, files)
    if (tracks.length) out.push({ st, label: LABELS[st.code] ?? st.genre, paint: paintOf(st), tracks })
  }
  return out
}

/** «3 пластинки», «5 пластинок». */
export function recordsWord(n: number): string {
  const d = n % 10, h = n % 100
  const w = d === 1 && h !== 11 ? 'пластинка' : d >= 2 && d <= 4 && (h < 12 || h > 14) ? 'пластинки' : 'пластинок'
  return `${n} ${w}`
}

/** «2:53». */
export const clock = (sec: number): string => (Number.isFinite(sec) && sec >= 0 ? `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}` : '—:——')

// ── Радио молчит, пока открыта полка (Август, 09.12) ───────────────────

let hushed = false
const subs = new Set<() => void>()
/** Флажок «в кабинете проигрыватель»: полка ставит, приёмник слушает. */
export const hush = {
  get: (): boolean => hushed,
  set(on: boolean): void {
    if (on === hushed) return
    hushed = on
    for (const f of subs) f()
  },
  subscribe(f: () => void): () => void {
    subs.add(f)
    return () => { subs.delete(f) }
  },
}
