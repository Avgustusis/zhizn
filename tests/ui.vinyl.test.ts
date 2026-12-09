import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { IDEOLOGIES } from '../src/data/schema.ts'
import { CIPHERS, slotAt } from '../src/ui/game/morse.ts'
import { STATIONS } from '../src/ui/game/radio.ts'
import { BUREAU_GREY, BUREAU_RECORD, clock, CULTURE_BANDS, hush, IDEO_COLOR, LABELS, luminance, paintOf, recordsWord, sleeves } from '../src/ui/game/vinyl.ts'

describe('Полка пластинок в шкафу Бюро (Август, 09.12)', () => {
  it('на полке — все записанные треки радио, по конвертам станций; служебная — последней, пустых конвертов нет', () => {
    const all = sleeves()
    const files = STATIONS.filter((st) => st.kind !== 'бюро').map((st) => readdirSync(`src/assets/radio/${st.code}`, { withFileTypes: true }).filter((f) => f.isFile()).length)
    expect(all.filter((sl) => sl.st.kind !== 'бюро').reduce((n, sl) => n + sl.tracks.length, 0)).toBe(files.reduce((a, b) => a + b, 0))
    expect(all.at(-1)!.st.kind).toBe('бюро')
    expect(all.at(-1)!.tracks).toEqual([BUREAU_RECORD])
    expect(all.every((sl) => sl.tracks.length > 0)).toBe(true)
    // Названия пластинок — те же, что в эфире.
    const liberal = all.find((sl) => sl.st.code === 'liberal')!
    expect(liberal.tracks.map((t) => t.title)).toEqual(liberal.st.tracks.slice(0, liberal.tracks.length))
    // Особая редакция в эфире редкая, а на полке стоит как все.
    expect(all.find((sl) => sl.st.code === 'statesoc')!.tracks.some((t) => t.id === '02b')).toBe(true)
    // Пять «04» от 09.12.
    for (const code of ['liberal', 'socdem', 'nation', 'theo', 'statesoc']) expect(all.find((sl) => sl.st.code === code)!.tracks.some((t) => t.id === '04'), code).toBe(true)
  })

  it('конверты подписаны рукой Предшественника — не именами станций и все по-разному', () => {
    for (const st of STATIONS) {
      expect(LABELS[st.code], st.code).toBeTruthy()
      expect(LABELS[st.code].toLowerCase()).not.toContain(st.name.toLowerCase())
    }
    expect(new Set(Object.values(LABELS)).size).toBe(STATIONS.length)
  })

  it('пластинка — цвета строя (жетоны соавтора); служебная — серая; «культурная» — все цвета строёв без серого, от светлого с краю к тёмному у яблока', () => {
    expect(Object.keys(IDEO_COLOR).sort()).toEqual([...IDEOLOGIES].sort())
    expect(new Set(Object.values(IDEO_COLOR)).size).toBe(IDEOLOGIES.length)
    expect(paintOf(STATIONS.find((st) => st.ideology === 'Госсоциализм')!)).toEqual({ kind: 'цвет', color: '#C0282D' })
    expect(paintOf(STATIONS.find((st) => st.kind === 'бюро')!)).toEqual({ kind: 'цвет', color: BUREAU_GREY })
    const culture = paintOf(STATIONS.find((st) => st.kind === 'культура')!)
    expect(culture).toEqual({ kind: 'полосы', colors: CULTURE_BANDS })
    expect(CULTURE_BANDS).toHaveLength(IDEOLOGIES.length)
    expect(CULTURE_BANDS).not.toContain(BUREAU_GREY)
    for (let i = 1; i < CULTURE_BANDS.length; i++) expect(luminance(CULTURE_BANDS[i - 1])).toBeGreaterThanOrEqual(luminance(CULTURE_BANDS[i]))
    expect(CULTURE_BANDS[0]).toBe(IDEO_COLOR['Либеральная демократия'])
    expect(luminance('#FFFFFF')).toBeCloseTo(1)
    expect(luminance('#000000')).toBe(0)
  })

  it('подписи: число пластинок и время трека', () => {
    expect([1, 2, 4, 5, 11, 12, 21, 22, 25].map(recordsWord)).toEqual(['1 пластинка', '2 пластинки', '4 пластинки', '5 пластинок', '11 пластинок', '12 пластинок', '21 пластинка', '22 пластинки', '25 пластинок'])
    expect(clock(172.8)).toBe('2:52')
    expect(clock(5)).toBe('0:05')
    expect(clock(NaN)).toBe('—:——')
  })

  it('флажок «в кабинете проигрыватель»: полка ставит, приёмник слышит; повтор не будит зря', () => {
    const seen: boolean[] = []
    const off = hush.subscribe(() => seen.push(hush.get()))
    hush.set(true)
    hush.set(true)
    hush.set(false)
    off()
    hush.set(true)
    hush.set(false)
    expect(seen).toEqual([true, false])
  })

  it('без новостей эфир идёт шифровками подряд — каждая своя (пластинка служебной волны, начало партии)', () => {
    const texts = [0, 1, 2, 3].map((i) => slotAt(i, []).text)
    expect(new Set(texts).size).toBe(4)
    expect(texts[0]).toBe(CIPHERS[0])
    expect(slotAt(CIPHERS.length, []).text).toBe(CIPHERS[0])
  })

  it('пластинка крутится только при игле на ней и встаёт, где была; полка — в шкафу; радио молчит, пока она открыта', () => {
    const css = readFileSync('src/ui/game/tabs.css', 'utf-8')
    expect(css).toMatch(/\.g-vinyl-rot \{[^}]*animation: g-vinyl-spin [^;]*paused/)
    expect(css).toMatch(/\.g-vinyl-disc\.spin \.g-vinyl-rot \{ animation-play-state: running; \}/)
    const bureau = readFileSync('src/ui/game/Bureau.tsx', 'utf-8')
    expect(bureau).toContain("['пластинки', 'Пластинки']")
    const radio = readFileSync('src/ui/game/Radio.tsx', 'utf-8')
    expect(radio).toMatch(/if \(hushed && speaker\.st\) staticBurst\(/)
  })
})
