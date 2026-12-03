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
/** Портреты рас — коды из лорбука (R01–R07, Письмо 2). */
const RACE: Record<string, string> = { 'Лирены': 'R01', 'Тальвы': 'R02', 'Сэйны': 'R03', 'Ванэи': 'R04', 'Кессы': 'R05', 'Ориды': 'R06', 'Аэлы': 'R07' }
const portrait = (race: string) => art(`races/${RACE[race]}.webp`)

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
  { no: '541203', call: 'Хранитель Пыльного Архива', race: 'Лирены', cls: 'Интеллигенция', country: 'Аурелион', phys: 1, psy: 3, vozm: 4, happy: 3, ai: '' },
  { no: '880417', call: 'Сторож Тихой Гавани', race: 'Сэйны', cls: 'Народ', country: 'Кхарадон', phys: -1, psy: 2, vozm: 0, happy: 5, ai: 'Савант' },
  { no: '316950', call: 'Курьер Срочной Телеграммы', race: 'Кессы', cls: 'Мафия', country: 'Горн', phys: 3, psy: -2, vozm: 6, happy: 2, ai: 'Ронин' },
]
const STATS: [string, number][] = [['Сила', 2], ['Вын.', 4], ['Ловк.', 5], ['Инт.', 2], ['Мудр.', 4], ['Хар.', 4], ['Смек.', 3], ['Крас.', 1]]
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

type Screen = 'стол' | 'карта' | 'бросок' | 'передача'
const SCREENS: { id: Screen; label: string; note: string[] }[] = [
  { id: 'стол', label: 'Стол', note: [
    'Сверху — мировые часы: год Счёта, круг, мировой ход, стабильность пяти стран их цветами (своя страна подчёркнута).',
    'Папка «Личное дело» (форма Ж-1) с вкладками: Дело, Журнал, Предметы, Смысл — вкладки нажимаются. Смысл видишь только ты, в любой момент своего хода.',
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
    'Другие кости игры — D10, D8, D4 (переключатель сверху): силуэт кости с числом, под ним строки таблицы, выпавшая выделена.',
    'Итог против сложности и штамп «УСПЕХ» или «ПРОВАЛ». Плоская анимация сначала, объёмные кости — потом.',
  ] },
  { id: 'передача', label: 'Передача хода', note: [
    'Между людьми дело закрыто: обложка папки с номером и грифом, «передайте телефон».',
    'Открывает только тот, чей ход; смысл жизни и обратная сторона дела другим не видны. Свой смысл игрок смотрит когда угодно — вкладка «Смысл 🔒» в своём деле.',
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
      <b>{label === 'Счастье' ? value : signed(value)}</b>
      <small>{label}</small>
    </div>
  )
}

type Tab = 'дело' | 'журнал' | 'предметы' | 'смысл'
const TABS: [Tab, string][] = [['дело', 'Дело'], ['журнал', 'Журнал'], ['предметы', 'Предметы'], ['смысл', 'Смысл 🔒']]
/** Смысл жизни — образец («Отшельник»): видит только сам игрок, в любой момент своего хода (Август, 29.11). */
const MEANING = { title: 'Отшельник', approve: 'Культура одобряет', conds: [
  { text: 'Возможности +2 и ниже', kind: 'Сост.', pts: 2, met: true }, { text: 'Не состоять в браке', kind: 'Сост.', pts: 2, met: true },
  { text: 'Мудрость 7+', kind: 'Сост.', pts: 2, met: false }, { text: 'Психическое здоровье +3', kind: 'Сост.', pts: 2, met: false },
  { text: 'Дожить до Старости', kind: 'Соб.', pts: 2, met: false },
] }

function Dossier({ start = 'дело' }: { start?: Tab }) {
  const [tab, setTab] = useState<Tab>(start)
  return (
    <section className="mk-folder">
      <div className="mk-tabs">{TABS.map(([id, label]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>)}</div>
      <div className="mk-sheet">
        <div className="mk-sheet-head">
          <span className="mk-form">Бюро переписи · форма Ж-1</span>
          <span className="mk-stamp-open">Дело<br />открыто</span>
        </div>
        <h1 className="mk-no">№ {ME.no}</h1>
        <p className="mk-call">«{ME.call}»</p>
        {tab === 'дело' && <Front />}
        {tab === 'журнал' && <Journal all />}
        {tab === 'предметы' && <Items />}
        {tab === 'смысл' && <Meaning />}
      </div>
    </section>
  )
}

function Front() {
  return (
    <>
      <div className="mk-id">
        <figure className="mk-photo"><img src={portrait(ME.race)} alt={ME.race} /><span className="mk-clip" /></figure>
        <dl>
          <dt>Раса</dt><dd>{ME.race}</dd>
          <dt>Культура</dt><dd>{ME.culture} <span className="mk-script" title="место под кусочек письма культуры">письмо</span></dd>
          <dt>Страна</dt><dd>{ME.country} · <i>{ME.ideology}</i></dd>
          <dt>Класс</dt><dd>{ME.cls}</dd>
          <dt>Отрезок</dt><dd>{ME.seg}, клетка {ME.cell} из 30<span className="mk-progress"><i style={{ width: `${(ME.cell / 30) * 100}%` }} /></span></dd>
        </dl>
      </div>
      <div className="mk-dials">
        <Dial label="Физ." value={2} /><Dial label="Псих." value={0} /><Dial label="Возм." value={-2} min={-15} max={15} warn /><Dial label="Счастье" value={4} min={0} max={10} />
      </div>
      <div className="mk-stats">{STATS.map(([n, v]) => <span key={n}><small>{n}</small><b>{v}</b></span>)}</div>
      <div className="mk-marks">
        <span className="mk-status">Присяга</span>
        <span className="mk-stigma">Долг</span>
      </div>
      <Journal />
    </>
  )
}

const JOURNAL = [
  'Юность, клетка 15: «Ледоход» — прошёл по льдинам, +1 Ловкость.',
  'Юность, клетка 16: «Кружок» — шахматы, +1 Интеллект.',
  'Мировой ход 4: в Звёздном Пепле кризис подавлен.',
  'Юность, клетка 17: страна — «Закон о заповедниках».',
]
function Journal({ all }: { all?: boolean }) {
  return (
    <div className="mk-journal">
      <h3>Журнал жизни</h3>
      {(all ? JOURNAL : JOURNAL.slice(-3)).map((t, i) => <p key={i}>{t}</p>)}
      {all && <p className="mk-muted">Полный журнал — колонкой, как в Disco Elysium: события, броски, числа с объяснением.</p>}
    </div>
  )
}

/**
 * Предметы: код иллюстрации — порядковый номер предмета в своём виде (Z — знакомые, T — вещи, K — козыри каталога, C — связи,
 * S — статусы). Колода «Верхи» — без картинок (Август, 03.12): на экране это носители сведений — факс, запись звонка от руки,
 * расшифровка морзянки, шифр, визитка. Стигма — штамп по центру.
 */
type Doc = 'fax' | 'phone' | 'morse' | 'card'
const MY_ITEMS: { group: string; name: string; img?: string; doc?: Doc; lines?: string[]; stamp?: boolean }[] = [
  { group: 'Связи', name: 'Друг детства', img: 'links/C25' },
  { group: 'Знакомые', name: 'Сосед по лестнице', img: 'acquaintances/Z01' },
  { group: 'Статусы', name: 'Присяга', img: 'statuses/S03' },
  { group: 'Козыри', name: 'Семейные сбережения', img: 'trumps/K01' },
  { group: 'Верхи', name: 'Звонок наверх', doc: 'phone', lines: ['Звонить после 18:00', 'спросить В. Т. — «по нашему вопросу»', 'доб. 2-14'] },
  { group: 'Верхи', name: 'Офшор', doc: 'fax', lines: ['ФАКС · СЧ. 312 · 03:14', 'СЧЁТ ОТКРЫТ', 'ВЛАДЕЛЕЦ: ПРЕДЪЯВИТЕЛЬ', 'ПОДТВ. ■■■■'] },
  { group: 'Вещи', name: 'Радиоприёмник «Общая волна»', img: 'things/T01' },
  { group: 'Стигмы', name: 'Долг', stamp: true },
]
function Items() {
  return (
    <div className="mk-items">
      {MY_ITEMS.map((it) => (
        <div key={it.name} className="mk-item">
          <small>{it.group}</small>
          {it.img && <figure><img src={art(`${it.img}.webp`)} alt={it.name}/><figcaption>{it.name}</figcaption></figure>}
          {it.doc && <figure className={`mk-doc mk-doc-${it.doc}`}><div className="mk-doc-body">{it.lines!.map((l, i) => <p key={i}>{l}</p>)}</div><figcaption>{it.name}</figcaption></figure>}
          {it.stamp && <div className="mk-stigma-box"><span className="mk-stigma big">{it.name}</span></div>}
        </div>
      ))}
    </div>
  )
}

function Meaning() {
  const got = MEANING.conds.filter((c) => c.met).reduce((a, c) => a + c.pts, 0)
  return (
    <div className="mk-meaning">
      <p className="mk-secret">Видно<br />только тебе</p>
      <h2>{MEANING.title}</h2>
      <p className="mk-muted">{MEANING.approve} · счастье {got} из 10</p>
      <ul>{MEANING.conds.map((c) => <li key={c.text} className={c.met ? 'met' : ''}><span>{c.met ? '✓' : '·'}</span>{c.text}<small>{c.kind} · {c.pts}</small></li>)}</ul>
    </div>
  )
}

/** Радио «Общая волна»: сводка Диктора бубнит, музыка — по идеологии страны. */
function Radio() {
  return (
    <div className="mk-radio">
      <span className="mk-grille" />
      <div>
        <small>Общая волна · {ME.country} · {ME.ideology} · ♪ Марш</small>
        <div className="mk-ticker"><span>Бу-бу… Сводка Бюро переписи… стабильность Горна — семь… бу-бу-бу… в Звёздном Пепле неспокойно… бу… погода на леднике…</span></div>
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
        <div className="mk-art mk-art-photo"><span>Иллюстрация · чёрно-белое фото</span></div>
        <p className="mk-card-text">{card.text}</p>
        {ow.head && <p className="mk-card-rule">{glyphText(ow.head)}</p>}
        <div className="mk-options">
          {ow.words.map((w, i) => (
            <button key={i} className={'mk-option' + (picked === i ? ' picked' : '')} onClick={() => setPicked(i)}>
              <span className="mk-box">{picked === i ? '✕' : ''}</span>
              <span className="mk-option-text">{layoutSrc(glyphText(w!)).map((g) => [g.label, ...g.lines].filter(Boolean).join(' ')).join(' ')}</span>
              {i === 0 && <span className="mk-chance">🎲 Ловкость 12 · У тебя 5, поправки +3 · <b>Шанс 91%</b></span>}
              {picked === i && <span className="mk-stamp-ok">Принято</span>}
            </button>
          ))}
        </div>
        <p className="mk-tags">{card.tags.join(' ')}</p>
      </article>
    </div>
  )
}

/** D6 — квадрат с цифрой, в одной стилистике с D4, D8, D10 (Август, 03.12). */
function Die({ v }: { v: number }) {
  return (
    <svg className="mk-poly" viewBox="0 0 60 60">
      <rect x="6" y="6" width="48" height="48" rx="8" className="body" />
      <text x="30" y="37" textAnchor="middle">{v}</text>
    </svg>
  )
}

/** D4, D8, D10 — силуэты многогранников с числом (плоско, как на печатной кости). */
function Poly({ sides, v }: { sides: 4 | 8 | 10; v: number }) {
  const shape = sides === 4 ? '30,4 56,52 4,52' : sides === 8 ? '30,2 58,30 30,58 2,30' : '30,2 56,24 30,58 4,24'
  const facets = sides === 8 ? null : sides === 10 ? <path d="M4,24 L30,34 L56,24 M30,34 L30,58" /> : null
  return (
    <svg className="mk-poly" viewBox="0 0 60 60">
      <polygon points={shape} className="body" />
      <g className="facet">{facets}</g>
      <text x="30" y={sides === 4 ? 44 : sides === 10 ? 25 : 36} textAnchor="middle">{v}</text>
    </svg>
  )
}

type DieKind = '3D6' | 'D10' | 'D8' | 'D4'
const OTHER_ROLLS: Record<Exclude<DieKind, '3D6'>, { what: string; title: string; sides: 4 | 8 | 10; v: number; table: [string, string][]; out: string; ok: boolean }> = {
  D10: { what: 'Детство · «Сокращение»', title: 'Удар по семье: Финансы', sides: 10, v: 7, table: [['1–3', 'Финансы −2'], ['4–8', 'Финансы −1'], ['9–10', 'Выкрутились']], out: 'Финансы семьи −1', ok: false },
  D8: { what: 'Мир · страна стала госсоциализмом', title: 'Олигарх: служба или Народ', sides: 8, v: 1, table: [['1', 'Полиция или Мафия на выбор'], ['2–8', 'Класс Народ']], out: 'Выбор: служить или уйти в тень', ok: true },
  D4: { what: 'Эмиграция во враждебную страну', title: 'Семья осталась дома', sides: 4, v: 4, table: [['1–3', 'Семья пропадает: за долгами пришли к ним'], ['4', 'Обошлось']], out: 'Семья цела', ok: true },
}

function RollScreen() {
  const [kind, setKind] = useState<DieKind>('3D6')
  const dice = [4, 1, 6]
  const parts: [string, number][] = [['Ловкость', 5], ['Коллективизм · #община', 2], ['«Друг детства»', 1], ['Раса в моде', 1], ['Возраст: Юность', -1]]
  const total = dice.reduce((a, b) => a + b, 0) + parts.reduce((a, [, n]) => a + n, 0)
  const other = kind === '3D6' ? undefined : OTHER_ROLLS[kind]
  return (
    <div className="mk-screen">
      <Clock />
      <div className="mk-under"><Dossier /></div>
      <div className="mk-roll">
        <div className="mk-kinds">{(['3D6', 'D10', 'D8', 'D4'] as DieKind[]).map((k) => <button key={k} className={k === kind ? 'on' : ''} onClick={() => setKind(k)}>{k}</button>)}</div>
        {!other ? (
          <>
            <p className="mk-roll-what">Ледоход · пройтись по льдинам</p>
            <h2>🎲 Ловкость, нужно 12</h2>
            <div className="mk-dice" key="d6">{dice.map((d, i) => <Die key={i} v={d} />)}</div>
            <table className="mk-mods">
              <tbody>
                <tr><td>Кубики 3D6</td><td>{dice.reduce((a, b) => a + b, 0)}</td></tr>
                {parts.map(([w, n]) => <tr key={w}><td>{w}</td><td className={n < 0 ? 'neg' : ''}>{signed(n)}</td></tr>)}
                <tr className="sum"><td>Итог</td><td>{total}</td></tr>
              </tbody>
            </table>
            <span className="mk-stamp-ok big">Успех</span>
            <p className="mk-roll-out">+1 Ловкость</p>
          </>
        ) : (
          <>
            <p className="mk-roll-what">{other.what}</p>
            <h2>{kind}: {other.title}</h2>
            <div className="mk-dice" key={kind}><Poly sides={other.sides} v={other.v} /></div>
            <table className="mk-mods">
              <tbody>{other.table.map(([r, t]) => <tr key={r} className={r.split('–').length === 2 ? (other.v >= +r.split('–')[0] && other.v <= +r.split('–')[1] ? 'hit' : '') : +r === other.v ? 'hit' : ''}><td>{t}</td><td>{r}</td></tr>)}</tbody>
            </table>
            <span className={'mk-stamp-ok big' + (other.ok ? '' : ' neutral')}>{other.v}</span>
            <p className="mk-roll-out">{other.out}</p>
          </>
        )}
        <button className="mk-main">Дальше</button>
      </div>
    </div>
  )
}

function Handover() {
  const next = OTHERS[0]
  return (
    <div className="mk-screen mk-dark" style={{ backgroundImage: `linear-gradient(rgba(23,22,27,.55), rgba(23,22,27,.92)), url(${art('lore/L01.webp')})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
      <Clock />
      <div className="mk-cover">
        <span className="mk-cover-form">Бюро переписи · форма Ж-1</span>
        <h1>Личное дело</h1>
        <p className="mk-cover-no">№ {next.no}</p>
        <p className="mk-call">«{next.call}»</p>
        <span className="mk-grif">Для служебного<br />пользования</span>
        <p className="mk-cover-pass">Передайте телефон инспектору № {next.no}</p>
        <button className="mk-main">«{next.call}»: открыть дело</button>
      </div>
      <h3 className="mk-others-h">Лицевые стороны</h3>
      <div className="mk-others">
        {[{ no: ME.no, call: ME.call, race: ME.race, cls: ME.cls, country: ME.country, phys: 2, psy: 0, vozm: -2, happy: 4, ai: '' }, ...OTHERS.slice(1)].map((o) => (
          <div key={o.no} className="mk-face">
            <img src={portrait(o.race)} alt={o.race} />
            <div>
              <span className="mk-face-top"><b>№ {o.no}</b>{o.ai && <><span className="mk-ai">ИИ</span><span className="mk-ai-kind">{o.ai}</span></>}</span>
              <small>«{o.call}»</small>
              <small>{o.cls} · {o.country}</small>
              <small className="mk-face-nums">Физ. {signed(o.phys)} · Псих. {signed(o.psy)} · Возм. {signed(o.vozm)} · Счастье {o.happy}</small>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
