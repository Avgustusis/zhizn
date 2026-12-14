/**
 * «Итог мира» — конец партии (этап 7г, 14.12): страница учебника. Сначала — в какую эпоху перешёл мир и запись в
 * учебнике, из чего сложился индекс эпохи (engine/epoch.ts, таблицы концепции); ниже — жизни (кто сколько счастья
 * унёс, смысл теперь открыт всем) и страны, какими их оставили.
 */
import { epochOf } from '../../engine/epoch.ts'
import type { GameState, Player } from '../../engine/types.ts'
import { SEGMENTS } from '../../data/schema.ts'
import { artUrl, countryColor, portraitOf } from './art.ts'
import { content, signed, splitName } from './content.ts'

/** Чем кончилась жизнь — по полу героя. */
function fate(p: Player): string {
  const f = p.sex === 'ж'
  if (p.finished) return f ? 'прожила жизнь до конца' : 'прожил жизнь до конца'
  if (p.alive) return `${f ? 'жива' : 'жив'} · ${SEGMENTS[p.seg]}`
  return `${f ? 'умерла' : 'умер'}: ${p.death?.cause} · ${p.death?.seg}`
}

export function WorldSummary({ s, onNew, onLook }: { s: GameState; onNew: () => void; onLook: () => void }) {
  const ep = epochOf(s, content)
  const lives = [...s.players].sort((a, b) => b.happiness - a.happiness || (b.death?.round ?? 999) - (a.death?.round ?? 999))
  return (
    <div className="g-overlay"><article className="g-form g-ask g-epoch">
      <p className="mk-form">Летопись мира · итог эпохи · мировых ходов {s.worldTurns}</p>
      <h2 className="g-form-title">{ep.name}</h2>
      <blockquote className="g-epoch-quote">{ep.quote}</blockquote>
      <p className="g-epoch-index">Индекс эпохи <b>{signed(ep.index)}</b>{ep.special ? <span> · особая эпоха: {ep.special}</span> : null}</p>

      <h3 className="g-items-h">Из чего сложилась эпоха</h3>
      <table className="g-epoch-lines"><tbody>
        {ep.lines.map((l) => <tr key={l.what}><td>{l.what}</td><td>{l.n} × {signed(l.each)}</td><td className={l.total > 0 ? 'up' : 'down'}>{signed(l.total)}</td></tr>)}
      </tbody></table>

      <h3 className="g-items-h">Жизни</h3>
      <ol className="g-epoch-lives">
        {lives.map((p, i) => {
          const { no, call } = splitName(p.name)
          const m = p.meaning ? content.meanings.find((x) => x.id === p.meaning!.id) : undefined
          const art = portraitOf(p)
          return (
            <li key={p.seat} className={i === 0 ? 'first' : ''}>
              {art && <img src={artUrl(art)} alt={p.race} />}
              <div>
                <span className="g-epoch-who"><b>«{call}»</b>{no && <small>№ {no}</small>}{s.config.seats[p.seat]?.ai && <span className="mk-ai">ИИ</span>}</span>
                <small>{p.race} · {p.cls} · {s.world.countries[p.country]?.name} · {fate(p)}</small>
                <small>Смысл: {m ? `«${m.title}»` : 'не найден'}</small>
              </div>
              <span className="g-epoch-hap" title="счастье">{p.happiness}</span>
            </li>
          )
        })}
      </ol>

      <h3 className="g-items-h">Страны, какими их оставили</h3>
      <ul className="g-epoch-countries">
        {s.world.countries.map((c) => (
          <li key={c.id} style={{ borderColor: countryColor(c.name) }}>
            <b>{c.name}</b> — {c.ideology}, {c.pos}; стабильность {c.stability}
            <small>правит {c.dominant}, отчуждён {c.alienated}{ep.coups[c.id] ? ` · смен власти: ${ep.coups[c.id]}` : ' · власть не менялась'}</small>
          </li>
        ))}
      </ul>

      <div className="g-sign"><button className="mk-main" onClick={onNew}>Новая партия</button><button className="g-chip" onClick={onLook}>Посмотреть дело</button></div>
    </article></div>
  )
}
