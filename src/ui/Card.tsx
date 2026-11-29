/**
 * Карта на экране: правило по строкам, карта целиком, кнопка варианта. Общие для пробной партии и проверки вёрстки
 * (tools/layout-audit.tsx).
 */
import { loadContent } from '../data/content.ts'
import { renderNodes } from '../data/render.ts'
import type { Option } from '../engine/types.ts'
import { Rich } from './Rich.tsx'
import { capital, compactLines, glyphText, layoutSrc, noteBeyondLabel, traceChannel } from './text.ts'

const content = loadContent()

/** Событие «Фронта» в виде карты: клетка трека, d10, текст, эффект (строка «Офицер» — в тексте эффекта). */
function frontCard(id: string): (typeof content.decks)[string][number] | undefined {
  const e = content.front.events.find((x) => x.id === id)
  if (!e) return undefined
  const cell = content.front.cells.find((c) => c.cell === e.cell)?.title ?? ''
  return { id: e.id, n: e.n, title: `${e.title} (клетка ${e.cell > 0 ? '+' : ''}${e.cell} «${cell}», d10 = ${e.n})`, text: e.text, src: e.src, kind: 'Б', tags: e.tags, effect: e.effect }
}

/** Правило карты по строкам: подпись группы слева, строки под ней (замечание Августа 26.11). */
export function SrcLayout({ src, channel }: { src: string; channel?: string }) {
  if (!src) return null
  return (
    <span className="src src-grid">
      {layoutSrc(src).map((g, i) => g.label
        ? [<span key={`l${i}`} className="src-label"><Rich text={g.label} channel={channel} /></span>, <span key={`v${i}`}>{g.lines.map((l, k) => <span key={k} className="src-line"><Rich text={l} channel={channel} /></span>)}</span>]
        : <span key={`v${i}`} className="src-wide">{g.lines.map((l, k) => <span key={k} className="src-line"><Rich text={l} channel={channel} /></span>)}</span>)}
    </span>
  )
}

/** Карта целиком, как в настольной версии: название, текст, оригинальный эффект, теги — и что из неё вышло. */
export function CardPanel({ id, deck, who, cls, result, pending, head, onClose }: { id: string; deck: string; who: string; cls?: string; result: string[]; pending: boolean; head?: string; onClose: () => void }) {
  const card = Object.values(content.decks).flat().find((c) => c.id === id) ?? frontCard(id)
  if (!card) return null
  const channel = traceChannel(card.trace, cls, content.tables.social.channels)
  // Пока выбираешь, правило карты — в вариантах ниже (без повтора, замечание Августа 25.11).
  return (
    <article className="cardpanel">
      <p className="who">{who} · {deck}{card.cls ? ` · ${card.cls}` : ''} · {{ 'Б': 'бывает', 'П': 'проверка', 'Р': 'решение' }[card.kind]}</p>
      <h3>{card.title}{card.miracle ? ' ✨' : ''}</h3>
      {card.text && <p className="text">{card.text}</p>}
      {/* Пока выбираешь, варианты — в кнопках ниже; на карте — что стоит до них (head), иначе правило целиком. */}
      <SrcLayout src={pending && head !== undefined ? head : card.src} channel={channel} />
      <p className="tags">{card.tags.join(' ')}</p>
      {card.trace && <p className="tags"><Rich text={card.trace} channel={channel} /></p>}
      {result.length > 0 && <div className="result"><h4>Что вышло</h4>{result.map((r, i) => <p key={i}><Rich text={r} /></p>)}</div>}
      {!pending && <button onClick={onClose}>Закрыть карту</button>}
      {pending && <p className="num">выбери вариант ниже</p>}
    </article>
  )
}

/** Вариант ответа: проверка (тег, характеристика, сложность, поправки, шанс) и что будет — без выбора вслепую. */
export function OptionButton({ o, market, words, onPick }: { o: Option; market: boolean; words?: string; onPick: () => void }) {
  const c = o.check
  // Есть слова карты («А) затянуться: …») — показываем их вместо разбора эффекта.
  const parsed = o.effect && !words ? renderNodes(o.effect) : []
  // Разбор, повторяющий название варианта, не печатаем; остаток — мелко рядом («+1 Мудрость (до 7)», замечание 26.11).
  const one = parsed.length === 1 ? glyphText(parsed[0]) : ''
  const extra = one ? noteBeyondLabel(glyphText(o.label), one) : ''
  const lines = one && extra !== one ? [] : parsed
  return (
    <div className="option">
      <button onClick={onPick}>{words ? <SrcLayout src={words} /> : capital(glyphText(o.label))}{extra && !lines.length ? <span className="num"> {extra}</span> : null}{o.note ? <span className="opt-note"> {o.note.split(' ‖ ').map((x, i) => <span key={i}>{i ? <br /> : null}<Rich text={capital(x)} /></span>)}</span> : null}</button>
      {c && (
        <p className="chk">
          🎲 {c.stat} {c.dc}{c.tags.length ? ` · ${c.tags.join(' ')}` : ''} · у тебя {c.stat} {c.value}
          {c.mod ? `, поправки ${c.mod > 0 ? '+' : ''}${c.mod}` : ''}{c.adv > 0 ? ', преимущество' : c.adv < 0 ? ', помеха' : ''}
          {c.parts.length ? <span className="num"> ({c.parts.join('; ')})</span> : null} · <b>шанс {Math.round(c.chance * 100)}%</b>
        </p>
      )}
      {lines.length > 0 && (market
        ? <details className="what"><summary>что будет</summary><div className="parsed prose"><SrcLayout src={glyphText(compactLines(lines))} /></div></details>
        : <div className="parsed prose"><SrcLayout src={glyphText(compactLines(lines))} /></div>)}
    </div>
  )
}

