import { lazy, Suspense, useState } from 'react'
import App from './App.tsx'

/** Пробная партия грузится только когда её открыли: просмотрщику колод движок не нужен. */
const Trial = lazy(() => import('./ui/Trial.tsx'))
/** Макет этапа 5а — тоже по требованию. */
const Mockup = lazy(() => import('./ui/mock/Mockup.tsx'))
/** Партия на телефоне (этап 5б) — во весь экран, со своим меню. */
const Game = lazy(() => import('./ui/game/Game.tsx'))

type Tab = 'колоды' | 'партия' | 'макет' | 'игра'

/** Вкладки сайта: колоды в цифровом формате, пробная партия на ядре движка, макет интерфейса (этап 5а). */
const HASH: Record<Tab, string> = { 'колоды': '', 'партия': '#play', 'макет': '#mock', 'игра': '#game' }

export default function Root() {
  const [tab, setTab] = useState<Tab>(() => (Object.entries(HASH).find(([, h]) => h && h === location.hash)?.[0] as Tab | undefined) ?? 'колоды')
  const go = (t: Tab) => { setTab(t); history.replaceState(null, '', HASH[t] || location.pathname) }
  return (
    <>
      {/* В игре своё меню («Выйти к колодам»): вкладки сайта не нужны и на узком телефоне шире экрана. */}
      {tab !== 'игра' && <nav className="tabs">
        <button className={tab === 'колоды' ? 'on' : ''} onClick={() => go('колоды')}>Колоды</button>
        <button className={tab === 'партия' ? 'on' : ''} onClick={() => go('партия')}>Пробная партия</button>
        <button className={tab === 'макет' ? 'on' : ''} onClick={() => go('макет')}>Макет</button>
        <button onClick={() => go('игра')}>Игра</button>
      </nav>}
      {tab === 'игра' ? <Suspense fallback={<p className="empty">Загрузка…</p>}><Game onExit={() => go('колоды')} /></Suspense> : tab === 'колоды' ? <App /> : tab === 'макет' ? <Suspense fallback={<p className="empty">Загрузка…</p>}><Mockup /></Suspense> : <main><Suspense fallback={<p className="empty">Загрузка…</p>}><Trial /></Suspense></main>}
    </>
  )
}
