import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import { CULTURES } from '../src/data/schema.ts'
import { Engine } from '../src/engine/engine.ts'
import { accStep, naturalize } from '../src/engine/emigration.ts'
import type { GameConfig, LogEvent, Player } from '../src/engine/types.ts'
import { ageOf } from '../src/ui/game/content.ts'
import { illustration, inline, parseLetter } from '../src/ui/game/letter.ts'
import { CULTURE_LORE, COUNTRY_LORE, sealUrl } from '../src/ui/game/lore.ts'
import { movesOf, mrzLine, passportOf, profileGroups, relationNews, stories, traceNews, upheavals, wires } from '../src/ui/game/world.ts'

const content = loadContent()
const config = (seed: number, seats = 3): GameConfig => ({ span: 'one', seed, seats: Array.from({ length: seats }, (_, i) => ({ name: `№ ${i + 1}0${i} «Игрок ${i + 1}»` })) })
function lcg(seed: number): () => number {
  let s = seed >>> 0
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 0x100000000 }
}
/** Партия до конца, ответы наугад среди открытых вариантов. */
function played(seed: number): Engine {
  const e = new Engine(content, config(seed), { checkpoints: false })
  const r = lcg(seed)
  for (let n = 0; e.pending && n < 100000; n++) {
    const open = e.pending.options.filter((o) => !o.off)
    e.answer(open[Math.floor(r() * open.length)].id)
  }
  return e
}
/** Один игрок, первый ход ещё не сделан. */
function lab(seed = 1): { e: Engine; p: Player } {
  const e = new Engine(content, config(seed, 1), { checkpoints: false })
  while (e.pending && e.pending.type !== 'ход') e.answer(e.pending.options.find((o) => !o.off)!.id)
  return { e, p: e.state.players[0] }
}
const world = (log: LogEvent[]) => log.filter((ev): ev is Extract<LogEvent, { t: 'мир' }> => ev.t === 'мир')

describe('Газета «Мир» (5в-3): из журнала мировых событий', () => {
  const games = [3, 11, 27].map(played)

  it('каждая вытянутая карта «Мир» — заметка с картой и странами-целями; мировой ход проставлен', () => {
    for (const e of games) {
      const ws = wires(e.state.log)
      const drawn = world(e.state.log).filter((ev) => ev.kind === 'карта' && ev.text.startsWith('«Мир»: '))
      const st = stories(ws)
      expect(st.length).toBe(drawn.length)
      expect(st.length).toBeGreaterThan(0)
      for (const x of st) {
        expect(x.turn).toBeGreaterThan(0)
        expect(x.card.id.startsWith('мир.')).toBe(true)
        // Цель «все» — все пять стран; одна случайная — одна страна; «нет» — без стран.
        if (x.card.target === 'все') expect(x.where.length).toBe(e.state.world.countries.length)
        if (x.card.target === 'случайная' || x.card.target === 'случайная не из ядра') expect(x.where.length).toBe(1)
        if (x.card.target === 'нет') expect(x.where.length).toBe(0)
      }
    }
  })

  it('перевороты и подавления — по смене власти и подавленным кризисам, без кубиков в тексте; новые первыми', () => {
    let seen = 0
    for (const e of games) {
      const ws = wires(e.state.log)
      const ups = upheavals(ws)
      const coups = ws.filter((w) => w.kind === 'власть' && /: смена (власти|режима) — /.test(w.text)).length
      const suppressed = ws.filter((w) => w.kind === 'подавление').length
      expect(ups.filter((u) => u.kind !== 'подавление').length).toBe(coups)
      expect(ups.filter((u) => u.kind === 'подавление').length).toBe(suppressed)
      for (const u of ups) expect(u.text).not.toMatch(/d6|3d6|исход/)
      for (let i = 1; i < ups.length; i++) expect(ups[i - 1].turn).toBeGreaterThanOrEqual(ups[i].turn)
      seen += ups.length
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('след — короткой строкой без кубиков; смены отношений пишутся с парой стран', () => {
    for (const e of games) {
      const ws = wires(e.state.log)
      for (const t of traceNews(ws)) expect(t.text).toMatch(/^«.+»: /)
      for (const t of traceNews(ws)) expect(t.text).not.toMatch(/d6/)
      for (const r of relationNews(ws)) {
        expect(r.a).not.toBe(r.b)
        expect(r.text).toMatch(/(вражда|нейтралитет|союз) → (вражда|нейтралитет|союз)/)
      }
    }
    expect(games.some((e) => relationNews(wires(e.state.log)).length > 0)).toBe(true)
  })

  it('позиции культуры: сильные, умеренные, посередине — все 11 осей ровно один раз', () => {
    const g = profileGroups([-2, -1, 0, 1, 2, 0, 0, -1, 1, 2, -2])
    expect(g.strong).toEqual(['Коллективизм', 'Секуляризм', 'Гуманизм', 'Этноцентризм'])
    expect(g.moderate).toEqual(['Иерархия', 'Риск', 'Доверие', 'Достоинство'])
    expect(g.neutral).toEqual(['Патриархат/Матриархат', 'Традиция/Самовыражение', 'Фамилизм/Институции'])
    expect(g.strong.length + g.moderate.length + g.neutral.length).toBe(11)
  })

  it('у каждой культуры — образец письма, у каждой из пяти стран поля — печатка, крупная и мелкая', () => {
    for (const k of CULTURES) expect(existsSync(`public/art/scripts/${CULTURE_LORE[k].file}.webp`), k).toBe(true)
    for (const c of content.tables.world.countries) {
      expect(COUNTRY_LORE[c.name], c.name).toBeDefined()
      for (const small of [false, true]) expect(existsSync(`public${sealUrl(c.name, small)}`), c.name).toBe(true)
    }
    for (let i = 0; i < 8; i++) expect(existsSync(`public/art/azbuka/A${i}.webp`)).toBe(true)
  })
})

describe('Паспорт (5в-3)', () => {
  it('дома: гражданство, аккультурация не нужна, переездов нет', () => {
    const { e, p } = lab(2)
    const d = passportOf(e.g, p)
    expect(d.status).toBe('гражданин')
    expect(d.home).toBe(true)
    expect(d.acc).toBeUndefined()
    expect(d.moves).toEqual([])
  })

  it('без документов в чужой культуре: легализация считает ходы Подработки, аккультурация — шаги и шанс', () => {
    const { e, p } = lab(2)
    const dest = e.state.world.countries.find((c) => c.id !== p.birthCountry && !c.mainCultures.includes(p.culture))!
    p.country = dest.id
    p.citizenship = [p.birthCountry]
    p.items.push({ uid: 999, name: 'Без документов' })
    p.counters['подработка без документов'] = 4
    p.counters['аккультурация'] = 1
    p.counters['штраф дистанции'] = 2
    const d = passportOf(e.g, p)
    expect(d.status).toBe('без документов')
    expect(d.legal).toMatchObject({ turns: 4, every: 3, left: 2, dc: 15 })
    expect(d.acc).toMatchObject({ step: 1, of: 3, dc: 10 })
    expect(d.acc!.chance).toBeGreaterThan(0)
    expect(d.natur).toBeUndefined()
  })

  it('страна своей культуры: шаг аккультурации засчитан — натурализация возможна (04.12)', () => {
    const { e, p } = lab(2)
    const all = e.state.world.countries
    const dest = all.find((c) => c.id !== p.birthCountry)!
    dest.mainCultures = [p.culture]
    p.country = dest.id
    p.citizenship = [p.birthCountry]
    p.counters['аккультурация'] = 0
    p.counters['Стаж здесь'] = 5
    const [a, b] = [p.birthCountry, dest.id].sort((x, y) => x - y)
    e.state.world.relations[`${a}-${b}`] = 'союз'
    expect(accStep(e.g, p)).toBe(content.tables.emigration.acc.steps)
    const d = passportOf(e.g, p)
    expect(d.status).toBe('вид на жительство')
    expect(d.acc).toBeUndefined()
    expect(d.natur).toMatchObject({ own: true, ally: true })
    for (const r = naturalize(e.g, p); !r.next().done;) { /* вопросов нет: союз — без проверки */ }
    expect(p.citizenship).toContain(dest.id)
  })

  it('переезды — из журнала, с годом; у наследника на том же месте — только свои', () => {
    const { e, p } = lab(2)
    const log = e.state.log
    log.push({ t: 'клетка', p: p.seat, seg: 'Молодость', n: 10, type: 'событие' })
    log.push({ t: 'текст', p: p.seat, text: 'переезд: Горн → Аурелион (нелегально)' })
    expect(movesOf(e.state, p)).toEqual([{ from: 'Горн', to: 'Аурелион', illegal: true, year: content.tables.age.year + ageOf({ seg: 2, cell: 9 }) }])
    log.push({ t: 'смерть', p: p.seat, cause: 'старость' })
    log.push({ t: 'ход', p: p.seat, round: 9 })
    log.push({ t: 'текст', p: p.seat, text: 'переезд: Аурелион → Кхарадон' })
    expect(movesOf(e.state, p).map((m) => [m.to, m.illegal])).toEqual([['Кхарадон', false]])
  })

  it('машиночитаемая строка — две строки по 44 знака', () => {
    const m = mrzLine('Рассветный Берег', 'Рыбак Забытых Квитанций', '279255')
    expect(m.map((x) => x.length)).toEqual([44, 44])
    expect(m[0].startsWith('П<РАС<<РЫБАК<ЗАБЫТЫХ<КВИТАНЦИЙ')).toBe(true)
  })
})

describe('Бюро (5в-3): «Письмо Предшественника»', () => {
  const chapters = parseLetter(readFileSync('reference/lore/letter_ru.md', 'utf8'))

  it('вступление и двенадцать писем; часть вторая без глав не попадает', () => {
    expect(chapters.length).toBe(13)
    expect(chapters[0].title).toMatch(/^Вступление/)
    expect(chapters[12].title).toMatch(/^Письмо 12/)
    expect(chapters.every((c) => c.part === 'Часть первая. Письмо')).toBe(true)
  })

  it('цитаты под грифом, заметки на полях, таблицы и иллюстрации разобраны', () => {
    const blocks = chapters.flatMap((c) => c.blocks)
    const quotes = blocks.filter((b) => b.t === 'quote')
    expect(quotes.length).toBeGreaterThan(5)
    for (const q of quotes) if (q.t === 'quote') expect(q.head).toMatch(/^ОСОБО СЕКРЕТНО/)
    expect(blocks.filter((b) => b.t === 'note').length).toBeGreaterThan(5)
    expect(blocks.some((b) => b.t === 'table' && b.head[0] === 'Полное название')).toBe(true)
    const races = chapters[2].blocks.find((b) => b.t === 'list')
    expect(races?.t === 'list' && races.items.map((x) => x.img)).toEqual(['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07'].map((r) => `races/${r}`))
    for (const b of blocks) if (b.t === 'img' && b.img) expect(existsSync(`public/art/${b.img}.webp`), b.img).toBe(true)
    expect(JSON.stringify(blocks)).not.toMatch(/&#91;|\\\[|\[илл\./)
  })

  it('иллюстрации: L01–L08 без L04, R01–R07, листы книги; без «Вестника» и смены портрета; разметка жирного и курсива', () => {
    expect(illustration('L01 — Обложка')).toBe('lore/L01')
    expect(illustration('L04 · что-то')).toBeUndefined()
    expect(illustration('агитплакат, на ленте')).toBeUndefined()
    expect(illustration('A07 — агитплакат')).toBeUndefined()
    expect(illustration('VA_ru — «Вестник Академии», таблица II')).toBeUndefined()
    expect(illustration('AZ0_ru — пособие')).toBe('lore/AZ0_ru')
    expect(illustration('M01 — больница, плакат с рынка')).toBe('market/M01')
    expect(illustration('Хаддры · образец письма')).toBe('scripts/haddry')
    expect(inline('Поэт **Тойв Ренн** *не* записывал')).toEqual([{ text: 'Поэт ' }, { b: true, text: 'Тойв Ренн' }, { text: ' ' }, { i: true, text: 'не' }, { text: ' записывал' }])
  })

  it('книга 06.12: у культур образцы письма, кадр с фронта с припиской, правки соавтора и фраза о Совете', () => {
    const text = (c: number) => JSON.stringify(chapters[c].blocks)
    const cultures = chapters[3].blocks.find((b) => b.t === 'list')
    expect(cultures?.t === 'list' && cultures.items.map((x) => x.culture)).toEqual([...CULTURES])
    expect(cultures?.t === 'list' && cultures.items.every((x) => x.img?.startsWith('scripts/') && existsSync(`public/art/${x.img}.webp`))).toBe(true)
    // Письмо 8: кадр с видеокассеты, поверх — экран магнитофона, сразу за ним — приписка о подчинённом.
    const war = chapters[8].blocks
    const at = war.findIndex((b) => b.t === 'img' && b.img === 'lore/V08')
    expect(at).toBeGreaterThan(-1)
    expect(war[at]).toMatchObject({ caption: 'кадр с видеокассеты, хроника с передовой', osd: ['▶ PLAY', 'СЧ. 289 · 06:42'] })
    expect(war[at + 1]).toMatchObject({ t: 'note', text: expect.stringMatching(/^Мой старый подчинённый/) })
    // С 10.12 фраза о Совете — в самой книге (записка соавтора 10.12).
    expect(text(10)).toContain('войти в Совет можно начиная с кресла Инспектора переписи')
    expect(text(10)).not.toContain('только из кресла Генерального инспектора')
    // Правки соавтора: письменности, «почти» и паспорт, детство и класс, десять способов править, «Великий крах», утраты и долги.
    expect(text(3)).toContain('Семь культур — это семь письменностей')
    expect(text(5)).toContain('«Почти» я понял в стране госсоциализма')
    expect(text(5)).toContain('Паспорт едет медленнее человека')
    expect(text(6)).toContain('Детство не стоит на месте')
    expect(text(6)).toContain('По одному желанию его не меняют')
    expect(text(7)).toContain('десять способов править')
    expect(text(8)).toContain('«Великий крах»')
    expect(text(11)).toContain('Вместе с делом переходят и долги')
    // Заметка с уточнителем («стрелка к …») — тоже заметка, а не абзац в звёздочках.
    expect(parseLetter('# Т\n\n# Часть\n\n## Глава\n\n*\\[На полях, от руки, стрелка к «в один день»:\\] Текст.*\n')[0].blocks).toEqual([{ t: 'note', text: 'Текст.' }])
  })

  it('книга 10.12 (записка соавтора): письмо 3 без обрядов и имён — они в «Вестнике», купюры одним письмом; в ящике — «Вестник»; без заглушек', () => {
    const text = (c: number) => JSON.stringify(chapters[c].blocks)
    expect(text(3)).toContain('Обряды, кухню и имена, которые должны жить, пересказывать не стану')
    expect(text(3)).toContain('имя на каждой напечатано письмом того народа, чей портрет на ней')
    expect(text(3)).toContain('К сожалению, одно я понял поздно, возможно, слишком')
    // Абзац о графе переходит с листа на лист — в игре он один.
    expect(text(3)).toContain('Бюро его понемногу печатает')
    expect(text(3)).not.toContain('Ильма Карвес')
    expect(text(12)).toContain('Спецвыпуск «Вестника Академии» «Народы Обитаемых земель»')
    // «[место для фото · …]» и «[место под правила · …]» — пока снимка и текста нет, в игре их нет.
    expect(chapters.some((c) => JSON.stringify(c.blocks).includes('место для фото'))).toBe(false)
    expect(chapters.some((c) => JSON.stringify(c.blocks).includes('место под правила'))).toBe(false)
  })

  it('выгрузка 10.12 (архив «ЖИЗНЬ»): в письме 3 — фото рынка в Кхараде на месте заглушки', () => {
    expect(illustration('L09 — рынок в Кхараде')).toBe('lore/L09')
    const market = chapters[3].blocks.find((b) => b.t === 'img' && b.img === 'lore/L09')
    expect(market).toMatchObject({ caption: 'рынок в Кхараде' })
    expect(existsSync('public/art/lore/L09.webp')).toBe(true)
  })
})
