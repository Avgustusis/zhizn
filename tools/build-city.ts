/**
 * Город: здания и колоды знакомств — src/data/city.json.
 *   npx tsx tools/build-city.ts
 * Здания и кольца — из таблицы «Здания» концепции (раздел «Город и знакомства»),
 * встречи — из reference/docs/acquaintances.md. Полюса характера пишутся в документе в дательном падеже
 * («к Усердию»), в данных — именем полюса («Усердие»).
 * Варианты ответа словами (Август, 04.12, этап 5в-6) — из src/data/meetings.md: на каждый полюс встречи
 * и на шаг к нулю по каждой её оси; сборка останавливается, если варианта нет, он лишний или название не то.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { CityFile, CHAR_AXES, CHAR_POLES, charAxisName } from '../src/data/schema.ts'
import { readTable } from './events-md.ts'
import { compactJson } from './json-compact.ts'

const concept = readFileSync('reference/docs/concept.md', 'utf8')
const acq = readFileSync('reference/docs/acquaintances.md', 'utf8')

/** Дательный падеж полюса → полюс. */
const DATIVE: Record<string, (typeof CHAR_POLES)[number]> = {
  'Самолюбию': 'Самолюбие', 'Скромности': 'Скромность', 'Хватке': 'Хватка', 'Щедрости': 'Щедрость',
  'Влюбчивости': 'Влюбчивость', 'Верности': 'Верность', 'Соперничеству': 'Соперничество', 'Участию': 'Участие',
  'Аппетиту': 'Аппетит', 'Мере': 'Мера', 'Вспыльчивости': 'Вспыльчивость', 'Выдержке': 'Выдержка',
  'Беспечности': 'Беспечность', 'Усердию': 'Усердие',
}
/** Большой обмен есть только здесь (ответы автора 13.11; концепция, таблица «Места»). */
const BIG = ['Больница', 'Психолог', 'Храм', 'Фонд', 'Заповедник']

// ── Здания из концепции: «Завод (Работа)» — здание и точка рынка; без скобок — имя здания и есть точка ──
const RINGS = { 'Окраина': 'окраина', 'Середина': 'середина', 'Центр': 'центр', 'За городом': 'за городом' } as const
const buildings: { name: string; ring: (typeof RINGS)[keyof typeof RINGS]; market?: string; deck: boolean }[] = []
for (const row of readTable(concept, '### Здания')) {
  const ring = RINGS[row['Кольцо'] as keyof typeof RINGS]
  if (!ring) throw new Error(`неизвестное кольцо: ${row['Кольцо']}`)
  for (const [col, deck] of [['Здания с колодой знакомств', true], ['Точки рынка без колоды', false]] as const) {
    if (row[col] === '—') continue
    for (const part of row[col].split(/,\s*(?![^(]*\))/)) {
      const m = part.trim().match(/^(.+?)(?: \((.+)\))?$/)!
      buildings.push({ name: m[1], ring, deck, ...(m[2] ? { market: m[2].split(';')[0] } : {}) })
    }
  }
}

// ── Встречи ──
const lines = acq.split('\n')
const decks: Record<string, unknown[]> = {}
const points: Record<string, string> = {}
const about: Record<string, string> = {}
for (let i = 0; i < lines.length; i++) {
  const h = lines[i].match(/^### (.+?)(?: · точка рынка «(.+)»)?$/)
  if (!h) continue
  const name = h[1]
  if (h[2]) points[name] = h[2]
  about[name] = lines.slice(i + 1).find((l) => l.trim() && !l.startsWith('|'))!.trim()
  decks[name] = readTable(lines.slice(i).join('\n'), lines[i]).map((r) => {
    const poles = r['Характер: шаг к…'].split(' или ').map((x) => DATIVE[x.trim()])
    if (poles.length !== 2 || poles.some((x) => !x)) throw new Error(`${name} № ${r['№']}: полюса «${r['Характер: шаг к…']}»`)
    return { n: Number(r['№']), title: r['Встреча'], text: r['Текст'], poles, ...(r['📇'] ? { acquaintance: true } : {}) }
  })
}

// ── Варианты ответа словами: «## Здание», строки «| № | Встреча | Шаг | Предложение |» ──
type Words = { title: string; say: Record<string, string>; zero: Record<string, string> }
const said: Record<string, Map<number, Words>> = {}
const axisByName = new Map(CHAR_AXES.map((_, i) => [charAxisName(i), i]))
let at: string | undefined
for (const [i, line] of readFileSync('src/data/meetings.md', 'utf8').split('\n').entries()) {
  const where = `meetings.md:${i + 1}`
  if (/^# /.test(line)) { at = undefined; continue }
  const h = line.match(/^## (.+)$/)
  if (h) {
    at = h[1].trim()
    if (said[at]) throw new Error(`${where}: здание «${at}» второй раз`)
    said[at] = new Map()
    continue
  }
  if (!at || !/^\|\s*\d/.test(line)) continue
  const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
  if (cells.length !== 4) throw new Error(`${where}: ${cells.length} ячеек вместо 4`)
  const [n, title, step, text] = cells
  const w = said[at].get(Number(n)) ?? { title, say: {}, zero: {} }
  said[at].set(Number(n), w)
  if (w.title !== title) throw new Error(`${where}: у встречи № ${n} два названия: «${w.title}» и «${title}»`)
  const zero = step.match(/^к нулю: (.+)$/)
  const pole = DATIVE[step.replace(/^к /, '')]
  if (zero ? !axisByName.has(zero[1]) : !step.startsWith('к ') || !pole) throw new Error(`${where}: шаг «${step}»`)
  const into = zero ? w.zero : w.say
  const key = zero ? zero[1] : pole
  if (into[key]) throw new Error(`${where}: «${step}» у встречи № ${n} второй раз`)
  into[key] = text
}
for (const [name, cards] of Object.entries(decks) as [string, { n: number; title: string; poles: string[]; say?: object; zero?: object }[]][]) {
  const words = said[name]
  if (!words) throw new Error(`meetings.md: нет здания «${name}»`)
  for (const m of cards) {
    const w = words.get(m.n)
    const axes = [...new Set(m.poles.map((p) => CHAR_AXES.findIndex((a) => (a as readonly string[]).includes(p))))].map(charAxisName)
    const lack = [...m.poles.filter((p) => !w?.say[p]).map((p) => `к ${p}`), ...axes.filter((a) => !w?.zero[a]).map((a) => `к нулю: ${a}`)]
    if (!w || lack.length) throw new Error(`meetings.md, ${name} № ${m.n} «${m.title}»: нет вариантов ${lack.join(', ')}`)
    if (w.title !== m.title) throw new Error(`meetings.md, ${name} № ${m.n}: «${w.title}», а в колоде «${m.title}»`)
    const extra = [...Object.keys(w.say).filter((p) => !m.poles.includes(p)), ...Object.keys(w.zero).filter((a) => !axes.includes(a))]
    if (extra.length) throw new Error(`meetings.md, ${name} № ${m.n} «${m.title}»: лишние варианты ${extra.join(', ')}`)
    m.say = Object.fromEntries(m.poles.map((p) => [p, w.say[p]]))
    m.zero = Object.fromEntries(axes.map((a) => [a, w.zero[a]]))
    words.delete(m.n)
  }
  if (words.size) throw new Error(`meetings.md, ${name}: встреч ${[...words.keys()].join(', ')} нет в колоде`)
  delete said[name]
}
if (Object.keys(said).length) throw new Error(`meetings.md: зданий ${Object.keys(said).join(', ')} нет среди колод`)

const out = CityFile.parse({
  buildings: buildings.map((b) => {
    const cards = decks[b.name]
    if (b.deck && !cards) throw new Error(`у здания «${b.name}» нет колоды в acquaintances.md`)
    // Точка рынка: в скобках у концепции; иначе — из заголовка колоды; иначе здание без колоды само и есть точка.
    const market = b.market ?? points[b.name] ?? (b.deck ? undefined : b.name)
    return {
      id: b.name, name: b.name, ring: b.ring,
      ...(market ? { market } : {}),
      ...(BIG.includes(market ?? '') || BIG.includes(b.name) ? { big: true } : {}),
      ...(cards ? { about: about[b.name], deck: cards } : {}),
    }
  }),
})
const extra = Object.keys(decks).filter((d) => !buildings.some((b) => b.name === d))
if (extra.length) throw new Error(`колоды без здания в концепции: ${extra.join(', ')}`)
writeFileSync('src/data/city.json', compactJson(out) + '\n')
const withDeck = out.buildings.filter((b) => b.deck)
const variants = withDeck.flatMap((b) => b.deck!).reduce((s, c) => s + Object.keys(c.say ?? {}).length + Object.keys(c.zero ?? {}).length, 0)
console.log(`город: ${out.buildings.length} зданий, с колодой ${withDeck.length}, встреч ${withDeck.reduce((s, b) => s + b.deck!.length, 0)}, с 📇 ${withDeck.reduce((s, b) => s + b.deck!.filter((c) => c.acquaintance).length, 0)}, вариантов словами ${variants}`)
for (const b of out.buildings) console.log(`  ${b.ring.padEnd(10)} ${b.name}${b.market ? ` → ${b.market}` : ''}${b.big ? ' ■▲' : ''}${b.deck ? ` [${b.deck.length}]` : ''}`)
