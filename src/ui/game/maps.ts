/**
 * Папка «Карты» в шкафу Бюро (Август, 10.12): три карты артефакта «Жизнь — книга правил и карты» под их новыми именами.
 * Картинки и справки по местам собирает tools/map-images.ts из выгрузок HTML; заголовки — с картушей самих карт.
 */

export interface MapSheet {
  /** Имя файла в public/art/maps и выгрузки «<…> - Карта <file>.html». */
  code: string
  file: string
  /** Ярлык в папке — новое имя карты (Август, 10.12). */
  label: string
  title: string
  sub: string
  /** Поле карты в пикселях выгрузки (картинка — ×2). */
  width: number
  height: number
  /** Справки Бюро по местам (только у политико-экономической). */
  places?: boolean
  /** Легенда в боковой панели выгрузки. */
  legend?: boolean
}

export const MAPS: MapSheet[] = [
  {
    code: 'obitaemye', file: 'политико-экономическая', label: 'Политико-экономическая',
    title: 'Обитаемые земли', sub: 'общегражданская карта, лист 3 из 11 · центральный пояс · год Счёта 311',
    width: 1400, height: 990, places: true, legend: true,
  },
  {
    code: 'zemlya', file: 'географо-антропологическая', label: 'Географо-антропологическая',
    title: 'Земля и люди', sub: 'географо-антропологическая карта, лист 3 из 11 · природные зоны и родины культур',
    width: 1400, height: 990, legend: true,
  },
  {
    code: 'komissiya', file: 'историко-военная', label: 'Историко-военная',
    title: 'Рабочая карта № 7', sub: 'Комиссия по разграничению Обитаемых земель · лист 3 из 11 · год Счёта 251, четвёртый месяц',
    width: 1400, height: 990,
  },
]

/** Справка Бюро переписи о месте (reference/lore/places_ru.json). */
export interface Place {
  name: string
  /** «Столица», «Город культуры», «Город», «Городок», «Деревня», «Стойбище», «Колония», «Станция»… */
  kind: string
  country: string
  /** Цвет страны на карте. */
  cc: string
  x: number
  y: number
  culture: string
  note: string
  cur: string
  facts: { k: string; v: string }[]
}

export type Places = Record<string, Place>

/** Места по странам в порядке карты; внутри страны — столица, города культуры, города, дальше остальное. */
const RANK = ['Столица', 'Город культуры', 'Город', 'Городок']
export function placesByCountry(pl: Places): [string, [string, Place][]][] {
  const groups = new Map<string, [string, Place][]>()
  for (const [id, p] of Object.entries(pl)) {
    const key = p.country || 'Без страны'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push([id, p])
  }
  const rank = (k: string) => { const i = RANK.indexOf(k); return i < 0 ? RANK.length : i }
  for (const list of groups.values()) list.sort((a, b) => rank(a[1].kind) - rank(b[1].kind))
  return [...groups]
}

export const mapUrl = (code: string, legend = false): string => `${import.meta.env?.BASE_URL ?? '/'}art/maps/${code}${legend ? '-legend' : ''}.webp`
