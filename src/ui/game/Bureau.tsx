/**
 * Вкладка «Бюро» (этап 5в-3): шкаф Генерального инспектора. «Письмо Предшественника» по главам (снимок лорбука
 * подгружается, только когда его открывают), «Азбука семи письменностей» постранично, «Вестник Академии · спецвыпуск» и
 * папка «Карты» (Август, 10.12), полка пластинок (Август, 09.12), «Правила» — пособие Бюро с пометками Предшественника (14.12).
 */
import { useEffect, useState } from 'react'
import { artUrl } from './art.ts'
import { inline, parseLetter, type Block, type Chapter } from './letter.ts'
import { azbukaUrl } from './lore.ts'
import { Maps } from './Maps.tsx'
import { Vestnik } from './Vestnik.tsx'
import { Vinyl } from './Vinyl.tsx'
import type { Staff } from './staff.ts'
import { CULTURES } from '../../data/schema.ts'

type Shelf = 'письмо' | 'азбука' | 'вестник' | 'карты' | 'пластинки' | 'правила'
const SHELVES: [Shelf, string][] = [['письмо', 'Письмо'], ['азбука', 'Азбука'], ['вестник', 'Вестник'], ['карты', 'Карты'], ['пластинки', 'Пластинки'], ['правила', 'Правила']]

/** Письмо и правила загружаются один раз на сеанс, когда их открывают. */
const caches: Record<string, Chapter[]> = {}
const LOADERS: Record<'письмо' | 'правила', () => Promise<{ default: string }>> = {
  'письмо': () => import('../../../reference/lore/letter_ru.md?raw'),
  'правила': () => import('../../data/rules/pravila_ru.md?raw'),
}
async function loadBook(id: 'письмо' | 'правила'): Promise<Chapter[]> {
  caches[id] ??= parseLetter((await LOADERS[id]()).default)
  return caches[id]
}

/**
 * Страницы правил по плану (ответ соавтора 14.12): пишутся по одной, соавтор сверяет каждую с концепцией.
 * Ещё не написанные видны в оглавлении серыми.
 */
const RULE_PAGES = [
  'Подготовка партии', 'Цель: жизнь, счастье и смысл', 'Ход: кубик, клетки, развилки, мировые часы', 'Герой: характеристики, здоровье, Возможности',
  'Беды и институты: смерть, срыв, тюрьма, больница, кабала', 'Проверки и козыри', 'Рынок: слоты, работа, лечение, Город', 'Класс и общество',
  'Страны и мир: строи, кризисы, смена власти, война', 'Эмиграция', 'Семья', 'Конец партии: Итог жизни и «Итог мира»', 'Режимы: Быль, Сказка, Фронт; течение жизни',
]

function Text({ text }: { text: string }) {
  return <>{inline(text).map((x, i) => (x.b ? <b key={i}>{x.text}</b> : x.i ? <i key={i}>{x.text}</i> : <span key={i}>{x.text}</span>))}</>
}

function BlockView({ b }: { b: Block }) {
  switch (b.t) {
    case 'p': return <p><Text text={b.text} /></p>
    case 'note': return <p className="g-bu-note"><Text text={b.text} /></p>
    case 'img': {
      if (!b.img) return null
      const src = artUrl(b.img)
      // Снимок открывается крупно в новой вкладке (карты и пособия мелкие на телефоне); кадр с кассеты — с экраном поверх.
      return (
        <figure className={`g-bu-fig${b.osd ? ' vhs' : ''}`}>
          <a className="g-bu-ph" href={src} target="_blank" rel="noopener">
            <img src={src} alt={b.caption} loading="lazy" />
            {b.osd && <span className="g-bu-osd">{b.osd.map((l, i) => <span key={i}>{l}</span>)}</span>}
          </a>
          {b.caption && <figcaption>{b.caption}</figcaption>}
        </figure>
      )
    }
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
      // У расы — портрет; у культуры — образец её письма, по касанию — её страница «Азбуки».
      const items = b.items.map((it, i) => (
        <li key={i}>
          {it.img && (it.culture
            ? <a className="g-bu-sample" href={azbukaUrl(CULTURES.indexOf(it.culture) + 1)} target="_blank" rel="noopener" title={`${it.culture}: страница «Азбуки»`}><img src={artUrl(it.img)} alt={`Письмо: ${it.culture}`} loading="lazy" /></a>
            : <img src={artUrl(it.img)} alt="" loading="lazy" />)}
          <Text text={it.text} />
        </li>
      ))
      return b.ordered ? <ol className="g-bu-list">{items}</ol> : <ul className="g-bu-list">{items}</ul>
    }
  }
}

/** Письмо Предшественника и «Рабочие обязанности»: оглавление → глава, листать вперёд и назад. */
function Book({ id }: { id: 'письмо' | 'правила' }) {
  const [chapters, setChapters] = useState<Chapter[] | undefined>(caches[id])
  const [open, setOpen] = useState<number | undefined>()
  const [failed, setFailed] = useState(false)
  useEffect(() => { if (!chapters) loadBook(id).then(setChapters, () => setFailed(true)) }, [chapters, id])
  // Новая глава — с начала (Август, 14.12: «перекидывало на конец следующего письма»): шкаф прокручивается к шапке.
  useEffect(() => { if (open !== undefined) document.querySelector('.g-bu')?.scrollIntoView({ block: 'start' }) }, [open])
  if (failed) return <p className="mk-muted">{id === 'письмо' ? 'Письмо' : 'Пособие'} не загрузилось. Проверь связь и открой полку ещё раз.</p>
  if (!chapters) return <p className="mk-muted">Достаю папку из ящика…</p>
  if (open === undefined && id === 'правила') {
    const num = (t: string) => Number(/^(\d+)\./.exec(t)?.[1])
    return (
      <div className="g-bu-toc">
        <p className="g-bu-to">Пособие Бюро переписи. Рабочие обязанности Генерального инспектора. Пометки на полях — рукой Предшественника: совет, а не правило.</p>
        <ol>{RULE_PAGES.map((title, i) => {
          const at = chapters.findIndex((c) => num(c.title) === i + 1)
          return <li key={i}>{at >= 0 ? <button onClick={() => setOpen(at)}>{chapters[at].title}</button> : <span className="g-bu-soon">{i + 1}. {title} <small>— пишется</small></span>}</li>
        })}</ol>
      </div>
    )
  }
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
      <p>Вывески «Города» написаны семью письменностями — у каждого народа своё письмо, общего языка в Обитаемых землях нет. Под знаками — перевод на язык игры, поэтому прочитать можно каждую вывеску. Начни с гласных, потом согласные; в конце страницы — что прочитать и ответы. Страницу можно открыть крупно.</p>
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
export function Bureau({ staff }: { staff?: Staff | undefined }) {
  const [shelf, setShelf] = useState<Shelf>('письмо')
  return (
    <div className="g-bu">
      <header className="g-bu-head">
        <div className="g-bu-id">
          <p className="mk-form">Бюро переписи · шкаф Генерального инспектора</p>
          {/* Служебное удостоверение того, кто открыл дело: портрет растёт с выслугой (staff.ts, 14.12). */}
          {staff && <figure className="g-bu-badge"><img src={artUrl(staff.img)} alt="" /><figcaption>{staff.title}</figcaption></figure>}
        </div>
        <div className="g-bu-shelves" role="tablist">{SHELVES.map(([id, label]) => <button key={id} role="tab" aria-selected={shelf === id} className={shelf === id ? 'on' : ''} onClick={() => setShelf(id)}>{label}</button>)}</div>
      </header>
      {shelf === 'письмо' && <Book key="письмо" id="письмо" />}
      {shelf === 'азбука' && <Azbuka />}
      {shelf === 'вестник' && <Vestnik />}
      {shelf === 'карты' && <Maps />}
      {shelf === 'пластинки' && <Vinyl />}
      {shelf === 'правила' && <Book key="правила" id="правила" />}
    </div>
  )
}
