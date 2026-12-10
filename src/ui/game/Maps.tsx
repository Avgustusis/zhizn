/**
 * Папка «Карты» в шкафу Бюро (Август, 10.12): «Обитаемые земли» (политико-экономическая), «Земля и люди»
 * (географо-антропологическая), «Рабочая карта № 7» (историко-военная). На политико-экономической касание места
 * открывает справку Бюро переписи — те же справки, что в карте для погружения (reference/lore/places_ru.json).
 */
import { useEffect, useState } from 'react'
import { MAPS, mapUrl, placesByCountry, type MapSheet, type Place, type Places } from './maps.ts'

let cache: Places | undefined
async function loadPlaces(): Promise<Places> {
  if (!cache) cache = (await import('../../../reference/lore/places_ru.json')).default as Places
  return cache
}

function Note({ p }: { p: Place }) {
  return (
    <div className="g-mp-note" style={{ borderColor: p.cc }}>
      <h4>{p.name}</h4>
      <p className="g-mp-kind">{p.kind}{p.country ? ` · ${p.country}` : ''}{p.cur ? ` · валюта: ${p.cur}` : ''}{p.culture ? ` · ${p.culture}` : ''}</p>
      <p>{p.note}</p>
      {p.facts.length > 0 && <dl>{p.facts.map((f) => <div key={f.k}><dt>{f.k}</dt><dd>{f.v}</dd></div>)}</dl>}
    </div>
  )
}

/** Поле карты: картинка с местами поверх; «крупнее» — карта шире экрана, её можно двигать пальцем. */
function Sheet({ map, places, sel, pick }: { map: MapSheet; places?: Places; sel?: string; pick?: (id: string) => void }) {
  const [big, setBig] = useState(false)
  const src = mapUrl(map.code)
  return (
    <>
      <div className="g-mp-tools">
        {places && <button onClick={() => setBig(!big)}>{big ? '− Вся карта' : '+ Крупнее'}</button>}
        <a href={src} target="_blank" rel="noopener">Открыть отдельно</a>
      </div>
      <div className={'g-mp-frame' + (big ? ' big' : '')}>
        <div className="g-mp-sheet" style={{ aspectRatio: `${map.width} / ${map.height}` }}>
          <img src={src} alt={map.title} loading="lazy" />
          {places && pick && Object.entries(places).map(([id, p]) => (
            <button key={id} className={'g-mp-pin' + (sel === id ? ' on' : '')} title={p.name} aria-label={p.name}
              style={{ left: `${(p.x / map.width) * 100}%`, top: `${(p.y / map.height) * 100}%` }} onClick={() => pick(id)} />
          ))}
        </div>
      </div>
    </>
  )
}

function PlaceMap({ map }: { map: MapSheet }) {
  const [places, setPlaces] = useState<Places | undefined>(cache)
  const [sel, setSel] = useState<string | undefined>()
  useEffect(() => { if (!places) void loadPlaces().then(setPlaces) }, [places])
  const pick = (id: string) => { setSel(id); requestAnimationFrame(() => document.querySelector('.g-mp-note')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })) }
  return (
    <>
      <Sheet map={map} places={places} sel={sel} pick={pick} />
      {places && (sel && places[sel] ? <Note p={places[sel]} /> : <p className="g-mp-hint">Коснись города, деревни или стойбища — появится справка Бюро переписи. Все места — списком ниже.</p>)}
      {map.legend && <img className="g-mp-legend" src={mapUrl(map.code, true)} alt="Обозначения" loading="lazy" />}
      {places && (
        <div className="g-mp-list">
          {placesByCountry(places).map(([country, list]) => (
            <section key={country}>
              <h5 style={{ borderColor: list[0][1].cc }}>{country}</h5>
              <p>{list.map(([id, p]) => <button key={id} className={sel === id ? 'on' : ''} onClick={() => pick(id)}>{p.name}<small>{p.kind.toLowerCase()}</small></button>)}</p>
            </section>
          ))}
        </div>
      )}
    </>
  )
}

export function Maps() {
  const [m, setM] = useState(0)
  const map = MAPS[m]
  return (
    <div className="g-mp">
      <div className="g-mp-tabs" role="tablist">
        {MAPS.map((x, i) => <button key={x.code} role="tab" aria-selected={i === m} className={i === m ? 'on' : ''} onClick={() => setM(i)}>{x.label}</button>)}
      </div>
      <h3 className="g-mp-title">{map.title}<small>{map.sub}</small></h3>
      {map.places ? <PlaceMap key={map.code} map={map} /> : (
        <>
          <Sheet key={map.code} map={map} />
          {map.legend && <img className="g-mp-legend" src={mapUrl(map.code, true)} alt="Обозначения" loading="lazy" />}
        </>
      )}
    </div>
  )
}
