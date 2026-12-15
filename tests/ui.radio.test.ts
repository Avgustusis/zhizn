import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { IDEOLOGIES } from '../src/data/schema.ts'
import { Engine } from '../src/engine/engine.ts'
import type { Ideo, Player } from '../src/engine/types.ts'
import { bulletin, bureauNews, DIAL, entryPoint, jammedNews, msToHour, nextTrack, onAir, RADIO_ITEM, specialMoments, STATIONS, stationByCode, tracksOf, tuned, tunedShared, tunerOf } from '../src/ui/game/radio.ts'
import { beats, CIPHERS, MORSE, slotAt, toMorse } from '../src/ui/game/morse.ts'
import { wires } from '../src/ui/game/world.ts'

const content = loadContent()

/** Один игрок, первый ход ещё не сделан; страны мира — с заданными строями. */
function lab(ideologies: Ideo[], start: 'dice' | 'tale' = 'dice'): { e: Engine; p: Player } {
  const e = new Engine(content, { span: 'one', start: 'dice', seed: 2, seats: [{ name: '№ 100 «Игрок»' }] }, { checkpoints: false })
  while (e.pending && e.pending.type !== 'ход') e.answer(e.pending.options.find((o) => !o.off)!.id)
  e.state.config.start = start
  e.state.world.countries.forEach((c, i) => { c.ideology = ideologies[i % ideologies.length] })
  const p = e.state.players[0]
  p.country = 0
  return { e, p }
}
/** Станции строёв, что ловятся (служебная волна Бюро и культурная — отдельно). */
const on = (rows: ReturnType<typeof tunerOf>['rows']) => rows.filter((r) => r.on && r.st.ideology).map((r) => r.st.ideology).sort()
const IDEO_STATIONS = STATIONS.filter((st) => st.ideology)

describe('Радио «Общая волна» (5в-4): станции', () => {
  it('десять станций — по одной на каждый строй, плюс служебная волна Бюро и «Семь земель»; коды, имена и частоты разные, шкала 88–108', () => {
    expect(IDEO_STATIONS.map((st) => st.ideology).sort()).toEqual([...IDEOLOGIES].sort())
    expect(STATIONS.filter((st) => st.kind).map((st) => st.code).sort()).toEqual(['bureau', 'culture'])
    for (const key of ['code', 'name', 'freq'] as const) expect(new Set(STATIONS.map((st) => st[key])).size).toBe(12)
    const freqs = DIAL.map((st) => parseFloat(st.freq.replace(',', '.')))
    expect(freqs).toEqual([...freqs].sort((a, b) => a - b))
    for (const f of freqs) expect(f >= 87.5 && f <= 108).toBe(true)
  })

  it('имя станции рождено строем: в нём нет ни страны, ни названия строя; у каждой — не меньше десяти разных треков', () => {
    const countries = content.tables.world.countries.map((c) => c.name)
    for (const st of IDEO_STATIONS) {
      for (const c of countries) expect(st.name).not.toContain(c)
      for (const w of st.ideology!.split(' ')) expect(st.name.toLowerCase()).not.toContain(w.toLowerCase().slice(0, 6))
      expect(new Set(st.tracks).size).toBe(st.tracks.length)
      expect(st.tracks.length).toBeGreaterThanOrEqual(10)
      expect(st.slogan.length).toBeGreaterThan(5)
    }
  })
})

describe('Радио (5в-4): что ловит приёмник — решение Августа 04.12', () => {
  it('«Быль»: только станции строёв, что есть в мире; своя помечена', () => {
    const { e, p } = lab(['Либеральная демократия', 'Либеральная демократия', 'Технократия', 'Клептократия', 'Вольница'])
    const t = tunerOf(e.state, p)
    expect(t.locked).toBe(false)
    expect(t.home?.code).toBe('liberal')
    expect(on(t.rows)).toEqual(['Вольница', 'Клептократия', 'Либеральная демократия', 'Технократия'])
    expect(t.rows.find((r) => r.st.code === 'liberal')?.air).toBe('дома')
    expect(t.rows.find((r) => r.st.code === 'techno')?.where).toEqual([e.state.world.countries[2].name])
    expect(t.rows.find((r) => r.st.code === 'theo')?.air).toBe('нет в мире')
    expect(tuned(t, 'klepto')?.code).toBe('klepto')
    expect(tuned(t, 'theo')?.code).toBe('liberal') // такого строя нет — своя станция
    expect(tuned(t, undefined)?.code).toBe('liberal')
    // Правило — словами мира, без названий режимов (Август, 06.12).
    expect(t.rule).toBe('Вы в были, а не в сказке, чтобы радио ловило все эфиры, даже тех, которых нет в мире.')
  })

  it('«Быль», диктатура: станция одна — своя, её можно только выключить; чужие глушат', () => {
    for (const dict of content.tables.social.dictatorships) {
      const { e, p } = lab([dict, 'Технократия', 'Вольница', 'Клептократия', 'Технократия'])
      const t = tunerOf(e.state, p)
      expect(t.locked, dict).toBe(true)
      expect(on(t.rows)).toEqual([dict])
      expect(t.rows.find((r) => r.st.code === 'techno')?.air).toBe('глушат')
      expect(t.rows.find((r) => r.st.code === 'socdem')?.air).toBe('нет в мире')
      expect(tuned(t, 'techno')?.ideology).toBe(dict)
      expect(t.rule).toMatch(/служебную волну/)
      // Служебную волну Бюро диктатуры не глушат (Август, 07.12).
      expect(t.rows.find((r) => r.st.code === 'bureau')?.on).toBe(true)
      expect(tuned(t, 'bureau')?.code).toBe('bureau')
    }
  })

  it('«Радиоприёмник «Общая волна»» ловит то, что глушат: в диктатуре слышны все станции мира', () => {
    const { e, p } = lab(['Полицейское государство', 'Технократия', 'Вольница', 'Клептократия', 'Технократия'])
    p.items.push({ uid: 900, name: RADIO_ITEM })
    const t = tunerOf(e.state, p)
    expect(t.locked).toBe(false)
    expect(on(t.rows)).toEqual(['Вольница', 'Клептократия', 'Полицейское государство', 'Технократия'])
    expect(t.rule).toMatch(/под одеялом/)
  })

  it('«Одна станция на всех» (15.12): станция держится и там, где её глушат или где её строя нет; не выбрана — своя', () => {
    const { e, p } = lab(['Полицейское государство', 'Технократия', 'Вольница', 'Клептократия', 'Технократия'])
    const t = tunerOf(e.state, p)
    expect(t.locked).toBe(true)
    expect(tuned(t, 'techno')?.ideology).toBe('Полицейское государство')
    expect(tunedShared(t, 'techno')?.code).toBe('techno')
    expect(tunedShared(t, 'theo')?.code).toBe('theo')
    expect(tunedShared(t, undefined)?.ideology).toBe('Полицейское государство')
  })

  it('«Сказка»: все десять станций всегда, даже в диктатуре', () => {
    const { e, p } = lab(['Военная диктатура', 'Военная диктатура', 'Военная диктатура', 'Военная диктатура', 'Военная диктатура'], 'tale')
    const t = tunerOf(e.state, p)
    expect(t.locked).toBe(false)
    expect(t.rows.filter((r) => r.on).length).toBe(12)
    expect(t.rows.filter((r) => r.air === 'дома').map((r) => r.st.code)).toEqual(['military'])
    expect(tuned(t, 'volnica')?.code).toBe('volnica')
    expect(t.rule).toBe('Вы в сказке, а не в были: радио ловит все эфиры, даже тех, которых нет в мире.')
  })
})

describe('Радио (5в-4): сводка и музыка', () => {
  it('сводка Диктора — без кубиков и служебных строк; позывные станции впереди', () => {
    for (const seed of [5, 11]) {
      const e = new Engine(content, { span: 'one', seed, seats: [{ name: '№ 100 «А»' }, { name: '№ 201 «Б»' }] }, { checkpoints: false })
      for (let n = 0; e.pending && n < 100000; n++) e.answer(e.pending.options.filter((o) => !o.off)[n % 2 ? 0 : e.pending.options.filter((o) => !o.off).length - 1].id)
      const ws = wires(e.state.log)
      const said = ws.map(onAir).filter((x): x is string => !!x)
      expect(said.length).toBeGreaterThan(5)
      for (const x of said) expect(x).not.toMatch(/d6|исход|\(стабильность|метка «Фронта»|СЛЕД/)
      const st = stationByCode('theo')!
      expect(bulletin(ws, st)).toMatch(/^«Благовест», 92,7\. Слушай и внимай… Сводка Бюро переписи… /)
    }
  })

  it('приёмник в диктатуре: пойманное из заглушённого — до следующего мирового хода', () => {
    const { e, p } = lab(['Теократия'])
    e.state.log.push({ t: 'текст', p: p.seat, text: 'радио ловит то, что глушат: «Чистка»' })
    expect(jammedNews(e.state, p)).toBe('Чистка')
    expect(bulletin([], stationByCode('theo'), 'Чистка')).toContain('чужая волна: «Чистка»')
    e.state.log.push({ t: 'мир', kind: 'ход', text: 'мировой ход 9' })
    expect(jammedNews(e.state, p)).toBeUndefined()
  })

  it('треки — по номеру файла, с названием станции; «Всё спокойно»: гимн в начале часа, при переключении — как все (08.12)', () => {
    const files = { '/src/assets/radio/police/03.mp3': 'u3', '/src/assets/radio/police/01.mp3': 'u1', '/src/assets/radio/police/02.m4a': 'u2', '/src/assets/radio/theo/07.mp3': 'x' }
    const police = stationByCode('police')!
    const list = tracksOf(police, files)
    expect(list.map((t) => [t.n, t.title, t.url])).toEqual([[1, 'Гимн', 'u1'], [2, 'Тихий вечер дома', 'u2'], [3, 'Всё хорошо', 'u3']])
    const ten = new Date(2026, 11, 4, 10, 5)
    const eleven = new Date(2026, 11, 4, 11, 0)
    expect(nextTrack(police, list, undefined, ten, 10)?.n).toBe(2) // переключились — не с гимна
    expect(nextTrack(police, list, 1, ten, 10)?.n).toBe(2)
    expect(nextTrack(police, list, 2, ten, 10)?.n).toBe(3)
    expect(nextTrack(police, list, 3, ten, 10)?.n).toBe(2) // гимн между часами не звучит
    expect(nextTrack(police, list, 3, eleven, 10)?.n).toBe(1)
    const theo = tracksOf(stationByCode('theo')!, files)
    expect(theo.map((t) => t.title)).toEqual(['Воскресный хор'])
    expect(nextTrack(stationByCode('theo')!, theo, 7, ten)?.n).toBe(7)
    expect(nextTrack(stationByCode('techno')!, [], undefined, ten)).toBeUndefined()
    // Записан только гимн: он звучит при включении и в начале часа, между часами эфир молчит.
    const anthem = list.filter((t) => t.n === 1)
    expect(nextTrack(police, anthem, undefined, ten)?.n).toBe(1)
    expect(nextTrack(police, anthem, 1, ten, 10)).toBeUndefined()
    expect(nextTrack(police, anthem, 1, eleven, 10)?.n).toBe(1)
    expect(msToHour(new Date(2026, 11, 4, 10, 59, 30))).toBe(30_000)
  })

  it('две редакции «Рассвета над плотиной» — разные записи одной семьи; семейная пауза общая для всех станций', () => {
    const dam = stationByCode('statesoc')!
    const files = Object.fromEntries(['01', '02', '02b', '03', '04', '05'].map((f) => [`/src/assets/radio/statesoc/${f}.mp3`, f]))
    const list = tracksOf(dam, files)
    expect(list.map((t) => [t.id, t.title, t.family])).toEqual([
      ['01', 'Утренняя смена', undefined], ['02', 'Рассвет над плотиной', 'rassvet'], ['02b', 'Рассвет над плотиной (хоровая редакция)', 'rassvet'],
      ['03', 'Перевыполнение', undefined], ['04', 'Северная кухня', undefined], ['05', 'Чай после второй смены', undefined],
    ])
    const now = new Date(2026, 11, 6, 12, 0)
    // 6 треков — пауза 2: хоровая не звучит сразу за оркестровой, её очередь — после следующего трека.
    expect(nextTrack(dam, list, '02', now, undefined, ['rassvet'])?.id).toBe('03')
    expect(nextTrack(dam, list, '01', now, undefined, ['rassvet', undefined])?.id).toBe('03')
    expect(nextTrack(dam, list, '01', now, undefined, ['rassvet', undefined, undefined])?.id).toBe('02')
    // Пауза общая: оркестровую сыграли на другой станции перед переключением — здесь хоровая ждёт.
    expect(nextTrack(dam, list, '02', now, undefined, [undefined, 'rassvet'])?.id).toBe('03')
    // В настоящих папках: у «Трудовой зари» обе редакции, у остальных станций — свои треки без семей.
    const real = tracksOf(dam)
    expect(real.filter((t) => t.family === 'rassvet').map((t) => t.id)).toEqual(['02', '02b'])
  })

  it('музыка в src/assets/radio — только в папках станций и с номерами 01–10; вторая редакция («02b») — с названием у станции', () => {
    const dir = 'src/assets/radio'
    if (!existsSync(dir)) return
    for (const code of readdirSync(dir)) {
      const st = stationByCode(code)
      expect(st, code).toBeDefined()
      for (const f of readdirSync(`${dir}/${code}`)) {
        expect(f, `${code}/${f}`).toMatch(/^(0[1-9]|1[0-9])[a-z]?\.(mp3|m4a|ogg|opus)$/)
        expect(Number(f.slice(0, 2)), `${code}/${f}`).toBeLessThanOrEqual(st!.tracks.length)
        const id = f.replace(/\.\w+$/, '')
        if (/[a-z]$/.test(id)) expect(st!.editions?.[id], `${code}/${f}`).toBeDefined()
      }
    }
  })
})

describe('Радио (5в-4): docs/RADIO.md', () => {
  const md = readFileSync('docs/RADIO.md', 'utf8')

  it('у каждой станции — те же названия по порядку, у каждого — промт без слов (у служебной волны записей нет)', () => {
    for (const st of STATIONS) {
      const at = md.indexOf(`папка \`${st.code}\``)
      expect(at, st.code).toBeGreaterThan(0)
      const part = md.slice(at, md.indexOf('\n### ', at + 1) > 0 ? md.indexOf('\n### ', at + 1) : md.indexOf('\n## ', at))
      const titles = [...part.matchAll(/^\*\*(\d\d) · (.+?)\*\*/gm)].map((m) => [Number(m[1]), m[2]])
      expect(titles, st.code).toEqual(st.tracks.map((t, i) => [i + 1, t]))
      const prompts = [...part.matchAll(/```\n(.+)\n```/g)].map((m) => m[1])
      expect(prompts.length, st.code).toBe(st.tracks.length)
      for (const pr of prompts) expect(pr, pr).toMatch(/no (vocals|lyrics|words)/)
    }
  })

  it('в промтах нет имён реальных песен, музыкантов, игр и людей', () => {
    expect(md).not.toMatch(/Erika|Stalker|S\.T\.A\.L\.K\.E\.R|Morricone|Makhno|Махно|Kalinka|Elvis|Beatles|Moog|Roland|TB-303|Motown/i)
  })
})

describe('Радио 07.12: особая редакция, служебная волна Бюро, «Семь земель»', () => {
  it('особая редакция «Рассвета» — вне ротации; по поводу звучит следующей', () => {
    const dam = stationByCode('statesoc')!
    const files = Object.fromEntries(['01', '02', '02b', '03'].map((f) => [`/src/assets/radio/statesoc/${f}.mp3`, f]))
    const list = tracksOf(dam, files)
    const now = new Date(2026, 11, 7, 12, 0)
    const seen = new Set<string>()
    let last: string | undefined
    for (let i = 0; i < 12; i++) { const t = nextTrack(dam, list, last, now, undefined, [])!; seen.add(t.id); last = t.id }
    expect([...seen].sort()).toEqual(['01', '02', '03'])
    expect(nextTrack(dam, list, '01', now, undefined, [], true)?.id).toBe('02b')
  })

  it('поводы: весь мир — ГС, СД, технократия; конец мировой войны; страна героя стала госсоциализмом', () => {
    const { e, p } = lab(['Госсоциализм', 'Социал-демократия', 'Технократия'])
    expect(specialMoments(e.state, p)).toEqual(['мир социализма'])
    const b = lab(['Либеральная демократия', 'Технократия'])
    const c = b.e.state.world.countries[b.p.country]
    b.e.state.log.push({ t: 'мир', kind: 'война', text: 'мировая война: А против Б; метка «Фронта» на 0' })
    expect(specialMoments(b.e.state, b.p)).toEqual([])
    b.e.state.log.push({ t: 'мир', kind: 'война', text: 'война окончена миром: А, Б' })
    b.e.state.log.push({ t: 'мир', kind: 'власть', c: c.id, text: `${c.name}: смена власти — Госсоциализм; правит Народ, отчуждён Олигархи` })
    expect(specialMoments(b.e.state, b.p)).toEqual(['конец мировой войны', 'страна стала госсоциализмом'])
  })

  it('«Семь земель»: решает только многокультурность страны, не строй; в «Сказке» — везде', () => {
    const culture = (e: ReturnType<typeof lab>['e'], p: ReturnType<typeof lab>['p']) => tunerOf(e.state, p).rows.find((r) => r.st.code === 'culture')
    const { e, p } = lab(['Либеральная демократия'])
    e.state.world.countries[p.country].multicultural = false
    expect(culture(e, p)?.air).toBe('глушат')
    e.state.world.countries[p.country].multicultural = true
    expect(culture(e, p)?.on).toBe(true)
    const mil = lab(['Военная диктатура'])
    mil.e.state.world.countries[mil.p.country].multicultural = true
    expect(culture(mil.e, mil.p)?.on).toBe(true)
    mil.e.state.world.countries[mil.p.country].multicultural = false
    expect(culture(mil.e, mil.p)?.air).toBe('глушат')
    const tale = lab(['Либеральная демократия'], 'tale')
    tale.e.state.world.countries[tale.p.country].multicultural = false
    expect(tunerOf(tale.e.state, tale.p).rows.find((r) => r.st.code === 'culture')?.on).toBe(true)
  })

  it('эфир вразнобой: случайный трек из давно не звучавших, без повтора подряд; вход с середины, гимн и особая — с начала (08.12)', () => {
    const st = stationByCode('socdem')!
    const files = Object.fromEntries(['01', '02', '03', '04', '05', '06'].map((f) => [`/src/assets/radio/socdem/${f}.mp3`, f]))
    const list = tracksOf(st, files)
    const now = new Date(2026, 11, 8, 12, 0)
    let seed = 7
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    const history: string[] = []
    let last: string | undefined
    const firsts = new Set<string>()
    for (let i = 0; i < 60; i++) {
      const t = nextTrack(st, list, last, now, undefined, [], false, { rand, history })!
      expect(t.id).not.toBe(last)
      expect(history.slice(-3)).not.toContain(t.id) // полкруга из шести — не повторяется
      history.push(t.id); last = t.id
      if (i % 10 === 0) firsts.add(nextTrack(st, list, undefined, now, undefined, [], false, { rand, history: [] })!.id)
    }
    expect(new Set(history).size).toBe(6)
    expect(firsts.size).toBeGreaterThan(1) // начинается не всегда с одного и того же
    const t = list[2]
    const at = entryPoint(st, t, 200, () => 0.5)
    expect(at).toBeGreaterThan(200 * 0.08); expect(at).toBeLessThan(200 * 0.7)
    const police = stationByCode('police')!
    expect(entryPoint(police, { n: 1, id: '01', title: 'Гимн', url: '' }, 60, () => 0.5)).toBe(0)
    const dam = stationByCode('statesoc')!
    expect(entryPoint(dam, { n: 2, id: '02b', title: '', url: '' }, 150, () => 0.5)).toBe(0)
  })

  it('морзянка: русская азбука, тайминги по точкам; эфир — сводки и шифровки по очереди', () => {
    expect(Object.keys(MORSE).filter((k) => /[а-я]/.test(k)).length).toBe(32)
    expect(toMorse('СОС')).toBe('··· −−− ···')
    expect(toMorse('да нет')).toBe('−·· ·− / −· · −')
    expect(beats('ет')).toEqual([{ on: true, units: 1 }, { on: false, units: 3 }, { on: true, units: 3 }])
    const news = ['Горн: смена власти', 'Аурелион: союз']
    expect(slotAt(0, news)).toMatchObject({ kind: 'сводка', text: news[0] })
    expect(slotAt(3, news)).toMatchObject({ kind: 'шифровка', text: CIPHERS[0] })
    expect(slotAt(0, [])).toMatchObject({ kind: 'шифровка' })
    expect(CIPHERS.length).toBeGreaterThanOrEqual(7)
    expect(CIPHERS.length).toBeLessThanOrEqual(9)
    expect(bureauNews([])).toEqual([])
  })
})
