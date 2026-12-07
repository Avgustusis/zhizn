/**
 * Заметка соавтора 06.12: Стаж своего дела (○) для гражданства и пенсии; «Учёт» и «Судимость» гаснут независимо;
 * «Тихий дом» — лечь в психбольницу самому.
 */
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/data/content.ts'
import type { Flow } from '../src/engine/core.ts'
import { Engine } from '../src/engine/engine.ts'
import { decayStigmas } from '../src/engine/emigration.ts'
import { gainItem, checkHealth } from '../src/engine/change.ts'
import { newCtx } from '../src/engine/cond.ts'
import { pensionStazh } from '../src/engine/items.ts'
import { addStazh } from '../src/engine/market.ts'
import { playerTurn, quietHouseOption } from '../src/engine/turn.ts'
import { flight } from '../src/engine/world.ts'
import { aiAnswer } from '../src/engine/ai/index.ts'
import { effStat } from '../src/engine/cond.ts'
import { meaningStatus } from '../src/engine/meaning.ts'
import type { Content, Ideo, Player, Request } from '../src/engine/types.ts'

const real = loadContent()
function quiet(): Content {
  const decks: Content['decks'] = { ...real.decks }
  for (const deck of Object.keys(real.decks)) if (!['смута', 'мир'].includes(deck)) decks[deck] = [{ id: `тест.${deck}`, n: 1, title: deck, text: '', src: '', kind: 'Б', tags: [], effect: [] }]
  return { ...real, decks, actions: [], polar: [], subCodes: {} }
}
function lab(ideo: Ideo, over: Partial<Player> = {}, content: Content = quiet()): { e: Engine; p: Player } {
  const e = new Engine(content, { span: 'one', seed: 7, seats: [{ name: 'И1' }, { name: 'И2' }] }, { checkpoints: false })
  while (e.pending && e.pending.type !== 'ход') e.answer(e.pending.options.find((o) => !o.off)!.id)
  for (const q of e.state.players) Object.assign(q, { seg: 0 })
  const p = e.state.players[0]
  Object.assign(p, { seg: 3, cell: 5, phys: 3, psy: 3, vozm: 10, items: [], character: [0, 0, 0, 0, 0, 0, 0], fin: 0, pos: 0, coh: 0, mods: [], cls: 'Народ', citizenship: [p.country], ownProfile: Array(11).fill(0) }, over)
  e.state.world.countries[p.country].ideology = ideo
  for (const c of e.state.world.countries) c.stability = 10
  return { e, p }
}
function drive(flow: Flow<unknown>, pick: (r: Request) => string | undefined = () => undefined): Request[] {
  const asked: Request[] = []
  let r = flow.next()
  while (!r.done) { asked.push(r.value); r = flow.next(pick(r.value) ?? r.value.options.find((o) => !o.off)!.id) }
  return asked
}

describe('Стаж своего дела (○) — 06.12', () => {
  it('○ идёт в «Стаж здесь» для натурализации, как и найм; при госсоциализме — только найм', () => {
    const { e, p } = lab('Либеральная демократия')
    addStazh(e.g, p, false); addStazh(e.g, p, true)
    expect(p.counters['Стаж здесь']).toBe(2)
    expect([p.stazh, p.stazhHire]).toEqual([2, 1])
    const gs = lab('Госсоциализм')
    addStazh(gs.e.g, gs.p, false); addStazh(gs.e.g, gs.p, true)
    expect(gs.p.counters['Стаж здесь']).toBe(1)
  })

  it('пенсия: при либеральной демократии три ○ — одна отметка; в других странах ○ в пенсию не идёт', () => {
    const { e, p } = lab('Либеральная демократия')
    for (let i = 0; i < 7; i++) addStazh(e.g, p, false)
    addStazh(e.g, p, true)
    expect(pensionStazh(e.g, p)).toBe(1 + 2)
    const sd = lab('Социал-демократия')
    for (let i = 0; i < 7; i++) addStazh(sd.e.g, sd.p, false)
    expect(pensionStazh(sd.e.g, sd.p)).toBe(0)
  })
})

describe('«Учёт» и «Судимость» гаснут независимо — 06.12', () => {
  const take = (e: Engine, p: Player, name: string) => drive(gainItem(e.g, p, name))
  it('тюрьма не мешает «Учёту», психбольница — «Судимости»', () => {
    // «Учёт» — два отрезка без психбольницы (каталог стигм), «Судимость» — один без тюрьмы.
    const { e, p } = lab('Либеральная демократия', { seg: 1 })
    take(e, p, 'Судимость'); take(e, p, 'Учёт')
    p.visits['тюрьма'] = [2, 3]
    p.seg = 4
    decayStigmas(e.g, p)
    expect(p.items.map((h) => h.name)).toEqual(['Судимость'])
    const b = lab('Либеральная демократия', { seg: 1 })
    take(b.e, b.p, 'Судимость'); take(b.e, b.p, 'Учёт')
    b.p.visits['психбольница'] = [3]
    b.p.seg = 4
    decayStigmas(b.e.g, b.p)
    expect(b.p.items.map((h) => h.name)).toEqual(['Учёт'])
  })

  it('новая «Судимость» при старой — срок угасания заново', () => {
    const { e, p } = lab('Либеральная демократия', { seg: 2 })
    take(e, p, 'Судимость')
    p.seg = 3
    take(e, p, 'Судимость')
    p.seg = 4
    decayStigmas(e.g, p)
    expect(p.items.some((h) => h.name === 'Судимость')).toBe(true)
    p.seg = 5
    decayStigmas(e.g, p)
    expect(p.items.some((h) => h.name === 'Судимость')).toBe(false)
  })
})

describe('«Тихий дом» — лечь в психбольницу самому, 06.12', () => {
  it('вариант хода — только при психике −5 и ниже; цена и «Учёт» по идеологии; вольница — нельзя', () => {
    expect(quietHouseOption(lab('Социал-демократия', { psy: -4 }).e.g, lab('Социал-демократия', { psy: -4 }).p)).toBeUndefined()
    const sd = lab('Социал-демократия', { psy: -5 })
    expect(quietHouseOption(sd.e.g, sd.p)).toMatchObject({ id: 'тихий дом', note: expect.stringContaining('без «Учёта»') })
    const vol = lab('Вольница', { psy: -6 })
    expect(quietHouseOption(vol.e.g, vol.p)?.off).toMatch(/больниц нет/)
    const kl = lab('Клептократия', { psy: -6, vozm: 3 })
    expect(quietHouseOption(kl.e.g, kl.p)?.off).toBe('нужно 4 возм., у тебя 3')
  })

  it('лёг сам: ход без кубика, d3 хода, цена списана; на выходе «Учёт» — по идеологии', () => {
    for (const [ideo, price, stigma] of [['Либеральная демократия', 3, false], ['Полицейское государство', 0, true]] as const) {
      const { e, p } = lab(ideo, { psy: -6, vozm: 10 })
      const from = e.state.log.length
      drive(playerTurn(e.g, p), (r) => (r.type === 'ход' ? 'тихий дом' : undefined))
      expect(e.state.log.slice(from).some((x) => x.t === 'бросок' && x.why === 'ход')).toBe(false)
      expect(p.inst).toMatchObject({ kind: 'психбольница', voluntary: true })
      expect(p.inst!.left).toBeGreaterThanOrEqual(1)
      expect(p.inst!.left).toBeLessThanOrEqual(3)
      expect(p.vozm).toBe(10 - price)
      expect(!!p.inst!.noStigma).toBe(!stigma)
    }
  })

  it('внутри смерти от психики нет; ИИ ложится сам при психике −7 и ниже', () => {
    const { e, p } = lab('Социал-демократия', { psy: -6 })
    drive(playerTurn(e.g, p), (r) => (r.type === 'ход' ? 'тихий дом' : undefined))
    p.psy = -12
    checkHealth(e.g, p, newCtx('карта'))
    expect(p.alive).toBe(true)
    expect(p.psy).toBe(-9)
    const ai = lab('Социал-демократия', { psy: -7 })
    const first = playerTurn(ai.e.g, ai.p).next().value as Request
    expect(aiAnswer(ai.e.g, first, 'simple')).toBe('тихий дом')
    expect(aiAnswer(ai.e.g, first)).toBe('тихий дом')
    const calm = lab('Социал-демократия', { psy: -6 })
    expect(aiAnswer(calm.e.g, playerTurn(calm.e.g, calm.p).next().value as Request)).not.toBe('тихий дом')
  })
})

describe('Ответы соавтора 07.12', () => {
  it('лечь самому — только с Молодости: у подростков своё отделение', () => {
    const teen = lab('Социал-демократия', { seg: 1, psy: -8 })
    expect(quietHouseOption(teen.e.g, teen.p)).toBeUndefined()
    const young = lab('Социал-демократия', { seg: 2, psy: -8 })
    expect(quietHouseOption(young.e.g, young.p)?.id).toBe('тихий дом')
  })

  it('либеральная демократия: лёг сам — «Терапия или клиника» оплачена: +4 псих., выход без «Учёта», второй раз не платит', () => {
    const content = quiet()
    content.decks['психбольница'] = real.decks['психбольница'].filter((c) => c.title === 'Терапия или клиника')
    const { e, p } = lab('Либеральная демократия', { psy: -6, vozm: 10 }, content)
    drive(playerTurn(e.g, p), (r) => (r.type === 'ход' ? 'тихий дом' : undefined))
    expect(p.vozm).toBe(7)
    const asked = drive(playerTurn(e.g, p))
    expect(p.inst).toBeUndefined()
    expect(p.psy).toBe(-2)
    // Клиника не спрашивает и не берёт −4 (после выписки — только обычные траты хода).
    expect(asked.some((r) => r.options.some((o) => o.label === 'частная клиника'))).toBe(false)
    expect(p.vozm).toBeGreaterThan(7 - 4)
    expect(e.state.log.some((x) => x.t === 'текст' && x.text === 'клиника оплачена на входе')).toBe(true)
    expect(p.items.some((h) => h.name === 'Учёт')).toBe(false)
  })

  it('технократия: добровольный пациент тянет обычную колоду — в ней «Экспериментальный метод» по фильтру идеологии', () => {
    const card = real.decks['психбольница'].find((c) => c.title === 'Экспериментальный метод')
    expect(card?.requires).toEqual({ ideo: ['Технократия'] })
  })

  it('пребывание в психбольнице отмечается в каждом отрезке, где человек внутри: «Учёт» отсчитывается заново', () => {
    const { e, p } = lab('Социал-демократия', { psy: -6, seg: 3 })
    drive(playerTurn(e.g, p), (r) => (r.type === 'ход' ? 'тихий дом' : undefined))
    p.seg = 4
    if (p.inst) p.inst.left = 3
    drive(playerTurn(e.g, p))
    expect(p.visits['психбольница']).toContain(4)
  })
})

describe('Август 07.12: «Красота спасёт» и окно бегства', () => {
  it('условия смысла смотрят Красоту из Дела: в ядре спортивность −1 не отнимает «Красоту 7+»', () => {
    const { e, p } = lab('Либеральная демократия')
    e.state.world.countries[p.country].pos = 'ядро'
    Object.assign(p.stats, { Сила: 2, Выносливость: 2, Ловкость: 2, Красота: 7 })
    p.meaning = { id: 'смысл.41', from: 'поиск', verdict: 0 }
    expect(effStat(e.g, p, 'Красота')).toBe(6)
    expect(meaningStatus(e.g, p).find((k) => k.text === 'Красота 7+')?.met).toBe(true)
  })

  it('бегство: причина — отдельной строкой, «остаться» — первым', () => {
    const { e, p } = lab('Либеральная демократия', { seg: 3 })
    const flow = flight(e.g, p, 'Горн: смена власти — теперь Госсоциализм')
    const req = flow.next().value as Request
    expect(req.text).toBe('Бежать: куда?')
    expect(req.why).toMatch(/^Право бегства: Горн: смена власти — теперь Госсоциализм\./)
    expect(req.options[0].id).toBe('нет')
  })
})
