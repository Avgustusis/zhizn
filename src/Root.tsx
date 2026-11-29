import { lazy, Suspense, useState } from 'react'
import App from './App.tsx'

/** Пробная партия грузится только когда её открыли: просмотрщику колод движок не нужен. */
const Trial = lazy(() => import('./ui/Trial.tsx'))
/** Макет этапа 5а — тоже по требованию. */
const Mockup = lazy(() => import('./ui/mock/Mockup.tsx'))

type Tab = 'колоды' | 'партия' | 'макет'

/** Вкладки сайта: колоды в цифровом формате, пробная партия на ядре движка, макет интерфейса (этап 5а). */
export default function Root() {
  const [tab, setTab] = useState<Tab>(() => (location.hash === '#play' ? 'партия' : location.hash === '#mock' ? 'макет' : 'колоды'))
  const go = (t: Tab) => { setTab(t); history.replaceState(null, '', t === 'партия' ? '#play' : t === 'макет' ? '#mock' : location.pathname) }
  return (
    <>
      <nav className="tabs">
        <button className={tab === 'колоды' ? 'on' : ''} onClick={() => go('колоды')}>Колоды</button>
        <button className={tab === 'партия' ? 'on' : ''} onClick={() => go('партия')}>Пробная партия</button>
        <button className={tab === 'макет' ? 'on' : ''} onClick={() => go('макет')}>Макет</button>
      </nav>
      {tab === 'колоды' ? <App /> : tab === 'макет' ? <Suspense fallback={<p className="empty">Загрузка…</p>}><Mockup /></Suspense> : <main><Suspense fallback={<p className="empty">Загрузка…</p>}><Trial /></Suspense></main>}
    </>
  )
}
