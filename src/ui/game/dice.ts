/**
 * Кости касанием (Август, 06.12): у каждой кости (D4, D6, D8, D10) — 100 случайных последовательностей граней длиной 100,
 * по кругу. Кость на экране берёт одну из них с случайного места и меняет грань раз в 70–95 мс (у каждой кости свой шаг);
 * значение броска — грань, что видна в миг печати «Заверено». Игрок решает, когда остановить, но не что выпадет:
 * следующая грань непредсказуема, а смена быстрее человеческой реакции (150 мс и больше) — «выбить шестёрку» нельзя.
 *
 * Последовательности ровные: каждая грань встречается почти поровну (разница не больше одной), одна и та же грань
 * подряд не идёт — и на стыке круга тоже, чтобы кость всегда «жила». Строятся из постоянного зерна: одинаковые
 * на всех телефонах, как таблица, отпечатанная один раз.
 */

export const SEQ_COUNT = 100
export const SEQ_LEN = 100

/** Генератор mulberry32: из зерна — числа [0, 1). Только для таблиц граней; ход партии решает движок. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Нет ли двух одинаковых граней подряд (с учётом стыка круга). */
const lively = (s: number[]): boolean => s.every((x, i) => x !== s[(i + 1) % s.length])

/** Одна ровная последовательность: каждая грань — поровну (лишние — разные грани), перемешано без повторов подряд. */
function oneSequence(sides: number, rand: () => number): number[] {
  const base = Math.floor(SEQ_LEN / sides)
  const faces = [...Array(sides).keys()].map((i) => i + 1)
  for (let i = faces.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [faces[i], faces[j]] = [faces[j], faces[i]] }
  const extra = faces.slice(0, SEQ_LEN - base * sides)
  for (let attempt = 0; ; attempt++) {
    const s = [...Array(sides).keys()].flatMap((i) => Array(base).fill(i + 1)).concat(extra)
    for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [s[i], s[j]] = [s[j], s[i]] }
    // Повторы подряд разводим обменом с местом, где обмен не создаёт новых повторов.
    for (let pass = 0; pass < 6 && !lively(s); pass++) {
      for (let i = 0; i < s.length; i++) {
        const n = s.length
        if (s[i] !== s[(i + 1) % n]) continue
        for (let k = 0; k < n; k++) {
          const j = Math.floor(rand() * n)
          const ok = (x: number, at: number) => x !== s[(at + n - 1) % n] && x !== s[(at + 1) % n]
          if (j !== i && j !== (i + 1) % n && ok(s[j], (i + 1) % n) && ok(s[(i + 1) % n], j)) { [s[(i + 1) % n], s[j]] = [s[j], s[(i + 1) % n]]; break }
        }
      }
    }
    if (lively(s)) return s
    if (attempt > 50) throw new Error(`не вышло ровной последовательности для D${sides}`)
  }
}

const TABLES = new Map<number, number[][]>()

/** Сто последовательностей граней кости с sides гранями (постоянное зерно — одинаковые всегда). */
export function sequencesOf(sides: number): number[][] {
  let t = TABLES.get(sides)
  if (!t) {
    const rand = mulberry32(0x5eed00 + sides)
    t = Array.from({ length: SEQ_COUNT }, () => oneSequence(sides, rand))
    TABLES.set(sides, t)
  }
  return t
}

/** Кость в руке: своя последовательность, место в ней и шаг смены грани. */
export interface Spinner { seq: number[]; at: number; period: number }

/** Новая кость: случайная последовательность из ста, случайное место, шаг 70–95 мс. */
export function newSpinner(sides: number, rand: () => number = Math.random): Spinner {
  const all = sequencesOf(sides)
  return { seq: all[Math.floor(rand() * all.length)], at: Math.floor(rand() * SEQ_LEN), period: 70 + Math.floor(rand() * 26) }
}

/** Какая грань видна через ms миллисекунд после начала броска. */
export const faceAt = (s: Spinner, ms: number): number => s.seq[(s.at + Math.floor(Math.max(0, ms) / s.period)) % s.seq.length]
