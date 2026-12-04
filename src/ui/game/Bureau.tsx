/**
 * Вкладка «Бюро» (этап 5в-3): шкаф Генерального инспектора. «Письмо Предшественника» по главам (снимок лорбука
 * подгружается, только когда его открывают), «Азбука семи письменностей» постранично, место под правила для телефона.
 */
import { useEffect, useState } from 'react'
import { artUrl } from './art.ts'
import { inline, parseLetter, type Block, type Chapter } from './letter.ts'
import { azbukaUrl } from './lore.ts'
import { CULTURES } from '../../data/schema.ts'

type Shelf = 'письмо' | 'азбука' | 'правила'
const SHELVES: [Shelf, string][] = [['письмо', 'Письмо'], ['азбука', 'Азбука'], ['правила', 'Правила']]

/** Глава письма загружается один раз на сеанс. */
let cache: Chapter[] | undefined
async function loadLetter(): Promise<Chapter[]> {
  if (!cache) cache = parseLetter((await import('../../../reference/lore/letter_ru.md?raw')).default)
  return cache
}

function Text({ text }: { text: string }) {
  return <>{inline(text).map((x, i) => (x.b ? <b key={i}>{x.text}</b> : x.i ? <i key={i}>{x.text}</i> : <span key={i}>{x.text}</span>))}</>
}

function BlockView({ b }: { b: Block }) {
  switch (b.t) {
    case 'p': return <p><Text text={b.text} /></p>
    case 'note': return <p className="g-bu-note"><Text text={b.text} /></p>
    case 'img': return b.img ? <figure className="g-bu-fig"><img src={artUrl(b.img)} alt={b.caption} loading="lazy" /></figure> : null
    case 'quote': return (
      <blockquote className="g-bu-secret">
        {b.head && <p className="g-bu-grif">{b.head}</p>}
        {b.lines.map((l, i) => <p key={i}><Text text={l} /></p>)}
      </blockquote>
    )
    case 'table': return (
      <div className="g-bu-table"><table>
        <thead><tr>{b.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}><Text text={c} /></td>)}</tr>)}</tbody>
      </table></div>
    )
    case 'list': {
      const items = b.items.map((it, i) => <li key={i}>{it.img && <img src={artUrl(it.img)} alt="" loading="lazy" />}<Text text={it.text} /></li>)
      return b.ordered ? <ol className="g-bu-list">{items}</ol> : <ul className="g-bu-list">{items}</ul>
    }
  }
}

function Letter() {
  const [chapters, setChapters] = useState<Chapter[] | undefined>(cache)
  const [open, setOpen] = useState<number | undefined>()
  const [failed, setFailed] = useState(false)
  useEffect(() => { if (!chapters) loadLetter().then(setChapters, () => setFailed(true)) }, [chapters])
  if (failed) return <p className="mk-muted">Письмо не загрузилось. Проверь связь и открой вкладку ещё раз.</p>
  if (!chapters) return <p className="mk-muted">Достаю папку из ящика…</p>
  if (open === undefined) return (
    <div className="g-bu-toc">
      <p className="g-bu-to">Генеральному инспектору Бюро переписи, вступающему в должность. Лично. Вскрыть по принятии дел.</p>
      <ol>{chapters.map((c, i) => <li key={i}><button onClick={() => setOpen(i)}>{c.title}</button></li>)}</ol>
    </div>
  )
  const ch = chapters[open]
  return (
    <article className="g-bu-letter">
      <button className="g-bu-back" onClick={() => setOpen(undefined)}>← Оглавление</button>
      <h3>{ch.title}</h3>
      {ch.blocks.map((b, i) => <BlockView key={i} b={b} />)}
      <nav className="g-bu-nav">
        {open > 0 ? <button onClick={() => setOpen(open - 1)}>← {chapters[open - 1].title.split('.')[0]}</button> : <span />}
        {open < chapters.length - 1 ? <button onClick={() => setOpen(open + 1)}>{chapters[open + 1].title.split('.')[0]} →</button> : <span />}
      </nav>
    </article>
  )
}

function Azbuka() {
  const pages = ['Общие правила', ...CULTURES]
  return (
    <div className="g-bu-azbuka">
      <p>Вывески «Города» написаны семью письменностями — каждую можно прочитать: язык под письмом русский, меняется только запись. Начни с гласных, потом согласные; в конце страницы — что прочитать и ответы. Страницу можно открыть крупно.</p>
      {pages.map((title, i) => (
        <figure key={i}>
          <figcaption>{i ? `${title} · стр. ${i + 1}` : title}</figcaption>
          <a href={azbukaUrl(i)} target="_blank" rel="noopener"><img src={azbukaUrl(i)} alt={`Азбука: ${title}`} loading="lazy" /></a>
        </figure>
      ))}
    </div>
  )
}

/** Шкаф Бюро: общий для всех, кто держит телефон. */
export function Bureau() {
  const [shelf, setShelf] = useState<Shelf>('письмо')
  return (
    <div className="g-bu">
      <header className="g-bu-head">
        <p className="mk-form">Бюро переписи · шкаф Генерального инспектора</p>
        <div className="g-bu-shelves" role="tablist">{SHELVES.map(([id, label]) => <button key={id} role="tab" aria-selected={shelf === id} className={shelf === id ? 'on' : ''} onClick={() => setShelf(id)}>{label}</button>)}</div>
      </header>
      {shelf === 'письмо' && <Letter />}
      {shelf === 'азбука' && <Azbuka />}
      {shelf === 'правила' && (
        <div className="g-bu-rules">
          <h3>Рабочие обязанности</h3>
          <p>Здесь будут правила, переписанные для телефона: ход, рынок, проверки, мир, эмиграция, наследники — коротко и с примерами.</p>
          <p className="mk-muted">Пока раздел готовится, подсказки к правилам — в самих окнах игры: у вариантов выбора, в разборе броска и в «Паспорте».</p>
        </div>
      )}
    </div>
  )
}
