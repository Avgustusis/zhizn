import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { IDEOLOGIES } from '../src/data/schema.ts'
import { Engine } from '../src/engine/engine.ts'
import type { Ideo, Player } from '../src/engine/types.ts'
import { bulletin, DIAL, jammedNews, msToHour, nextTrack, onAir, RADIO_ITEM, STATIONS, stationByCode, tracksOf, tuned, tunerOf } from '../src/ui/game/radio.ts'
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
const on = (rows: ReturnType<typeof tunerOf>['rows']) => rows.filter((r) => r.on).map((r) => r.st.ideology).sort()

describe('Радио «Общая волна» (5в-4): станции', () => {
  it('десять станций — по одной на каждый строй; коды, имена и частоты разные, шкала 88–108', () => {
    expect(STATIONS.map((st) => st.ideology).sort()).toEqual([...IDEOLOGIES].sort())
    for (const key of ['code', 'name', 'freq'] as const) expect(new Set(STATIONS.map((st) => st[key])).size).toBe(10)
    const freqs = DIAL.map((st) => parseFloat(st.freq.replace(',', '.')))
    expect(freqs).toEqual([...freqs].sort((a, b) => a - b))
    for (const f of freqs) expect(f >= 87.5 && f <= 108).toBe(true)
  })

  it('имя станции рождено строем: в нём нет ни страны, ни названия строя; у каждой — десять разных треков', () => {
    const countries = content.tables.world.countries.map((c) => c.name)
    for (const st of STATIONS) {
      for (const c of countries) expect(st.name).not.toContain(c)
      for (const w of st.ideology.split(' ')) expect(st.name.toLowerCase()).not.toContain(w.toLowerCase().slice(0, 6))
      expect(new Set(st.tracks).size).toBe(10)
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
      expect(t.rule).toMatch(/только выключить/)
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

  it('«Сказка»: все десять станций всегда, даже в диктатуре', () => {
    const { e, p } = lab(['Военная диктатура', 'Военная диктатура', 'Военная диктатура', 'Военная диктатура', 'Военная диктатура'], 'tale')
    const t = tunerOf(e.state, p)
    expect(t.locked).toBe(false)
    expect(t.rows.filter((r) => r.on).length).toBe(10)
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

  it('треки — по номеру файла, с названием станции; «Всё спокойно»: гимн при включении и в начале часа', () => {
    const files = { '/src/assets/radio/police/03.mp3': 'u3', '/src/assets/radio/police/01.mp3': 'u1', '/src/assets/radio/police/02.m4a': 'u2', '/src/assets/radio/theo/07.mp3': 'x' }
    const police = stationByCode('police')!
    const list = tracksOf(police, files)
    expect(list.map((t) => [t.n, t.title, t.url])).toEqual([[1, 'Гимн', 'u1'], [2, 'Тихий вечер дома', 'u2'], [3, 'Всё хорошо', 'u3']])
    const ten = new Date(2026, 11, 4, 10, 5)
    const eleven = new Date(2026, 11, 4, 11, 0)
    expect(nextTrack(police, list, undefined, ten)?.n).toBe(1)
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
        expect(f, `${code}/${f}`).toMatch(/^(0[1-9]|10)[a-z]?\.(mp3|m4a|ogg|opus)$/)
        const id = f.replace(/\.\w+$/, '')
        if (/[a-z]$/.test(id)) expect(st!.editions?.[id], `${code}/${f}`).toBeDefined()
      }
    }
  })
})

describe('Радио (5в-4): docs/RADIO.md', () => {
  const md = readFileSync('docs/RADIO.md', 'utf8')

  it('у каждой станции — те же десять названий по порядку, у каждого — промт без слов', () => {
    for (const st of STATIONS) {
      const at = md.indexOf(`папка \`${st.code}\``)
      expect(at, st.code).toBeGreaterThan(0)
      const part = md.slice(at, md.indexOf('\n### ', at + 1) > 0 ? md.indexOf('\n### ', at + 1) : md.indexOf('\n## ', at))
      const titles = [...part.matchAll(/^\*\*(\d\d) · (.+?)\*\*/gm)].map((m) => [Number(m[1]), m[2]])
      expect(titles, st.code).toEqual(st.tracks.map((t, i) => [i + 1, t]))
      const prompts = [...part.matchAll(/```\n(.+)\n```/g)].map((m) => m[1])
      expect(prompts.length, st.code).toBe(10)
      for (const pr of prompts) expect(pr, pr).toMatch(/no (vocals|lyrics|words)/)
    }
  })

  it('в промтах нет имён реальных песен, музыкантов, игр и людей', () => {
    expect(md).not.toMatch(/Erika|Stalker|S\.T\.A\.L\.K\.E\.R|Morricone|Makhno|Махно|Kalinka|Elvis|Beatles|Moog|Roland|TB-303|Motown/i)
  })
})
