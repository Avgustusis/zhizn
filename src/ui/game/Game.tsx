/**
 * Партия на телефоне (этап 5б): «стол Генерального инспектора», подключённый к движку.
 * Начало — бланк Бюро и заведение личного дела; дальше стол: мировые часы, личное дело, радио, кнопка хода; поверх — карта листом,
 * бросок с разбором, бланки вопросов, окна «что вышло». Места ИИ ходят сами; их карты — только в журнале.
 * Пробная партия (Trial.tsx) остаётся отладочным экраном.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import '@fontsource/pt-serif/400.css'
import '@fontsource/pt-serif/700.css'
import '@fontsource/pt-serif/400-italic.css'
import '@fontsource/pt-sans/400.css'
import '@fontsource/pt-sans/700.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/600.css'
import '../mock/mockup.css'
import './game.css'
import { CULTURE_AXES } from '../../data/schema.ts'
import { aiAnswer } from '../../engine/ai/index.ts'
import { Engine, modeName } from '../../engine/engine.ts'
import type { GameConfig, GameState, Request, SaveFile } from '../../engine/types.ts'
import { capital, glyphText } from '../text.ts'
import { askNow, closeAt, deckOfId, firstBeat, onTable, view, type Act, type CardEv } from './beats.ts'
import { cardById, content, yearOf } from './content.ts'
import { moveDieOf, totalRounds } from '../../engine/pace.ts'
import { Clock, Dossier, Metrika, MoveStrip } from './Desk.tsx'
import { Radio } from './Radio.tsx'
import { Handover } from './Handover.tsx'
import { WorldSummary } from './Epoch.tsx'
import { AskForm, CardSheet, DebugMenu, MovePanel, NoticeSlip, RollAsk, RollPanel, SoundBoard } from './Sheets.tsx'
import { MarketForm } from './City.tsx'
import { isMarket, isMeetPick } from './city.ts'
import { Setup, type SavedInfo } from './Setup.tsx'
import { FrontOrders, WarResult } from './Front.tsx'
import { isFrontOrder, TrayContext, trayOf } from './tray.ts'
import { sfxSetting } from './sfx.ts'
import { lampSetting, startIdle } from './idle.ts'
import { cardTrumps } from '../../engine/tricks.ts'

const KEY = 'zhizn.game.v1'

/**
 * Сохранение партии (Август, 06.12: «в игре нет сохранения, как в прототипе»). Пишется после каждого ответа и каждого
 * прочитанного листа: снимок движка с ответами (кости касанием — гранями), какие листы на столе уже прочитаны, и сводка
 * для папки «Незакрытое дело» на бланке начала.
 */
export interface Saved {
  save: SaveFile
  metrika: boolean
  /** Стол: до какого места журнала всё прочитано, заверенные броски, ответы на рынке (для окон «что вышло»). */
  seen?: number
  acks?: number[]
  acts?: Act[]
  /** Папка: когда сохранено, кто за столом, режим, круг, год Счёта. */
  at?: number
  info?: SavedInfo
}

function loadSaved(): Saved | null {
  try { const raw = localStorage.getItem(KEY); const x = raw ? (JSON.parse(raw) as Saved | null) : null; return x && x.save ? x : null } catch { return null }
}
function store(x: Saved | null): void {
  try { if (x) localStorage.setItem(KEY, JSON.stringify(x)); else localStorage.removeItem(KEY) } catch { /* место кончилось — играем без сохранения */ }
}
function infoOf(e: Engine, metrika: boolean): SavedInfo {
  const s = e.state
  const human = s.players.find((p) => !s.config.seats[p.seat]?.ai)
  return {
    names: s.config.seats.filter((x) => !x.ai).map((x) => x.name),
    mode: modeName(s.config),
    round: s.round + 1,
    rounds: totalRounds(content.tables, s.config),
    ...(human && metrika && s.phase !== 'подготовка' ? { year: yearOf(human) } : {}),
    ...(e.over ? { over: true } : {}),
  }
}

/** «Сказка»: что уже собрано в мире — под вопросом сборки. */
function Draft({ s }: { s: GameState }) {
  const d = s.world.draft
  if (!d?.length) return null
  const prof = Object.entries(s.world.cultures).map(([k, p]) => `${k}: ${CULTURE_AXES.flatMap(([a, b], i) => (p[i] ? [`${p[i] < 0 ? a : b}${Math.abs(p[i]) === 2 ? '!' : ''}`] : [])).join(', ') || 'ровная'}`)
  return (
    <div className="g-draft">
      <h3 className="g-items-h">Мир в сборке</h3>
      {d.map((c) => <p key={c.id}><b>{c.name}</b> — {glyphText(c.pos ?? '?')}{c.mainRaces.length ? `; расы: ${c.mainRaces.join(', ')}` : ''}{c.mainCultures.length ? `; культуры: ${c.mainCultures.join(', ')}` : ''}{c.ideology ? `; ${c.ideology}` : ''}</p>)}
      {prof.length > 0 && <p className="g-small">Культуры (! — сильно): {prof.join(' · ')}</p>}
    </div>
  )
}

/** «Быль»: вопрос при рождении (предназначение рода и т. п.) — с записью о рождении героя, чтобы было ясно, о ком речь. */
function Birth({ s, seat }: { s: GameState; seat: number }) {
  const line = [...s.log].reverse().find((ev): ev is Extract<GameState['log'][number], { t: 'текст' }> => ev.t === 'текст' && ev.p === seat && /семья —/.test(ev.text))
  if (!line) return null
  return <p className="g-draft">{capital(line.text)}</p>
}

export default function Game({ onExit }: { onExit?: () => void }) {
  // Движок меняется на месте, поэтому лежит в обёртке: новая обёртка — новый кадр.
  const [box, setBox] = useState<{ e: Engine | null }>({ e: null })
  const [saved, setSaved] = useState<Saved | null>(loadSaved)
  const [metrika, setMetrika] = useState(false)
  /** Сколько людей за столом уже приняли заведённое дело: каждый получает своё. */
  const [accepted, setAccepted] = useState(0)
  const [seen, setSeen] = useState(0)
  const [acks, setAcks] = useState<Set<number>>(() => new Set())
  const [acts, setActs] = useState<Act[]>([])
  const [menu, setMenu] = useState(false)
  /** Пульт «Прослушать звуки стола» (18.12). */
  const [board, setBoard] = useState(false)
  const [looking, setLooking] = useState(false)
  /** Чьё дело сейчас открыто (у кого телефон). Людей двое и больше — между ними дело закрыто обложкой (этап 7г). */
  const [openSeat, setOpenSeat] = useState<number | undefined>()
  const [error, setError] = useState('')
  const e = box.e
  // Простой: стол живёт сам, пока идёт партия (лампа, затяжка, глоток — idle.ts).
  const playing = !!e
  useEffect(() => (playing ? startIdle() : undefined), [playing])
  const sounds = useSyncExternalStore(sfxSetting.subscribe, sfxSetting.get, sfxSetting.get)
  const lamp = useSyncExternalStore(lampSetting.subscribe, lampSetting.get, lampSetting.get)

  /** Любое действие с движком: ошибка не роняет экран, а показывается вместе с зерном. */
  const act = (fn: (x: Engine | null) => Engine | null) => {
    let next = box.e
    try { setError(''); next = fn(box.e) } catch (err) { setError(err instanceof Error ? err.message : String(err)) }
    setBox({ e: next })
  }
  // Сохранение — после каждого ответа и каждого прочитанного листа (движок меняется на месте: box — новый кадр).
  useEffect(() => {
    const x = box.e
    if (!x) return
    try { store({ save: x.save(), metrika, seen, acks: [...acks], acts, at: Date.now(), info: infoOf(x, metrika) }) } catch { /* без сохранения — не беда */ }
  }, [box, metrika, seen, acks, acts])
  const human = (x: Engine, seat: number | undefined) => seat !== undefined && !x.state.config.seats[seat]?.ai
  /** «Ход за ИИ» у человека — ИИ «Нормально». */
  const aiId = (x: Engine) => aiAnswer(x.g, x.pending!, x.state.config.seats[x.pending!.player]?.ai ?? 'normal')
  /** Места ИИ ходят сами, пока вопрос не дойдёт до человека. */
  const autoAI = (x: Engine | null) => {
    if (!x) return x
    for (let i = 0; i < 20000 && x.pending && !human(x, x.pending.player); i++) x.answer(aiId(x))
    return x
  }
  const reset = () => { setSeen(0); setAcks(new Set()); setActs([]); setAccepted(0); setOpenSeat(undefined) }
  // Кости касанием (Август, 06.12): человек бросает ход и проверки сам.
  const start = (config: GameConfig) => {
    reset(); setMetrika(false)
    act(() => {
      const x = autoAI(new Engine(content, { ...config, tapDice: true }))
      if (x && config.scenario === 'война') {
        // Режим «Фронт»: первый ход героя (вход в отрезок и смысл, клетка с картой, рынок) играется сам и лежит в журнале;
        // игрок начинает с повестки (Август, 08.12). Ход — только кубиком: никаких отъездов до войны.
        for (let i = 0; i < 5000 && x.pending && !(x.pending.type === 'фронт' && /^Повестка/.test(x.pending.text)); i++) x.answer(x.pending.type === 'ход' ? 'бросок' : aiId(x))
        const n = x.state.log.length
        queueMicrotask(() => { setMetrika(true); setSeen(n) })
      }
      return x
    })
  }
  /** Продолжить дело: движок по ответам, стол — как был (что прочитано, что заверено). */
  const resume = () => {
    if (!saved) return
    act(() => {
      let y: Engine
      try { y = Engine.load(content, saved.save) } catch {
        // Игра обновилась, и ответы старой партии больше не сходятся с правилами: такое дело не открыть.
        throw new Error('это дело начато в прежней версии игры и не открывается — начни новое (папку можно убрать)')
      }
      reset()
      const n = y.state.log.length
      setSeen(Math.min(saved.seen ?? n, n))
      setAcks(new Set(saved.acks ?? []))
      setActs(saved.acts ?? [])
      setMetrika(saved.metrika)
      return autoAI(y)
    })
  }
  const discard = () => { store(null); setSaved(null); setError('') }
  const answer = (id: string) => act((x) => {
    const r = x?.pending
    if (x && r && r.type === 'действие' && human(x, r.player) && id !== 'конец') {
      const mark: Act = { at: x.state.log.length, label: capital(glyphText(r.options.find((o) => o.id === id)?.label ?? id)), p: r.player, id }
      queueMicrotask(() => setActs((a) => [...a.slice(-30), mark]))
    }
    x?.answer(id)
    return autoAI(x)
  })
  const skipTurn = () => act((x) => {
    if (!x?.pending) return x
    x.answer(aiId(x))
    for (let i = 0; i < 500 && x.pending && x.pending.type !== 'ход'; i++) x.answer(aiId(x))
    const n = x.state.log.length
    queueMicrotask(() => setSeen(n))
    return x
  })
  const skipAll = () => act((x) => {
    for (let i = 0; x && i < 100000 && x.pending; i++) x.answer(aiId(x))
    const n = x?.state.log.length ?? 0
    queueMicrotask(() => setSeen(n))
    return x
  })
  const undo = () => act((x) => {
    if (!x) return x
    const save = x.save()
    if (!save.answers.length) return x
    const y = Engine.load(content, { ...save, answers: save.answers.slice(0, -1) })
    queueMicrotask(() => { setSeen((v) => Math.min(v, y.state.log.length)); setAcks(new Set()) })
    return y
  })
  const quit = () => { store(null); setSaved(null); setError(''); setMetrika(false); setLooking(false); reset(); setBox({ e: null }) }

  // Заверенный бросок не отменить: иначе «Отменить ответ» превращается в переброс.
  const lastIsRoll = (x: Engine | null) => { try { return !!x && /^\d+(,\d+)*$/.test(x.save().answers.at(-1) ?? '') } catch { return false } }
  const menuItems = (req: Request | null): [string, () => void, boolean?][] => [
    ['Ход за ИИ', skipTurn, !req], ['До конца за ИИ', skipAll, !req], ['Отменить ответ', undo, !req || lastIsRoll(e)], ['Новая партия', quit],
    // Звуки стола и лампа (Август, 17.12): звуки и так молчат, пока играет радио или пластинка.
    [sounds ? 'Звуки стола: выключить' : 'Звуки стола: включить', () => sfxSetting.set(!sounds)],
    [lamp ? 'Мигание лампы: выключить' : 'Мигание лампы: включить', () => lampSetting.set(!lamp)],
    ['Прослушать звуки стола', () => setBoard(true)],
    ...(onExit ? [['Выйти к колодам', onExit] as [string, () => void]] : []),
  ]

  if (!e) {
    return <div className="g-root"><div className="g-screen"><Setup onStart={start} onResume={resume} onDiscard={discard} saved={saved?.info ? { ...saved.info, at: saved.at } : saved ? { names: [], mode: '', round: 0, rounds: 0 } : undefined} />{error && <p className="g-error">Ошибка движка: {error}</p>}</div></div>
  }

  const s = e.state
  const req = e.pending
  // Подготовка: «Сказка» собирает мир и героев — бланк вопроса во весь экран со сводкой мира.
  const multi = s.players.filter((p) => human(e, p.seat)).length > 1
  /** Обложка дела того, кому передают телефон. */
  const cover = (seat: number, what?: string) => (
    <div className="g-root"><div className="g-screen g-dark">
      {/* Тот же прокручиваемый слой, что у обложки хода: обложка с лицевыми сторонами длиннее экрана. */}
      <div className="g-cover-layer">
        {s.phase !== 'подготовка' && <Clock s={s} />}
        <Handover s={s} seat={seat} name={s.players[seat]?.name ?? s.config.seats[seat]?.name ?? ''} {...(what ? { what } : {})} onOpen={() => setOpenSeat(seat)} />
      </div>
      <button className="g-menu-btn" onClick={() => setMenu(true)} aria-label="меню">☰</button>
      {menu && <DebugMenu s={s} onClose={() => setMenu(false)} items={menuItems(e.pending)} />}
      {board && <SoundBoard onClose={() => setBoard(false)} />}
    </div></div>
  )
  if (s.phase === 'подготовка' && req) {
    if (multi && human(e, req.player) && req.player !== openSeat) return cover(req.player, 'сборка героя')
    return (
      <div className="g-root"><div className="g-screen g-dark">
        <AskForm s={s} req={req} onAnswer={answer}><Draft s={s} /><Birth s={s} seat={req.player} /></AskForm>
        <button className="g-menu-btn" onClick={() => setMenu(true)} aria-label="меню">☰</button>
        {menu && <DebugMenu s={s} onClose={() => setMenu(false)} items={menuItems(req)} />}
          {board && <SoundBoard onClose={() => setBoard(false)} />}
        {error && <p className="g-error">Ошибка движка: {error} (зерно {s.config.seed})</p>}
      </div></div>
    )
  }
  const humans = s.players.filter((p) => human(e, p.seat))
  const reqPlayer = req && human(e, req.player) ? s.players[req.player] : undefined
  const v = view({ log: s.log, seen, human: (seat) => human(e, seat), acks, acts, items: content.items, ...(req?.type === 'бросок' ? { waiting: req.player } : {}) })
  // Пока на столе лист игрока — его дело, а не того, кого движок уже спрашивает дальше.
  const table = onTable(v)
  // Кому сейчас нужен телефон: чей лист на столе или кого спрашивает движок. Пока ходят ИИ, открытым остаётся дело того,
  // у кого телефон.
  const need = (table !== undefined && human(e, table) ? s.players[table] : undefined) ?? reqPlayer
  // Телефон нужен другому человеку — обложка его дела слоем поверх стола; под ней остаётся дело того, у кого телефон,
  // а радио внизу не гаснет и не перенастраивается (Август, 14.12: «радио похерилось»).
  const covering = multi && need && need.seat !== openSeat && !e.over && metrika ? need.seat : undefined
  const holder = covering !== undefined && openSeat !== undefined ? s.players[openSeat] : undefined
  const me = holder ?? need ?? (openSeat !== undefined ? s.players[openSeat] : undefined) ?? (human(e, s.current) ? s.players[s.current] : undefined) ?? humans[0] ?? s.players[0]
  if (!metrika && humans.length) {
    const firstTurn = s.log.findIndex((ev) => ev.t === 'ход')
    const who = humans[Math.min(accepted, humans.length - 1)]
    if (multi && who.seat !== openSeat) return cover(who.seat, 'заведение дела')
    const accept = () => {
      if (accepted + 1 < humans.length) { setAccepted(accepted + 1); return }
      setMetrika(true); setSeen(firstTurn < 0 ? s.log.length : firstTurn)
    }
    return <div className="g-root"><div className="g-screen g-dark"><Metrika key={who.seat} e={e} p={who} onAccept={accept} /></div></div>
  }
  // Дела приняты — дальше между людьми дело закрыто, пока телефон не у того, чей ход.

  // Вопрос с меткой карты, которой нет в колодах (выбор внутри действия рынка — «Семья», «Путешествие»; свойство предмета), — бланком.
  const mode = askNow(v, req, (id) => !!cardById(id))
  const ack = (i: number) => setAcks((a) => new Set(a).add(i))
  // Порядок на столе: бросок хода (кость крутится до печати) → окно или карта → бросок проверки поверх них;
  // бросок, случившийся раньше карты или окна, идёт первым и один.
  const first = firstBeat(v)
  const moveFirst = first === 'move'
  const showNotice = first === 'notice'
  const showCard = first === 'card'
  const own = !!me && human(e, me.seat)
  // Вопрос по общей карте («Мир», «Смута»), которую вытянул не этот игрок: лист этой карты, хотя в журнале её нет у него.
  const pendingCard = mode === 'card' && req?.card && !v.card ? cardById(req.card) : undefined
  // Козыри к карте человека: до броска — к проверке, после — смягчить потерю (Август, 08.12).
  const trumpsFor = (c: { ev: CardEv }) => { const card = human(e, c.ev.p) ? cardById(c.ev.id) : undefined; return card ? cardTrumps(e.g, s.players[c.ev.p], card) : undefined }
  const cardView = showCard && v.card ? v.card : pendingCard && req?.card
    ? { at: s.log.length, end: s.log.length, ev: { t: 'карта', p: req.player, id: req.card, title: pendingCard.title, deck: deckOfId(req.card) } as CardEv }
    : undefined
  return (
    <div className={'g-root' + (covering !== undefined ? ' g-covering' : '')}>
      <div className="g-screen">
        <div className="mk-screen">
          <Clock s={s} mine={me?.country} year={me ? yearOf(me) : undefined} />
          {me && <Dossier key={me.seat} e={e} p={me} own={own} />}
          <footer className="mk-bottom">
            {me && !moveFirst && <MoveStrip s={s} p={me} />}
            {me && <Radio s={s} p={me} humans={humans.length} />}
            <div className="mk-actions">
              {mode === 'bar' && req ? (
                <>
                  <button className="mk-main" onClick={() => answer(req.options.find((o) => o.id === 'бросок' && !o.off)?.id ?? req.options.find((o) => !o.off)!.id)}>🎲 {req.options.some((o) => o.id === 'бросок') ? `Бросить D${moveDieOf(content.tables, e.state.config)} — ход` : capital(glyphText(req.options.find((o) => !o.off)!.label))}</button>
                  {req.options.filter((o) => o.id !== 'бросок' && (!o.off || o.id === 'эмиграция' || o.id === 'тихий дом')).map((o) => o.off
                    // Уехать не на что: кнопки нет, вместо неё плашка (Август, 06.12; название рабочее).
                    ? <p key={o.id} className="g-alt-off" role="note"><b>Не позволено состоянием</b><small>{capital(o.off)}</small></p>
                    : <button key={o.id} className="g-alt" title={o.note} onClick={() => answer(o.id)}>{capital(glyphText(o.label))}</button>)}
                </>
              ) : (
                <span className="g-wait">{e.over ? 'Партия окончена' : req ? 'Сначала дочитай лист на столе' : 'Ходят другие инспекторы…'}</span>
              )}
              <button onClick={() => setMenu(true)} aria-label="меню">☰</button>
            </div>
          </footer>
          {/* Пока кости не брошены, лист под полем броска не уходит в архив: «что вышло» ещё впереди. */}
          {showNotice && v.notice && <NoticeSlip key={v.notice.kind + v.notice.at} s={s} notice={v.notice} onClose={() => setSeen(closeAt(s.log, v.notice!.at, v.notice!.end, (seat) => human(e, seat)))} hideFrom={mode === 'roll' ? s.log.length : v.roll && v.roll.at < v.notice.end ? v.roll.at : undefined} />}
          {cardView && <CardSheet key={cardView.ev.id + cardView.at} s={s} card={cardView} req={mode === 'card' ? req : null} onAnswer={answer} onClose={() => setSeen(closeAt(s.log, cardView.at, cardView.end, (seat) => human(e, seat)))} hideFrom={mode === 'roll' ? s.log.length : v.roll && v.roll.at > cardView.at && v.roll.at < cardView.end ? v.roll.at : undefined} trumps={trumpsFor(cardView)} />}
          {/* На фронте кости лежат в портсигаре, банке или тарелке из гильзы, лист броска — полевой планшет (tray.ts). */}
          <TrayContext.Provider value={trayOf(s, me)}>
            {moveFirst && v.move && <MovePanel key={v.move.at} ev={v.move.ev} cell={v.move.cell} onNext={() => ack(v.move!.at)} />}
            {v.roll && !moveFirst && <RollPanel key={v.roll.at} ev={v.roll.ev} onNext={() => ack(v.roll!.at)} />}
            {mode === 'roll' && req && <RollAsk key={req.n} req={req} onAnswer={answer} />}
          </TrayContext.Provider>
          {mode === 'form' && req && (isMarket(req) || isMeetPick(req) ? <MarketForm s={s} g={e.g} req={req} onAnswer={answer} /> : isFrontOrder(req) ? <FrontOrders s={s} req={req} onAnswer={answer} /> : <AskForm s={s} req={req} onAnswer={answer} />)}
          {e.over && !looking && !v.card && !v.notice && !v.roll && !v.move && (s.config.scenario === 'война' ? <WarResult s={s} onNew={quit} onLook={() => setLooking(true)} /> : <WorldSummary s={s} onNew={quit} onLook={() => setLooking(true)} />)}
          {covering !== undefined && (
            <div className="g-cover-layer">
              <Clock s={s} />
              <Handover s={s} seat={covering} name={s.players[covering]?.name ?? ''} what="ход" onOpen={() => setOpenSeat(covering)} />
            </div>
          )}
          {menu && <DebugMenu s={s} onClose={() => setMenu(false)} items={menuItems(req)} />}
          {board && <SoundBoard onClose={() => setBoard(false)} />}
          {error && <p className="g-error">Ошибка движка: {error} (зерно {s.config.seed})</p>}
        </div>
      </div>
    </div>
  )
}
