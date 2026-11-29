/**
 * Этап 5а: макет «стола Генерального инспектора» на размер телефона (решено с Августом 29.11).
 * Четыре экрана: стол с личным делом, карта с выбором, бросок, передача хода. Данные — образец (карта настоящая),
 * движок не подключён: это макет для правок вида, а не игра. Иллюстрации — места под них, пока картинки не в репозитории.
 */
import { useState } from 'react'
import '@fontsource/pt-serif/400.css'
import '@fontsource/pt-serif/700.css'
import '@fontsource/pt-serif/400-italic.css'
import '@fontsource/pt-sans/400.css'
import '@fontsource/pt-sans/700.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/600.css'
import './mockup.css'
import { loadContent } from '../../data/content.ts'
import { glyphText, layoutSrc, optionWords } from '../text.ts'

const content = loadContent()
const art = (path: string) => `${import.meta.env.BASE_URL}art/${path}`

/** Страны: цвет и эмблема — «Стиль и сеттинг», «Страны». Стабильность — образец. */
const COUNTRIES = [
  { name: 'Аурелион', short: 'Аур', color: '#C9A13B', stab: 6 },
  { name: 'Кхарадон', short: 'Кха', color: '#7D8791', stab: 4 },
  { name: 'Горн', short: 'Горн', color: '#C2562B', stab: 7, mine: true },
  { name: 'Рассветный Берег', short: 'Рас', color: '#3C8C8F', stab: 5 },
  { name: 'Звёздный Пепел', short: 'Зв.П', color: '#3E3557', stab: 3 },
]
const ME = { no: '279255', call: 'Рыбак Забытых Квитанций', race: 'Ванэи', culture: 'Сарды', country: 'Горн', ideology: 'Национализм', cls: 'Армия', seg: 'Юность', cell: 17 }
const OTHERS = [
  { no: '541203', call: 'Хранитель Пыльного Архива', race: 'Лирены', cls: 'Интеллигенция', country: 'Аурелион', phys: 1, psy: 3, vozm: 4, happy: 3, ai: false },
  { no: '880417', call: 'Савант', race: 'Сэйны', cls: 'Народ', country: 'Кхарадон', phys: -1, psy: 2, vozm: 0, happy: 5, ai: true },
  { no: '316950', call: 'Ронин', race: 'Кессы', cls: 'Мафия', country: 'Горн', phys: 3, psy: -2, vozm: 6, happy: 2, ai: true },
]
const STATS: [string, number][] = [['Сила', 2], ['Вын.', 4], ['Ловк.', 5], ['Инт.', 2], ['Мудр.', 4], ['Хар.', 4], ['Смек.', 3], ['Крас.', 1]]
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

type Screen = 'стол' | 'карта' | 'бросок' | 'передача'
const SCREENS: { id: Screen; label: string; note: string[] }[] = [
  { id: 'стол', label: 'Стол', note: [
    'Сверху — мировые часы: год Счёта, круг, мировой ход, стабильность пяти стран их цветами (своя страна подчёркнута).',
    'Папка «Личное дело» (форма Ж-1) с вкладками: Дело, Журнал, Предметы, Смысл (смысл видишь только ты).',
    'Фото — портрет расы на скрепке; страна — печать её цветом; класс, отрезок и клетка; счётчики здоровья, возможностей и счастья; характеристики; статусы и стигмы — штампами.',
    'Снизу — радио «Общая волна»: сводка Диктора бубнит бегущей строкой, музыка по идеологии страны. Главная кнопка — бросок хода.',
  ] },
  { id: 'карта', label: 'Карта', note: [
    'Карта ложится на стол отдельным листом поверх дела — как документ в Papers, Please.',
    'Сверху полоса краски колоды (Возраст — охра), отрезок, тип карты; место под иллюстрацию в технике колоды (Возраст — чёрно-белое фото).',
    'Текст истории курсивом, общее правило карты — над вариантами; варианты — графы бланка словами карты, у проверки — шанс заранее.',
    'Теги — штампом моноширинным шрифтом внизу. Выбор ставится красным штампом «ПРИНЯТО» (нажми на вариант).',
  ] },
  { id: 'бросок', label: 'Бросок', note: [
    'Бросок 3D6 посреди стола: три кости, под ними — разбор поправок по строкам, как в Baldur’s Gate 3.',
    'Итог против сложности и штамп «УСПЕХ» или «ПРОВАЛ». Плоская анимация сначала, объёмные кости — потом.',
  ] },
  { id: 'передача', label: 'Передача хода', note: [
    'Между людьми дело закрыто: обложка папки с номером и грифом, «передайте телефон».',
    'Открывает только тот, чей ход; смысл жизни и обратная сторона дела другим не видны.',
    'Ниже — лицевые стороны остальных: портрет, номер, класс, страна, здоровье и счастье. ИИ помечены.',
  ] },
]

export default function Mockup() {
  const [screen, setScreen] = useState<Screen>('стол')
  const cur = SCREENS.find((x) => x.id === screen)!
  return (
    <div className="mk-page">
      <nav className="mk-switch">
        {SCREENS.map((x) => <button key={x.id} className={x.id === screen ? 'on' : ''} onClick={() => setScreen(x.id)}>{x.label}</button>)}
      </nav>
      <div className="mk-stage">
        <div className="mk-phone">
          {screen === 'стол' && <Desk />}
          {screen === 'карта' && <CardScreen />}
          {screen === 'бросок' && <RollScreen />}
          {screen === 'передача' && <Handover />}
        </div>
        <aside className="mk-notes">
          <h2>{cur.label}</h2>
          <ol>{cur.note.map((n, i) => <li key={i}>{n}</li>)}</ol>
          <p className="mk-hint">Макет этапа 5а: только вид, движок не подключён. Иллюстрации — места под них, пока картинки не перенесены в репозиторий. Замечания пиши по номерам пунктов.</p>
        </aside>
      </div>
    </div>
  )
}

/** Мировые часы: год, круг, мировой ход, стабильность стран. */
function Clock() {
  return (
    <header className="mk-clock">
      <div className="mk-clock-time"><span>СЧ. 312</span><span>круг 24</span><span>МХ 4 / 10</span></div>
      <div className="mk-clock-track">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < 4 ? 'past' : i === 4 ? 'now' : ''} />)}</div>
      <div className="mk-stab">
        {COUNTRIES.map((c) => (
          <span key={c.name} className={c.mine ? 'mine' : ''} title={c.name}>
            <b style={{ background: c.color }}>{c.stab}</b>{c.short}
          </span>
        ))}
      </div>
    </header>
  )
}

function Dial({ label, value, max = 10, min = -10, warn }: { label: string; value: number; max?: number; min?: number; warn?: boolean }) {
  const share = (value - min) / (max - min)
  return (
    <div className={'mk-dial' + (warn ? ' warn' : '')}>
      <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" className="track" /><circle cx="20" cy="20" r="16" className="fill" strokeDasharray={`${share * 100.5} 100.5`} transform="rotate(-90 20 20)" /></svg>
      <b>{label === 'счастье' ? value : signed(value)}</b>
      <small>{label}</small>
    </div>
  )
}

function Dossier() {
  return (
    <section className="mk-folder">
      <div className="mk-tabs"><span className="on">Дело</span><span>Журнал</span><span>Предметы</span><span>Смысл 🔒</span></div>
      <div className="mk-sheet">
        <div className="mk-sheet-head">
          <span className="mk-form">Бюро переписи · форма Ж-1</span>
          <span className="mk-stamp-open">Дело открыто</span>
        </div>
        <h1 className="mk-no">№ {ME.no}</h1>
        <p className="mk-call">«{ME.call}»</p>
        <div className="mk-id">
          <figure className="mk-photo"><img src={art(`races/${ME.race}.webp`)} alt={ME.race} /><span className="mk-clip" /></figure>
          <dl>
            <dt>Раса</dt><dd>{ME.race}</dd>
            <dt>Культура</dt><dd>{ME.culture} <span className="mk-script" title="место под кусочек письма культуры">письмо</span></dd>
            <dt>Страна</dt><dd><span className="mk-seal" style={{ background: '#C2562B' }}>Г</span>{ME.country} · <i>{ME.ideology}</i></dd>
            <dt>Класс</dt><dd>{ME.cls}</dd>
            <dt>Отрезок</dt><dd>{ME.seg}, клетка {ME.cell} из 30<span className="mk-progress"><i style={{ width: `${(ME.cell / 30) * 100}%` }} /></span></dd>
          </dl>
        </div>
        <div className="mk-dials">
          <Dial label="физ." value={2} /><Dial label="псих." value={0} /><Dial label="возм." value={-2} min={-15} max={15} warn /><Dial label="счастье" value={4} min={0} max={10} />
        </div>
        <div className="mk-stats">{STATS.map(([n, v]) => <span key={n}><small>{n}</small><b>{v}</b></span>)}</div>
        <div className="mk-marks">
          <span className="mk-status">Присяга</span>
          <span className="mk-status">Друг детства</span>
          <span className="mk-stigma">Долг</span>
        </div>
        <div className="mk-journal">
          <h3>Журнал жизни</h3>
          <p>Юность, клетка 16: «Кружок» — шахматы, +1 Интеллект.</p>
          <p>Мировой ход 4: в Звёздном Пепле кризис подавлен.</p>
          <p>Юность, клетка 17: страна — «Закон о заповедниках».</p>
        </div>
      </div>
    </section>
  )
}

/** Радио «Общая волна»: сводка Диктора бубнит, музыка — по идеологии страны. */
function Radio() {
  return (
    <div className="mk-radio">
      <span className="mk-grille" />
      <div>
        <small>Общая волна · {ME.country} · {ME.ideology} · ♪ марш</small>
        <div className="mk-ticker"><span>…бу-бу… сводка Бюро переписи… стабильность Горна — семь… бу-бу-бу… в Звёздном Пепле неспокойно… бу… погода на леднике…</span></div>
      </div>
    </div>
  )
}

function Desk() {
  return (
    <div className="mk-screen">
      <Clock />
      <Dossier />
      <footer className="mk-bottom">
        <Radio />
        <div className="mk-actions">
          <button className="mk-main">🎲 Бросить D6 — ход</button>
          <button>Картотека</button><button>☰</button>
        </div>
      </footer>
    </div>
  )
}

function CardScreen() {
  const card = Object.values(content.decks).flat().find((c) => c.id === 'возраст.юность.37')!
  const ow = optionWords(card.src, ['пройтись по льдинам', 'остаться на берегу'])
  const [picked, setPicked] = useState<number | null>(null)
  return (
    <div className="mk-screen">
      <Clock />
      <div className="mk-under"><Dossier /></div>
      <article className="mk-card" style={{ ['--deck' as string]: '#B8862F' }}>
        <div className="mk-card-band"><span>Возраст · Юность</span><span>решение</span></div>
        <h2>{card.title}</h2>
        <div className="mk-art mk-art-photo"><span>иллюстрация · чёрно-белое фото</span></div>
        <p className="mk-card-text">{card.text}</p>
        {ow.head && <p className="mk-card-rule">{glyphText(ow.head)}</p>}
        <div className="mk-options">
          {ow.words.map((w, i) => (
            <button key={i} className={'mk-option' + (picked === i ? ' picked' : '')} onClick={() => setPicked(i)}>
              <span className="mk-box">{picked === i ? '✕' : ''}</span>
              <span className="mk-option-text">{layoutSrc(glyphText(w!)).map((g) => [g.label, ...g.lines].filter(Boolean).join(' ')).join(' ')}</span>
              {i === 0 && <span className="mk-chance">🎲 Ловкость 12 · у тебя 5, поправки +3 · <b>шанс 91%</b></span>}
              {picked === i && <span className="mk-stamp-ok">Принято</span>}
            </button>
          ))}
        </div>
        <p className="mk-tags">{card.tags.join(' ')}</p>
      </article>
    </div>
  )
}

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
function Die({ v }: { v: number }) {
  return <span className="mk-die">{Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[v].includes(i) ? 'on' : ''} />)}</span>
}

function RollScreen() {
  const dice = [4, 1, 6]
  const parts: [string, number][] = [['Ловкость', 5], ['Коллективизм · #община', 2], ['«Друг детства»', 1], ['раса в моде', 1], ['возраст: Юность', -1]]
  const total = dice.reduce((a, b) => a + b, 0) + parts.reduce((a, [, n]) => a + n, 0)
  return (
    <div className="mk-screen">
      <Clock />
      <div className="mk-under"><Dossier /></div>
      <div className="mk-roll">
        <p className="mk-roll-what">Ледоход · пройтись по льдинам</p>
        <h2>🎲 Ловкость, нужно 12</h2>
        <div className="mk-dice">{dice.map((d, i) => <Die key={i} v={d} />)}</div>
        <table className="mk-mods">
          <tbody>
            <tr><td>кубики 3D6</td><td>{dice.reduce((a, b) => a + b, 0)}</td></tr>
            {parts.map(([w, n]) => <tr key={w}><td>{w}</td><td className={n < 0 ? 'neg' : ''}>{signed(n)}</td></tr>)}
            <tr className="sum"><td>итог</td><td>{total}</td></tr>
          </tbody>
        </table>
        <span className="mk-stamp-ok big">Успех</span>
        <p className="mk-roll-out">+1 Ловкость</p>
        <button className="mk-main">Дальше</button>
      </div>
    </div>
  )
}

function Handover() {
  const next = OTHERS[0]
  return (
    <div className="mk-screen mk-dark">
      <Clock />
      <div className="mk-cover">
        <span className="mk-cover-form">Бюро переписи · форма Ж-1</span>
        <h1>Личное дело</h1>
        <p className="mk-cover-no">№ {next.no}</p>
        <p className="mk-call">«{next.call}»</p>
        <span className="mk-grif">Для служебного пользования</span>
        <p className="mk-cover-pass">Передайте телефон инспектору № {next.no}</p>
        <button className="mk-main">Я — № {next.no}: открыть дело</button>
      </div>
      <h3 className="mk-others-h">Лицевые стороны</h3>
      <div className="mk-others">
        {[{ no: ME.no, call: ME.call, race: ME.race, cls: ME.cls, country: ME.country, phys: 2, psy: 0, vozm: -2, happy: 4, ai: false }, ...OTHERS.slice(1)].map((o) => (
          <div key={o.no} className="mk-face">
            <img src={art(`races/${o.race}.webp`)} alt={o.race} />
            <div>
              <b>№ {o.no}</b>{o.ai && <span className="mk-ai">ИИ</span>}
              <small>«{o.call}»</small>
              <small>{o.cls} · {o.country}</small>
              <small className="mk-face-nums">физ. {signed(o.phys)} · псих. {signed(o.psy)} · возм. {signed(o.vozm)} · счастье {o.happy}</small>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
