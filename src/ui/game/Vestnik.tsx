/**
 * Полка «Вестник» в шкафу Бюро (Август, 10.12): «Вестник Академии · спецвыпуск «Народы Обитаемых земель»» постранично —
 * обложка с содержанием, «От редакции», карта родин, семь статей, каждая ещё раз письмом своей культуры (набирает игра:
 * typeset.ts), и таблицы с семейным снимком и гравюрой. Снимок журнала подгружается, только когда полку открывают.
 */
import { useEffect, useMemo, useState } from 'react'
import { artUrl } from './art.ts'
import { inline } from './letter.ts'
import { azbukaUrl } from './lore.ts'
import { useScripts } from './scriptsData.ts'
import { fitUnit, pageSvg, parseArticles, typeset, type Article } from './typeset.ts'
import { ACCENT, GEN, INK, parseVestnik, type VBlock, type VPage } from './vestnik.ts'
import { CULTURES } from '../../data/schema.ts'
import type { Culture } from '../../engine/types.ts'

interface Issue { pages: VPage[]; articles: Article[] }
let cache: Issue | undefined
async function loadIssue(): Promise<Issue> {
  if (!cache) {
    const md = (await import('../../../reference/lore/vestnik_ru.md?raw')).default
    cache = { pages: parseVestnik(md), articles: parseArticles(md) }
  }
  return cache
}

/** Поле страницы письмом — как у журнала: 518 × 660, статья на две страницы. */
const W = 518, H = 660

function Text({ text }: { text: string }) {
  return <>{inline(text).map((x, i) => (x.b ? <b key={i}>{x.text}</b> : x.i ? <i key={i}>{x.text}</i> : <span key={i}>{x.text}</span>))}</>
}

/** Картинка журнала: по касанию открывается крупно в новой вкладке. */
function Plate({ img, caption, kind }: { img: string; caption: string; kind?: 'photo' | 'engraving' | 'map' | 'cover' }) {
  const src = artUrl(img)
  return (
    <figure className={`g-vs-fig ${kind ?? ''}`}>
      <a href={src} target="_blank" rel="noopener"><img src={src} alt={caption} loading="lazy" /></a>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}

function Blocks({ blocks, page }: { blocks: VBlock[]; page: VPage }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h': return <h4 key={i} className="g-vs-h">{b.text}</h4>
          case 'p': return <p key={i}><Text text={b.text} /></p>
          case 'sig': return <p key={i} className="g-vs-sig">{b.text}</p>
          case 'img': return <Plate key={i} img={b.img} caption={b.caption} kind={page.kind === 'карта' ? 'map' : b.img.includes('/E') ? 'engraving' : 'photo'} />
          case 'list': {
            const items = b.items.map((it, k) => {
              // Родины на карте — с точкой цвета культуры.
              const c = page.kind === 'карта' ? CULTURES.find((x) => it.startsWith(`**${x}**`)) : undefined
              return <li key={k}>{c && <i className="g-vs-dot" style={{ background: ACCENT[c] }} />}<Text text={it} /></li>
            })
            return b.ordered ? <ol key={i} className="g-vs-ol">{items}</ol> : <ul key={i} className={page.kind === 'карта' ? 'g-vs-homes' : 'g-vs-ul'}>{items}</ul>
          }
        }
      })}
    </>
  )
}

/** Статья письмом культуры: игра набирает её сама тем же наборщиком, что и страницы для журнала. */
function ScriptPages({ article }: { article: Article }) {
  const scripts = useScripts()
  const pages = useMemo(() => {
    if (!scripts) return undefined
    const unit = fitUnit(scripts, article, 2, W, H)
    const lay = typeset(scripts, article, unit, W, H)
    return lay.pages.map((p) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pageSvg(p, W, H, INK, ACCENT[article.culture]))}`)
  }, [scripts, article])
  if (!pages) return <p className="mk-muted">Набираю статью письмом {GEN[article.culture]}…</p>
  return (
    <>
      {pages.map((src, i) => (
        <figure key={i} className="g-vs-script">
          <a href={src} target="_blank" rel="noopener"><img src={src} alt={`${article.culture}: страница ${i + 1} письмом ${GEN[article.culture]}`} /></a>
          <figcaption>{pages.length > 1 ? `страница ${i + 1} из ${pages.length}` : ''}</figcaption>
        </figure>
      ))}
      <p className="g-vs-hint">Знаки читаются по «Азбуке семи письменностей»: <a href={azbukaUrl(CULTURES.indexOf(article.culture) + 1)} target="_blank" rel="noopener">страница «{article.culture}»</a>. Заглавных букв и знаков препинания в письменностях нет: название и разделы выделены цветом.</p>
    </>
  )
}

function Rubric({ page }: { page: VPage }) {
  const r = page.kind === 'редакция' ? 'От редакции'
    : page.kind === 'карта' ? 'Приложение к выпуску · карта'
      : page.kind === 'статья' ? `Народы Обитаемых земель · ${page.no}`
        : page.kind === 'письмом' ? `Народы Обитаемых земель · письмом ${page.culture ? GEN[page.culture] : ''}`
          : page.kind === 'таблица' ? page.title : ''
  return <p className="g-vs-rub">{r}</p>
}

function PageView({ page, article }: { page: VPage; article?: Article }) {
  if (page.kind === 'письмом') {
    return (
      <>
        <Rubric page={page} />
        <h3 className="g-vs-tt">{page.culture}<small>та же статья {page.title.toLowerCase()}</small></h3>
        {article && <ScriptPages article={article} />}
      </>
    )
  }
  if (page.kind === 'таблица') {
    return (
      <>
        <Rubric page={page} />
        <Blocks blocks={page.blocks} page={page} />
      </>
    )
  }
  return (
    <>
      <Rubric page={page} />
      <h3 className="g-vs-tt">{page.kind === 'статья' || page.kind === 'карта' ? page.title : page.sub}{(page.kind === 'статья' || page.kind === 'карта') && page.sub && <small>{page.sub}</small>}</h3>
      {page.lead && <p className="g-vs-lead">{page.lead}</p>}
      <div className={page.kind === 'редакция' ? 'g-vs-ed' : ''}><Blocks blocks={page.blocks} page={page} /></div>
      {page.kind === 'статья' && <p className="g-vs-end">⁂</p>}
    </>
  )
}

/** Обложка и содержание: статья, письмом, таблица — по культурам. */
function Cover({ issue, go }: { issue: Issue; go: (i: number) => void }) {
  const cover = issue.pages.find((p) => p.kind === 'обложка')
  const img = cover?.blocks.find((b): b is Extract<VBlock, { t: 'img' }> => b.t === 'img')
  const idx = (pred: (p: VPage) => boolean) => issue.pages.findIndex(pred)
  const rows = issue.pages.flatMap((p, i) => (p.kind === 'статья' ? [{ c: p.culture as Culture, i }] : []))
  return (
    <div className="g-vs-cover">
      <p className="g-vs-mast-top"><span>Отделение антропологии и этнографии</span><span>Специальный выпуск · г. Счёта 262</span></p>
      <p className="g-vs-mast">Вестник Академии</p>
      <h3 className="g-vs-cover-tt">{cover?.sub}</h3>
      {cover?.lead && <p className="g-vs-cover-sub">{cover.lead}</p>}
      {img && <Plate img={img.img} caption={img.caption} kind="cover" />}
      <p className="g-vs-rub">Содержание</p>
      <ol className="g-vs-toc">
        <li><button onClick={() => go(idx((p) => p.kind === 'редакция'))}>От редакции</button></li>
        <li><button onClick={() => go(idx((p) => p.kind === 'карта'))}><i className="g-vs-dot ring" />Карта родин</button></li>
        {rows.map(({ c, i }) => {
          const tables = issue.pages.flatMap((p, k) => (p.kind === 'таблица' && p.culture === c ? [k] : []))
          return (
            <li key={c} className="g-vs-toc-c">
              <button onClick={() => go(i)}><i className="g-vs-dot" style={{ background: ACCENT[c] }} />{c}</button>
              <span>
                <button onClick={() => go(idx((p) => p.kind === 'письмом' && p.culture === c))}>письмом</button>
                {tables.map((k, n) => <button key={k} onClick={() => go(k)}>{tables.length > 1 ? `таблица ${n + 1}` : 'таблица'}</button>)}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function Vestnik() {
  const [issue, setIssue] = useState<Issue | undefined>(cache)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState<number | undefined>()
  useEffect(() => { if (!issue) loadIssue().then(setIssue, () => setFailed(true)) }, [issue])
  if (failed) return <p className="mk-muted">Журнал не загрузился. Проверь связь и открой полку ещё раз.</p>
  if (!issue) return <p className="mk-muted">Достаю журнал с полки…</p>
  const go = (i: number) => { setOpen(i); document.querySelector('.g-bu')?.scrollIntoView({ block: 'start' }) }
  if (open === undefined || issue.pages[open]?.kind === 'обложка') return <div className="g-vs"><Cover issue={issue} go={go} /></div>
  const page = issue.pages[open]
  const article = page.kind === 'письмом' ? issue.articles.find((a) => a.culture === page.culture) : undefined
  const label = (p: VPage) => (p.kind === 'письмом' ? `${p.culture} письмом` : p.kind === 'статья' ? p.title : p.kind === 'карта' ? 'Карта родин' : p.kind === 'редакция' ? 'От редакции' : p.title.split(' · ').slice(1).join(' · ') + ', таблица')
  return (
    <article className="g-vs" style={{ ['--acc' as string]: page.accent }}>
      <button className="g-bu-back" onClick={() => setOpen(undefined)}>← Содержание</button>
      <div className="g-vs-page"><PageView page={page} article={article} /></div>
      <nav className="g-bu-nav">
        {open > 1 ? <button onClick={() => go(open - 1)}>← {label(issue.pages[open - 1])}</button> : <span />}
        {open < issue.pages.length - 1 ? <button onClick={() => go(open + 1)}>{label(issue.pages[open + 1])} →</button> : <span />}
      </nav>
    </article>
  )
}
