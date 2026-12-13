/**
 * Сведения для газеты «Мир», «Паспорта» и «Бюро» (этап 5в-3): семь культур и пять стран коротко. Родина культуры —
 * строка карты родин «Вестника Академии · спецвыпуск» (reference/lore/vestnik_ru.md); обряды и имена с 13.12 в газете не
 * повторяются — они в самом «Вестнике» (полка в Бюро). Письмо — из «Азбуки семи письменностей», страны — из Письма 5.
 * Только для экрана: правила игры здесь не живут.
 */
import type { Culture } from '../../engine/types.ts'
import { content } from './content.ts'

export interface CultureLore {
  /** Письмо и направление строки («Азбука»); file — образец в public/art/scripts (название культуры её письмом). */
  script: string
  dir: string
  file: string
  home: string
}

export const CULTURE_LORE: Record<Culture, CultureLore> = {
  'Карвенцы': {
    script: 'слоговые квадраты', dir: 'слева направо, строками', file: 'karventsy',
    home: 'меловое плато между Талой и Долгой',
  },
  'Олейцы': {
    script: 'овальное письмо', dir: 'слева направо', file: 'oleitsy',
    home: 'озёрная равнина: озёрные на Большом озере, речные по Талой и Ольхе',
  },
  'Сарды': {
    script: 'висячее угловатое письмо', dir: 'слева направо; знаки висят на черте слова', file: 'sardy',
    home: 'приледниковая тундра и лёд',
  },
  'Веллийцы': {
    script: 'картуши', dir: 'сверху вниз внутри картуша, картуши справа налево', file: 'velliitsy',
    home: 'вулканические острова в Тёплом море',
  },
  'Тамирцы': {
    script: 'квадратные глифы', dir: 'слева направо, строками', file: 'tamirtsy',
    home: 'туманные террасы на востоке',
  },
  'Хаддры': {
    script: 'вертикальные колонки', dir: 'сверху вниз, колонки справа налево', file: 'haddry',
    home: 'каньоны и полупустыня в дождевой тени хребта',
  },
  'Эшвины': {
    script: 'вязь', dir: 'справа налево, слово — одна линия', file: 'eshviny',
    home: 'болота и северная тайга',
  },
}

/** Пять стран (Письмо 5): эмблема и валюта. Печатки — public/art/seals/N1–N5 (вырезаны с поля A2), по порядку tables.world.countries. */
export const COUNTRY_LORE: Record<string, { emblem: string; currency: string }> = {
  'Аурелион': { emblem: 'солнце над стеной', currency: 'солн' },
  'Кхарадон': { emblem: 'кристалл в скале', currency: 'кхар' },
  'Горн': { emblem: 'наковальня и искра', currency: 'горнец' },
  'Рассветный Берег': { emblem: 'маяк на заре', currency: 'зорька' },
  'Звёздный Пепел': { emblem: 'падающая звезда и пепел', currency: 'пепл' },
}

const base = (): string => import.meta.env?.BASE_URL ?? '/'

/**
 * Печатка страны с поля; у земель, которых нет на поле, печатки нет. small — для строк газеты (до 32 px):
 * без надписи по кругу и с толстыми линиями (N1s–N5s), иначе печатка в 20 px — бледный кружок.
 */
export function sealUrl(name: string, small = false): string | undefined {
  const i = content.tables.world.countries.findIndex((c) => c.name === name)
  return i >= 0 && i < 5 ? `${base()}art/seals/N${i + 1}${small ? 's' : ''}.svg` : undefined
}

/** Полное имя страны («Неугасимый Оплот Аурелион»). */
export const countryFull = (name: string): string => content.tables.world.countries.find((c) => c.name === name)?.full ?? name

export const scriptUrl = (culture: Culture): string => `${base()}art/scripts/${CULTURE_LORE[culture].file}.webp`

/** Страницы «Азбуки семи письменностей» (A0 — общие правила, A1–A7 — письмена по порядку культур). */
export const azbukaUrl = (page: number): string => `${base()}art/azbuka/A${page}.webp`
