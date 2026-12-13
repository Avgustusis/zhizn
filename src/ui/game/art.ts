/**
 * Иллюстрации игры (docs/ART.md): что показывать для расы, предмета, места рынка, решения Рынка молодости.
 * Пути — относительно public/art без расширения («links/C25»); адрес собирает экран (artUrl).
 * Правило кодов: номер — порядковый номер предмета в своём виде в items.json (проверено на Z, T, K; связи, статусы и дела
 * подтвердил соавтор 29.11). «Верхи» и «Дно» — без картинок: на экране это носители сведений (Август, 03.12).
 */
import type { Item } from '../../data/schema.ts'

export const artUrl = (path: string, base = import.meta.env?.BASE_URL ?? '/'): string => `${base}art/${path}.webp`

const pad = (n: number) => String(n).padStart(2, '0')

/** Портреты рас: R01–R07 (лорбук, Письмо 2). */
export const RACE_ART: Record<string, string> = { 'Лирены': 'R01', 'Тальвы': 'R02', 'Сэйны': 'R03', 'Ванэи': 'R04', 'Кессы': 'R05', 'Ориды': 'R06', 'Аэлы': 'R07' }
/** Класс — в имени файла портрета (tools/portraits.py). */
const CLASS_SLUG: Record<string, string> = { 'Народ': 'narod', 'Армия': 'armiya', 'Полиция': 'policiya', 'Интеллигенция': 'intelligenciya', 'Мафия': 'mafiya', 'Олигархи': 'oligarhi' }
/**
 * Фото в деле (Август, 13.12): раса, пол и возраст. Детство — ребёнок, Юность — юный, Молодость и Зрелость — взрослый
 * в одежде своего класса, Старость и Древность — пожилой. Гравюры — public/art/portraits (tools/portraits.py).
 */
export function portraitOf(p: { race: string; sex: 'м' | 'ж'; seg: number; cls: string }): string | undefined {
  const code = RACE_ART[p.race]
  if (!code) return undefined
  const age = p.seg <= 0 ? 'child' : p.seg === 1 ? 'youth' : p.seg <= 3 ? `adult-${CLASS_SLUG[p.cls] ?? 'narod'}` : 'old'
  return `portraits/${code}/${p.sex === 'ж' ? 'f' : 'm'}-${age}`
}

/** «Своё дело»: F01–F22; у малых и растущих дел две картинки — малое и выросшее (соавтор, 29.11). */
const BUSINESS_ART: Record<string, string[]> = {
  'Точка на рынке': ['F01', 'F02'], 'Ремонт обуви': ['F03', 'F04'], 'Кафе на углу': ['F05', 'F06'], 'Мастерская': ['F07'], 'Кооператив': ['F08'],
  'Своя бригада': ['F09'], 'Крупное предприятие': ['F10'], 'Серый импорт': ['F11'], 'Рекет': ['F12'], 'Фермерское хозяйство': ['F13', 'F14'],
  'Винокурня': ['F15'], 'Венчурная фирма': ['F16', 'F17'], 'Частная лаборатория': ['F18'], 'Клиника радикальной хирургии': ['F19'], 'ЧВК': ['F20'],
  'Незаконные препараты': ['F21'], 'Невольничий рынок': ['F22'],
}

/**
 * Места рынка и здания «Города»: M01–M29 (макет соавтора Market; M22–M28 — здания знакомств). Номера — как P01–P29
 * на поле «Город» 820 × 632 мм: M26 — отделение полиции, у вокзала — поезд M08, как у «Путешествия» (Август, 06.12).
 */
export const PLACE_ART: Record<string, string> = {
  'Больница': 'M01', 'Психолог': 'M02', 'Спортзал': 'M03', 'Курсы': 'M04', 'Салон красоты': 'M05', 'Банк': 'M06', 'Семья': 'M07', 'Путешествие': 'M08',
  'Хобби': 'M09', 'Храм': 'M10', 'Фонд': 'M11', 'Заповедник': 'M12', 'Обряд культуры': 'M13', 'Бар': 'M14', 'Казино': 'M15', 'Бордель': 'M16', 'Лотерея': 'M17',
  'Микрозаймы': 'M18', 'Притон': 'M19', 'Обжорство': 'M20', 'Двор': 'M21', 'Завод': 'M22', 'Барахолка': 'M23', 'Порт и склады': 'M24', 'Военная часть': 'M25',
  'Отделение полиции': 'M26', 'Вокзал': 'M08', 'Офисы': 'M27', 'Галерея': 'M28', 'Контора': 'M29',
}
export const placeArt = (place: string | undefined): string | undefined => (place && PLACE_ART[place] ? `market/${PLACE_ART[place]}` : undefined)

/** Имя места на экране: в движке — как в правилах настолки, у игрока — как в городе (Август, 04.12). */
const PLACE_TITLE: Record<string, [string, string?]> = { 'Обряд культуры': ['Дом культуры', 'ритуал твоей культуры'] }
export const placeTitle = (place: string): string => PLACE_TITLE[place]?.[0] ?? place
export const placeNote = (place: string): string | undefined => PLACE_TITLE[place]?.[1]

/**
 * Печать — не длиннее двух строк (Август, 03.12): слова делятся на две строки как можно ровнее.
 * «Без документов» → «Без» / «документов»; одно слово — одна строка.
 */
export function stampLines(text: string): string[] {
  const w = text.trim().split(/\s+/)
  if (w.length < 2) return [text.trim()]
  let best = [text]
  let worst = Infinity
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i).join(' ')
    const b = w.slice(i).join(' ')
    const m = Math.max(a.length, b.length)
    if (m < worst) { worst = m; best = [a, b] }
  }
  return best
}

/** Рынок молодости: Y01–Y12 по порядку макета соавтора YouthMarket. */
const YOUTH_ART: Record<string, string> = {
  'армия': 'Y01', 'искусство': 'Y02', 'побег': 'Y03', 'банда': 'Y04', 'протест': 'Y05', 'брак': 'Y06', 'стартап': 'Y07', 'заработки': 'Y08',
  'вера': 'Y09', 'спорт': 'Y10', 'учёба': 'Y11', 'кутёж': 'Y12',
}
export const youthArt = (actionId: string): string | undefined => {
  const code = YOUTH_ART[actionId.replace(/^молодость-/, '')]
  return code ? `youth/${code}` : undefined
}

/** Носители сведений вместо картинки — «Верхи» и «Дно». */
export type DocKind = 'fax' | 'phone' | 'morse' | 'cipher' | 'card'
const DOC_KINDS: DocKind[] = ['fax', 'phone', 'morse', 'cipher', 'card']
/** Вид носителя — от имени предмета, всегда один и тот же для одного предмета. */
export function docKindOf(name: string): DocKind {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return DOC_KINDS[h % DOC_KINDS.length]
}

export type ItemLook = { img: string } | { doc: DocKind } | { stamp: true } | { none: true }

/**
 * Как выглядит предмет: картинка (код по порядку в своём виде), носитель сведений («Верхи», «Дно»), штамп (стигмы,
 * отметки планшета) или ничего. spouse — сторона «Супруг(а)» у двусторонних карт партнёра; grown — выросшее малое дело.
 */
/**
 * Вещи, у которых картинка не по порядку данных: в папке T16 — ружьё, T17 — надел, T18 — шкаф, T19 — сигареты,
 * T20 — настойка (Август 07.12: у «Надела на оттаявшей земле» было ружьё). Остальные — по порядку.
 */
const THING_ART: Record<string, string> = {
  'Ружьё охотника': 'T16', 'Надел на оттаявшей земле': 'T17', 'Книжный шкаф': 'T18', 'Блок сигарет «Ледник»': 'T19', 'Ящик кувшинковой настойки': 'T20',
}

export function itemLook(items: Item[], name: string, opts: { spouse?: boolean; grown?: boolean } = {}): ItemLook {
  const item = items.find((x) => x.name === name)
  if (!item) return { none: true }
  if (item.deck === 'Верхи' || item.deck === 'Дно') return { doc: docKindOf(name) }
  const index = (pred: (x: Item) => boolean) => items.filter(pred).findIndex((x) => x.name === name)
  switch (item.kind) {
    case 'знакомый': return { img: `acquaintances/Z${pad(index((x) => x.kind === 'знакомый') + 1)}` }
    case 'вещь': return { img: `things/${THING_ART[name] ?? `T${pad(index((x) => x.kind === 'вещь') + 1)}`}` }
    case 'козырь': return { img: `trumps/K${pad(index((x) => x.kind === 'козырь' && x.deck === 'каталог') + 1)}` }
    case 'статус': return { img: `statuses/S${pad(index((x) => x.kind === 'статус') + 1)}` }
    case 'связь': {
      // Партнёр / Супруг(а) — шесть двусторонних карт, по паре картинок: C01/C02 … C11/C12; дальше по порядку с C13.
      const i = index((x) => x.kind === 'связь')
      if (i < 6) return { img: `links/C${pad(2 * i + (opts.spouse ? 2 : 1))}` }
      return { img: `links/C${pad(i + 7)}` }
    }
    case 'дело': {
      const codes = BUSINESS_ART[name]
      if (!codes) return { none: true }
      return { img: `places/${opts.grown && codes[1] ? codes[1] : codes[0]}` }
    }
    case 'стигма': return { stamp: true }
    default: return item.deck === 'планшет' ? { stamp: true } : { none: true }
  }
}

/** Плашечные краски колод («Стиль и сеттинг»). */
export const DECK_COLORS: Record<string, string> = {
  'возраст': '#B8862F', 'отношения': '#A8322B', 'культура': '#4E6B4A', 'страна': '#2F4A6B', 'развилка': '#5E5470', 'судьба': '#B39A5B',
  'смута': '#6B2A22', 'мир': '#23304A', 'тюрьма': '#5C6670', 'психбольница': '#9DB7A5', 'кабала': '#7A5A36', 'класс': '#6E6A4E', 'фронт': '#4F5D3A',
}
export const DECK_NAMES: Record<string, string> = {
  'возраст': 'Возраст', 'отношения': 'Отношения', 'культура': 'Культура', 'страна': 'Страна', 'развилка': 'Развилка', 'судьба': 'Судьба', 'смута': 'Смута',
  'мир': 'Мир', 'тюрьма': 'Тюрьма', 'психбольница': 'Психбольница', 'кабала': 'Кабала', 'класс': 'Класс', 'фронт': 'Фронт',
}
/** Техника иллюстрации колоды («Иллюстрации: пять техник»). */
export const DECK_TECHNIQUE: Record<string, string> = {
  'возраст': 'чёрно-белое фото', 'отношения': 'чёрно-белое фото', 'культура': 'гравюра', 'судьба': 'гравюра', 'страна': 'агитплакат', 'класс': 'агитплакат',
  'смута': 'агитплакат', 'мир': 'кадр с кассеты', 'тюрьма': 'документ', 'психбольница': 'документ', 'кабала': 'документ', 'развилка': 'документ', 'фронт': 'чёрно-белое фото',
}
export const deckBase = (deck: string): string => deck.split('.')[0]

/**
 * Заглушки картинок карт событий (Август и соавтор, 13.12; только цифровая версия): 25 общих сцен, по пять на технику —
 * ZF фото, ZP плакат, ZG гравюра, ZD документ, ZK кадр с кассеты (public/art/stubs, обрезаны до 2 : 1). Каждой колоде —
 * подходящие сцены; карта берёт свою по номеру id, поэтому у одной карты картинка всегда одна и та же.
 */
const STUBS: Record<string, string[]> = {
  'возраст': ['ZF1', 'ZF2', 'ZF4', 'ZF5'], 'отношения': ['ZF1', 'ZF2', 'ZF4', 'ZF5'], 'фронт': ['ZF3', 'ZF5'],
  'класс': ['ZP1', 'ZP3'], 'класс.юность': ['ZP1', 'ZP2', 'ZP3'], 'страна': ['ZP2', 'ZP4'], 'смута': ['ZP5', 'ZP4'],
  'культура': ['ZG1', 'ZG2', 'ZG3', 'ZG5'], 'судьба': ['ZG4', 'ZG3'],
  'тюрьма': ['ZD3', 'ZD1'], 'психбольница': ['ZD2', 'ZD1'], 'кабала': ['ZD4'], 'развилка': ['ZD5', 'ZD1', 'ZD2'],
  'мир': ['ZK1', 'ZK2', 'ZK3', 'ZK4', 'ZK5'],
}
/** Заглушка карты: колода (у «Класса семьи» — свои сцены) и id карты → путь в public/art. */
export function stubFor(deck: string, id: string): string | undefined {
  const pool = STUBS[deck.startsWith('класс.юность') ? 'класс.юность' : deckBase(deck)]
  if (!pool) return undefined
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return `stubs/${pool[h % pool.length]}`
}

/** Геральдические цвета стран («Стиль и сеттинг», «Страны»). */
export const COUNTRY_COLORS: Record<string, string> = {
  'Аурелион': '#C9A13B', 'Кхарадон': '#7D8791', 'Горн': '#C2562B', 'Рассветный Берег': '#3C8C8F', 'Звёздный Пепел': '#3E3557',
  'Ирменхольд': '#7A8B4E', 'Чаша Семи Ветров': '#6E9CC4',
}
export const countryColor = (name: string): string => COUNTRY_COLORS[name] ?? '#6B655C'

/** Короткое имя страны для часов: «Рассветный Берег» → «Рас.Б». */
export function countryShort(name: string): string {
  const w = name.split(/\s+/)
  return w.length > 1 ? `${w[0].slice(0, 3)}.${w[1][0]}` : name.length > 5 ? name.slice(0, 4) : name
}

