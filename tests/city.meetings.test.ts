/**
 * Встречи в Городе (этап 5в-6, Август 04.12): варианты ответа — длинными предложениями,
 * одинаково годными мужчинам и женщинам; шаг характера — мелкой припиской (её пишет движок).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import city from '../src/data/city.json' with { type: 'json' }
import { CHAR_AXES, charAxisName, CityFile } from '../src/data/schema.ts'
import type { GameState, Request } from '../src/engine/types.ts'
import { describe as told } from '../src/ui/log.ts'
import { meetingOf } from '../src/ui/game/city.ts'

const { buildings } = CityFile.parse(city)
const decks = buildings.filter((b) => b.deck)
const axesOf = (poles: readonly string[]) => [...new Set(poles.map((p) => CHAR_AXES.findIndex((a) => (a as readonly string[]).includes(p))))].map(charAxisName)
const all = decks.flatMap((b) => b.deck!.flatMap((m) =>
  [...Object.entries(m.say ?? {}), ...Object.entries(m.zero ?? {})].flatMap(([k, t]) => (t ? [{ where: `${b.name} № ${m.n} «${m.title}» → ${k}`, t }] : []))))

/** Слова, по которым видно, мужчина говорит или женщина: краткие прилагательные, «сам», «один», «первым»… */
const GENDERED = /(?<![а-яё])(сам|сама|готов|готова|должен|должна|согласен|согласна|уверен|уверена|рад|рада|прав|права|виноват|виновата|доволен|довольна|занят|занята|свободен|свободна|обязан|обязана|способен|способна|счастлив|счастлива|один|одна|первым|первой|последним|последней)(?![а-яё])/i

describe('Встречи в Городе: варианты словами (5в-6)', () => {
  it('у каждой встречи — предложение на оба полюса и на шаг к нулю по каждой её оси, без лишних', () => {
    expect(decks.length).toBe(17)
    for (const b of decks) for (const m of b.deck!) {
      expect(Object.keys(m.say ?? {}).sort(), `${b.name} № ${m.n}`).toEqual([...m.poles].sort())
      expect(Object.keys(m.zero ?? {}).sort(), `${b.name} № ${m.n}`).toEqual(axesOf(m.poles).sort())
    }
    expect(all.length).toBe(572)
  })

  it('city.json собран из src/data/meetings.md без расхождений (после правки текста — npx tsx tools/build-city.ts)', () => {
    let at = ''
    let rows = 0
    for (const line of readFileSync('src/data/meetings.md', 'utf8').split('\n')) {
      if (line.startsWith('# ')) at = ''
      if (line.startsWith('## ')) at = line.slice(3).trim()
      if (!at || !/^\|\s*\d/.test(line)) continue
      const [n = '', title = '', step = '', text = ''] = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
      const m = decks.find((b) => b.name === at)?.deck?.find((x) => x.n === Number(n))
      expect(m?.title, `${at} № ${n}`).toBe(title)
      const zero = step.match(/^к нулю: (.+)$/)
      const got = zero ? m?.zero?.[zero[1]] : Object.entries(m?.say ?? {}).find(([pole]) => step.startsWith(`к ${pole.slice(0, -1)}`))?.[1]
      expect(got, `${at} № ${n} ${step}`).toBe(text)
      rows++
    }
    expect(rows).toBe(572)
  })

  it('каждый вариант — одно длинное предложение во втором лице', () => {
    for (const { where, t } of all) {
      expect(t.endsWith('.'), where).toBe(true)
      expect(/[.!?…]/.test(t.slice(0, -1)), `${where}: «${t}» — больше одного предложения`).toBe(false)
      expect(t.length, `${where}: «${t}»`).toBeGreaterThanOrEqual(60)
      expect(t.length, `${where}: «${t}»`).toBeLessThanOrEqual(180)
      expect(/[а-яё]шь(ся)?(?![а-яё])/.test(t), `${where}: «${t}» — нет глагола на «ты»`).toBe(true)
    }
  })

  it('предложения одинаково годятся мужчине и женщине: нет слов, выдающих род, и прошедшего времени при «ты»', () => {
    for (const { where, t } of all) {
      expect(t.match(GENDERED)?.[0], `${where}: «${t}»`).toBeUndefined()
      expect(t.match(/(?<![а-яё])ты\s+(не\s+)?[а-яё]+(л|ла|лся|лась)(?![а-яё])/i)?.[0], `${where}: «${t}»`).toBeUndefined()
      expect(/^[А-ЯЁ][а-яё]*(л|ла|лся|лась)(?![а-яё])/.test(t), `${where}: «${t}» — начинается с прошедшего времени`).toBe(false)
    }
  })

  it('варианты одной встречи не повторяют друг друга', () => {
    for (const b of decks) for (const m of b.deck!) {
      const texts = [...Object.values(m.say ?? {}), ...Object.values(m.zero ?? {})]
      expect(new Set(texts).size, `${b.name} № ${m.n}`).toBe(texts.length)
    }
  })

  it('облава в Борделе — слова Августа на тех местах, где они стояли на его скриншоте', () => {
    const m = decks.find((b) => b.id === 'Бордель')!.deck!.find((x) => x.title === 'Облава')!
    expect(m.poles).toEqual(['Беспечность', 'Выдержка'])
    expect(m.say?.Беспечность).toMatch(/^Спокойно встаёшь и выходишь через парадный вход/) // А/1
    expect(m.say?.Выдержка).toMatch(/^Прячешься возле чёрного хода/) // Б/2
    // В/3: на скриншоте третий вариант — «Отойти от «Выдержка» (шаг к нулю)», то есть ось Вспыльчивость–Выдержка.
    expect(m.zero?.['Вспыльчивость–Выдержка']).toMatch(/подходишь к ближайшему патрульному/)
  })

  it('журнал: шаг, после которого ось стала 0, — «шаг к нулю», а не к полюсу', () => {
    const s = { players: [] } as unknown as GameState
    expect(told({ t: 'характер', p: 0, pole: 'Скромность', value: 0 }, s).text).toBe('характер: шаг к нулю по оси «Самолюбие–Скромность»')
    expect(told({ t: 'характер', p: 0, pole: 'Самолюбие', value: -1 }, s).text).toBe('характер: шаг к полюсу «Самолюбие» (ось −1)')
  })

  it('бланк встречи узнаёт здание и встречу по метке вопроса', () => {
    const b = decks.find((x) => x.id === 'Отделение полиции')!
    const m = b.deck!.find((x) => x.title.startsWith('«'))!
    const req: Request = { n: 1, player: 0, type: 'карта', text: `${b.name}: «${m.title}». ${m.text} Как поступаешь?`, options: [], card: `встреча:${b.id}` }
    expect(meetingOf(req)).toEqual({ b, m })
    expect(meetingOf({ ...req, card: 'семья' })).toBeUndefined()
    expect(meetingOf({ ...req, card: 'встреча:Нет такого' })).toBeUndefined()
  })
})
