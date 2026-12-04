/**
 * Вкладка «Мир» (этап 5в-3): газета «Вестник Обитаемых земель». Последние три карты «Мир», война, перевороты
 * и подавления, общественный след, союзы и вражда, сводка по странам с печатками с поля, народы и их письмена.
 */
import type { ReactNode } from 'react'
import { CULTURES } from '../../data/schema.ts'
import type { Country, GameState } from '../../engine/types.ts'
import { Rich } from '../Rich.tsx'
import { glyphText } from '../text.ts'
import { countryColor } from './art.ts'
import { content } from './content.ts'
import { COUNTRY_LORE, CULTURE_LORE, countryFull, scriptUrl, sealUrl } from './lore.ts'
import {
  activeNotes, cultureWhere, profileGroups, relationNews, relationPairs, stories, traceNews, traceTokens, upheavals, wires, type Story,
} from './world.ts'

/** Печатка страны с поля; у новых земель — кружок геральдического цвета. */
export function Seal({ name, size = 28 }: { name: string; size?: number }) {
  const url = sealUrl(name, size < 32)
  if (url) return <img className="g-seal" src={url} alt={`печать: ${name}`} width={size} height={size} />
  return <span className="g-seal g-seal-dot" style={{ width: size, height: size, background: countryColor(name) }} aria-hidden />
}

const names = (s: GameState, ids: number[]) => ids.map((id) => s.world.countries[id]?.name).filter(Boolean).join(', ')

/** Где случилось событие карты: страны, «по всему миру» или ничего. */
function whereOf(s: GameState, st: Story): string {
  if (st.none) return 'подходящей страны не нашлось'
  if (!st.where.length) return ''
  if (st.where.length >= s.world.countries.length) return 'по всему миру'
  return names(s, st.where)
}

function StoryBlock({ s, st, lead }: { s: GameState; st: Story; lead?: boolean }) {
  const where = whereOf(s, st)
  return (
    <article className={'g-np-story' + (lead ? ' lead' : '')}>
      <p className="g-np-kicker">{st.turn ? `Мировой ход ${st.turn}` : 'Сборка мира'}{where ? ` · ${where}` : ''}</p>
      <h3>{st.card.title}</h3>
      <p className="g-np-lede">{st.card.text}</p>
      {st.none ? <p className="g-np-src">Цели не нашлось: годы прошли спокойно.</p> : <p className="g-np-src"><b>Сводка Бюро:</b> <Rich text={st.card.src} /></p>}
    </article>
  )
}

/** Метка «Фронта»: −7…+7 от края первой стороны. */
function FrontTrack({ mark }: { mark: number }) {
  return (
    <div className="g-np-front" aria-label={`метка «Фронта» ${mark}`}>
      {Array.from({ length: 15 }, (_, i) => i - 7).map((v) => <i key={v} className={(v === 0 ? 'zero ' : '') + (v === mark ? 'on' : '')} />)}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="g-np-sec">
      <h4 className="g-np-h"><span>{title}</span></h4>
      {children}
    </section>
  )
}

function CountryBlock({ s, c, mine, seat }: { s: GameState; c: Country; mine: boolean; seat?: number }) {
  const notes = activeNotes(c, s.worldTurns)
  const tokens = traceTokens(c, seat)
  const cap = content.tables.world.stabilityCap[c.ideology] ?? content.tables.world.stability.max
  return (
    <article className={'g-np-country' + (mine ? ' mine' : '')}>
      <header>
        <Seal name={c.name} size={40} />
        <div>
          <h5>{c.name}{mine && <small className="g-np-here">вы здесь</small>}</h5>
          <p className="g-np-full">{countryFull(c.name)}{COUNTRY_LORE[c.name] ? ` · ${COUNTRY_LORE[c.name].emblem}` : ''}</p>
        </div>
      </header>
      <dl className="g-np-dl">
        <dt>Позиция</dt><dd>{glyphText(c.pos)}</dd>
        <dt>Строй</dt><dd><b>{c.ideology}</b></dd>
        <dt>Стабильность</dt><dd>{c.stability} из {cap}{c.powerChanges ? ` · смен власти: ${c.powerChanges}` : ''}</dd>
        <dt>Доминирует</dt><dd>{c.dominant}</dd>
        <dt>Отчуждён</dt><dd>{c.alienated}</dd>
        <dt>Тип</dt><dd>{c.multicultural ? 'мультикультурная' : 'гомогенная'}</dd>
        <dt>Основные</dt><dd>{c.mainRaces.join(', ')} · {c.mainCultures.join(', ')}</dd>
        <dt>Меньшинства</dt><dd>{[...c.minorityRaces, ...c.minorityCultures].join(', ') || 'нет'}</dd>
        <dt>В моде</dt><dd>{c.fashionIn}<span className="g-muted"> · не в моде: {c.fashionOut}</span></dd>
        {tokens.length > 0 && <><dt>След</dt><dd>{tokens.map((t) => <span key={t.channel} className={'g-np-token' + (t.mine ? ' mine' : '')}>{t.channel} {'●'.repeat(t.n)}</span>)}</dd></>}
      </dl>
      {notes.length > 0 && <ul className="g-np-notes">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
    </article>
  )
}

/** Газета мира: одна для всех; country — страна читателя (её помечаем), seat — чьи жетоны следа отметить. */
export function Paper({ s, country, seat, year }: { s: GameState; country?: number; seat?: number; year: number }) {
  // Газету собирают заново при каждом показе: журнал дописывается в тот же массив, а проход по нему дешёвый.
  const ws = wires(s.log)
  const cards = stories(ws).slice(-3).reverse()
  const ups = upheavals(ws).slice(0, 6)
  const trace = traceNews(ws).slice(0, 5)
  const rels = relationNews(ws).slice(0, 4)
  const chronicle = (s.chronicle ?? []).slice(-4).reverse()
  const war = s.war && s.war.over === undefined ? s.war : undefined
  const reader = country !== undefined ? s.world.countries[country] : undefined
  const allies = relationPairs(s, 'союз')
  const foes = relationPairs(s, 'вражда')
  const pair = ([a, b]: [number, number]) => `${s.world.countries[a]?.name} — ${s.world.countries[b]?.name}`
  const issue = s.worldTurns ? `Выпуск № ${s.worldTurns}` : 'Нулевой выпуск'
  return (
    <div className="g-np">
      <header className="g-np-mast">
        <p className="g-np-top"><span>{issue}</span><span>Сч. {year}</span><span>цена 1 {reader ? COUNTRY_LORE[reader.name]?.currency ?? 'монета' : 'монета'}</span></p>
        <h2>Вестник<br />Обитаемых земель</h2>
        <p className="g-np-sub">Сводка Бюро переписи для пяти стран · выходит каждый мировой ход</p>
      </header>

      {cards.length ? (
        <div className="g-np-stories">{cards.map((st, i) => <StoryBlock key={`${st.turn}-${st.card.id}`} s={s} st={st} lead={i === 0} />)}</div>
      ) : (
        <p className="g-np-empty">Мировых событий ещё не было: карты «Мир» открываются на мировом ходе.</p>
      )}

      {war && (
        <Section title={war.kind === 'мировая' ? 'Мировая война' : 'Война'}>
          <p className="g-np-war"><b>{names(s, war.sides[0])}</b> против <b>{names(s, war.sides[1])}</b>, кругов на «Фронте»: {war.rounds}</p>
          <FrontTrack mark={war.mark} />
          <p className="g-np-caption"><span>{s.world.countries[war.sides[0][0]]?.name}: победа на +7</span><span>{s.world.countries[war.sides[1][0]]?.name}: на −7</span></p>
        </Section>
      )}

      <Section title="Перевороты и подавления">
        {ups.length ? (
          <ul className="g-np-list">
            {ups.map((u, i) => {
              const c = s.world.countries[u.c]
              const ideo = u.text.split(';')[0]
              const stands = u.kind !== 'подавление' && c?.ideology === ideo && !ups.slice(0, i).some((x) => x.c === u.c && x.kind !== 'подавление')
              const active = u.kind === 'подавление' && u.turn === s.worldTurns && c?.suppressed
              return (
                <li key={i}>
                  <Seal name={c?.name ?? ''} size={22} />
                  <span><b>{c?.name}</b>, МХ {u.turn}: {u.kind === 'переворот' ? 'смена власти — ' : u.kind === 'режим' ? 'после войны смена режима — ' : ''}{u.text}
                    {stands && <em className="g-np-badge">у власти</em>}{active && <em className="g-np-badge">действует до следующего МХ</em>}</span>
                </li>
              )
            })}
          </ul>
        ) : <p className="g-np-empty">Власть нигде не менялась, кризисов не было.</p>}
      </Section>

      <Section title="Общественный след">
        {chronicle.length > 0 && (
          <ul className="g-np-list g-np-chron">
            {chronicle.map((x, i) => {
              const c = s.world.countries[x.country]
              const pol = c?.policies?.find((pp) => x.text.startsWith(`«${pp.title}»`) && pp.until > s.worldTurns)
              return <li key={i}><Seal name={c?.name ?? ''} size={22} /><span><b>{c?.name}</b>, МХ {x.worldTurn}: {x.text}{pol && <em className="g-np-badge">до МХ {pol.until}</em>}</span></li>
            })}
          </ul>
        )}
        {trace.length > 0 && <ul className="g-np-list g-np-small">{trace.map((x, i) => <li key={i}><Seal name={s.world.countries[x.c]?.name ?? ''} size={18} /><span>{s.world.countries[x.c]?.name}, МХ {x.turn}: {x.text}</span></li>)}</ul>}
        {!chronicle.length && !trace.length && <p className="g-np-empty">Жетоны следа ещё не сыграли: два жетона одного канала в стране — исход на мировом ходе.</p>}
      </Section>

      <Section title="Союзы и вражда">
        <p className="g-np-rel"><b>Союз:</b> {allies.map(pair).join('; ') || 'нет'}</p>
        <p className="g-np-rel"><b>Вражда:</b> {foes.map(pair).join('; ') || 'нет'}</p>
        <p className="g-np-rel g-muted">Остальные пары — нейтралитет.</p>
        {rels.length > 0 && <ul className="g-np-list g-np-small">{rels.map((r, i) => <li key={i}><span>МХ {r.turn}: {s.world.countries[r.a]?.name} и {s.world.countries[r.b]?.name} — {r.text}</span></li>)}</ul>}
      </Section>

      <Section title="Сводка по странам">
        {s.world.countries.map((c) => <CountryBlock key={c.id} s={s} c={c} mine={c.id === country} seat={seat} />)}
      </Section>

      <Section title="Народы и письмена">
        {CULTURES.map((k) => {
          const lore = CULTURE_LORE[k]
          const where = cultureWhere(s, k)
          const prof = profileGroups(s.world.cultures[k] ?? [])
          return (
            <article key={k} className="g-np-culture">
              <figure><img src={scriptUrl(k)} alt={`${k}: ${lore.script}`} /><figcaption>{lore.script}</figcaption></figure>
              <div>
                <h5>{k}</h5>
                <p className="g-np-full">{lore.home}</p>
                <p><b>Живут:</b> {where.main.length ? `основная — ${where.main.map((c) => c.name).join(', ')}` : 'нигде не основная'}{where.minor.length ? `; меньшинство — ${where.minor.map((c) => c.name).join(', ')}` : ''}</p>
                <p><b>Сильно:</b> {prof.strong.join(', ') || '—'}</p>
                <p><b>Умеренно:</b> {prof.moderate.join(', ') || '—'}</p>
                <p className="g-muted"><b>Посередине:</b> {prof.neutral.join(', ') || '—'}</p>
                <p><b>Обряд:</b> {lore.rite}</p>
                <p><b>Имена:</b> {lore.people.map(([n, what]) => `${n} — ${what}`).join('; ')}</p>
              </div>
            </article>
          )
        })}
      </Section>
      <p className="g-np-foot">Печатано в типографии Бюро. Перепечатка разрешена всем пяти странам.</p>
    </div>
  )
}
