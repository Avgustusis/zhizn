/**
 * Вкладка «Паспорт» (этап 5в-3): положение в стране, гражданство, культура и аккультурация, натурализация и легализация,
 * отметки о пересечении границы. Вид — паспортная книжка: страница данных, культура, гражданство, визы. На странице
 * культуры — гравюра её костюма из таблиц «Вестника Академии» (Август, 10.12; у олейцев две: озёрные и речные).
 */
import { CULTURE_AXES } from '../../data/schema.ts'
import type { Engine } from '../../engine/engine.ts'
import { emigrationSummary } from '../../engine/emigration.ts'
import type { Player } from '../../engine/types.ts'
import { artUrl, countryColor, portraitOf, stampLines } from './art.ts'
import { content, signed, splitName, yearOf } from './content.ts'
import { countryFull, scriptUrl } from './lore.ts'
import { Seal } from './Paper.tsx'
import { mrzLine, passportOf, type Passport as Data } from './world.ts'
import { ScriptMrz } from './Mrz.tsx'
import { passportCulture, VERTICAL } from './script.ts'
import { ENGRAVINGS } from './vestnik.ts'
import type { Culture } from '../../engine/types.ts'

const pct = (x: number) => `${Math.round(x * 100)}%`

/** Отметка в паспорте: синяя (законно) или красная (нет документов), в две строки. */
function Visa({ text, red, small }: { text: string; red?: boolean; small?: boolean }) {
  return <span className={'g-pp-stamp' + (red ? ' red' : '') + (small ? ' small' : '')}>{stampLines(text).map((l, i) => <span key={i}>{l}</span>)}</span>
}

/** Шкала оси культуры: своя (■) и страны (○) на пяти клетках −2…+2. */
function AxisRow({ axis, own, host }: { axis: readonly [string, string]; own: number; host: number }) {
  return (
    <div className="g-pp-axis">
      <small className={own < 0 ? 'on' : ''}>{axis[0]}</small>
      <span>{[-2, -1, 0, 1, 2].map((v) => <i key={v} className={(v === 0 ? 'zero' : '')}>{own === v && <b className="own" />}{host === v && <b className="host" />}</i>)}</span>
      <small className={own > 0 ? 'on' : ''}>{axis[1]}</small>
    </div>
  )
}

/** Квадратики прогресса: n из of. */
const Boxes = ({ n, of }: { n: number; of: number }) => <span className="g-pp-boxes">{Array.from({ length: of }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>
const Tick = ({ ok }: { ok: boolean }) => <b className={ok ? 'g-pp-ok' : 'g-pp-no'}>{ok ? '✓' : '·'}</b>

/** Костюм культуры — гравюры таблиц «Вестника» (полностью — на полке «Вестник» в Бюро). */
function Engravings({ cultures }: { cultures: Culture[] }) {
  const list = cultures.flatMap((c) => (ENGRAVINGS[c] ?? []).map((e) => ({ ...e, c })))
  if (!list.length) return null
  return (
    <div className="g-pp-engr">
      {list.map((e) => (
        <figure key={e.img}>
          <a href={artUrl(e.img)} target="_blank" rel="noopener"><img src={artUrl(e.img)} alt={`${e.c}: гравюра`} loading="lazy" /></a>
          <figcaption>{e.c} · {e.label}</figcaption>
        </figure>
      ))}
      <p>Гравюра из «Вестника Академии»: костюм культуры. Статья и семейный снимок — в Бюро, полка «Вестник».</p>
    </div>
  )
}

function CulturePage({ p, d, here }: { p: Player; d: Data; here: string }) {
  const c = d.culture
  return (
    <section className="g-pp-page">
      <h4 className="g-pp-h">Культура</h4>
      <div className="g-pp-cult">
        <figure><img src={scriptUrl(c.native)} alt={c.native} /><figcaption>{c.native}</figcaption></figure>
        <dl className="g-pp-dl">
          <dt>Родная</dt><dd>{c.native}</dd>
          {c.adopted && <><dt>Приёмная</dt><dd>{c.adopted} · бикультурность</dd></>}
          {p.ownProfile && <><dt>Личная</dt><dd>своя смесь двух культур</dd></>}
          <dt>Страна</dt><dd>{here}: {c.hostCulture}</dd>
          <dt>Дистанция</dt><dd>{c.distance}{d.home ? '' : c.penalty ? ` · штраф при въезде ${signed(c.penalty)} псих.` : ' · без штрафа'}</dd>
        </dl>
      </div>
      <Engravings cultures={[c.native, c.adopted].filter((x): x is Culture => !!x)} />
      <p className="g-pp-legend"><b className="own" /> {p.ownProfile ? 'личная культура' : c.native} <b className="host" /> {c.hostCulture}</p>
      <div className="g-pp-axes">{CULTURE_AXES.map((axis, i) => <AxisRow key={axis[0]} axis={axis} own={c.own[i] ?? 0} host={c.host[i] ?? 0} />)}</div>
      {d.acc ? (
        <div className="g-pp-box">
          <p><b>Аккультурация:</b> шаг <Boxes n={d.acc.step} of={d.acc.of} /> {d.acc.step} из {d.acc.of}</p>
          {d.acc.step < d.acc.of ? (
            <>
              <p>На входе в отрезок: 3d6{d.acc.mod ? ` ${signed(d.acc.mod)} (поправка Интеллекта)` : ''} против {d.acc.dc}{d.acc.adv ? ', с преимуществом до Зрелости' : ''} — шанс {pct(d.acc.chance)}.</p>
              <p>Провалы подряд: {d.acc.fails} из {d.acc.failsTo} — на {d.acc.failsTo}-м маргинализация, −1 псих.</p>
              <p className="g-muted">Шаг 3 — бикультурность; до Зрелости можно сменить культуру целиком.</p>
            </>
          ) : <p>Аккультурация пройдена.</p>}
          {d.acc.separated && <p>Держишься своих (сепарация): +1 в #община с диаспорой; на входе в отрезок можно передумать.</p>}
        </div>
      ) : (
        <p className="g-pp-box">{d.home ? `Страна рождения: аккультурация не нужна.${d.minority ? ' Твоя культура здесь — меньшинство.' : ''}` : 'Твоя культура здесь основная: аккультурация не нужна, её шаг для гражданства засчитан.'}</p>
      )}
    </section>
  )
}

function CitizenPage({ e, p, d }: { e: Engine; p: Player; d: Data }) {
  const s = e.state
  const here = s.world.countries[p.country]
  return (
    <section className="g-pp-page">
      <h4 className="g-pp-h">Гражданство и документы</h4>
      <p className="g-pp-status">
        {d.status === 'гражданин' ? <Visa text="Гражданство" /> : d.status === 'без документов' ? <Visa text="Без документов" red /> : <Visa text="Вид на жительство" />}
        <span>{here.name}{d.status === 'гражданин' ? '' : d.status === 'без документов' ? ': нелегально' : ': законно, без гражданства'}</span>
      </p>
      {d.natur && (
        <div className="g-pp-box">
          <p><b>Натурализация</b>{d.natur.ally ? ' — союз со страной рождения: без проверки' : ''}</p>
          <p><Tick ok={d.natur.step >= d.natur.needStep} /> {d.natur.own ? 'аккультурация не нужна: культура страны своя' : `шаг аккультурации ${d.natur.step} из ${d.natur.needStep}`}</p>
          <p><Tick ok={d.natur.stazh >= d.natur.needStazh} /> Стаж в стране {d.natur.stazh} из {d.natur.needStazh}</p>
          {!d.natur.ally && <p>Потом на входе в отрезок: 🎲 Смекалка {d.natur.dc}{d.natur.married ? ' (+2 в браке)' : ''} — шанс {pct(d.natur.chance)}.</p>}
        </div>
      )}
      {d.grewUp && (
        <div className="g-pp-box">
          <p><b>Приезд до Молодости:</b> на входе в Молодость — гражданство без Стажа и проверки.</p>
          {d.grewUp.ethno && <p>Сильный Этноцентризм страны: нужен шаг аккультурации 2+, союз со страной рождения или 🎲 Смекалка {d.grewUp.dc} (шанс {pct(d.grewUp.chance)}).</p>}
        </div>
      )}
      {d.legal && (
        <div className="g-pp-box red">
          <p><b>Легализация:</b> каждые {d.legal.every} хода Подработки — 🎲 Смекалка {d.legal.dc} (шанс {pct(d.legal.chance)}).</p>
          <p>До проверки: <Boxes n={d.legal.every - d.legal.left} of={d.legal.every} /> ещё {d.legal.left} Подработки.</p>
          <p>Депортация: на картах #закон d6 1–{d.legal.deportUpTo}{d.legal.hostile ? '; из враждебной страны — ещё и тюрьма' : ''}.</p>
        </div>
      )}
      {d.single.length > 0 && <p className="g-pp-note">Двойное гражданство запрещено: {d.single.join(', ')}.</p>}
      <p className="g-pp-note"><b>Выезд:</b> {emigrationSummary(e.g, p).replace(/\.?$/, '.')}</p>
    </section>
  )
}

/** Паспорт героя: сведения открытые, как и лицевая сторона дела, — виден всем за столом. */
export function Passport({ e, p }: { e: Engine; p: Player }) {
  const s = e.state
  const d = passportOf(e.g, p)
  const here = s.world.countries[p.country]
  const birth = s.world.countries[p.birthCountry]
  // Паспорт страны, где живёшь, если ты её гражданин; иначе — последнего полученного гражданства (Август, 06.12: с новым
  // гражданством — письмо новой страны).
  const issuerId = p.citizenship.includes(p.country) ? p.country : p.citizenship.at(-1)
  const issuer = issuerId !== undefined ? s.world.countries[issuerId] : undefined
  const name = splitName(p.name)
  const portrait = portraitOf(p)
  const mrz = mrzLine(issuer?.name ?? 'Бюро', name.call, name.no)
  // Машинная строка — письмом культуры страны (Август, 06.12); письмо сверху вниз — колонками справа.
  const own = [p.culture, p.culture2]
  const culture = passportCulture(issuer, own)
  const vertical = !!culture && VERTICAL.has(culture)
  return (
    <div className="g-pp" style={{ ['--pp' as string]: countryColor(issuer?.name ?? '') }}>
      <section className={'g-pp-page g-pp-data' + (vertical ? ' g-pp-vcode' : '')}>
        <header className="g-pp-head">
          {issuer ? <Seal name={issuer.name} size={44} /> : <span className="g-pp-bureau">Б</span>}
          <div>
            <p className="g-pp-kind">{issuer ? 'Паспорт' : 'Удостоверение лица без гражданства'}</p>
            <h3>{issuer ? countryFull(issuer.name) : 'Бюро переписи'}</h3>
          </div>
        </header>
        <div className="g-pp-id">
          <figure className="g-pp-photo">{portrait && <img src={artUrl(portrait)} alt={p.race} />}</figure>
          <dl className="g-pp-dl">
            <dt>Позывной</dt><dd>«{name.call}»</dd>
            {name.no && <><dt>Номер</dt><dd className="g-pp-mono">{name.no}</dd></>}
            <dt>Пол · раса</dt><dd>{p.sex === 'м' ? 'М' : 'Ж'} · {p.race}</dd>
            <dt>Родина</dt><dd>{birth?.name}, Сч. {content.tables.age.year}</dd>
            <dt>Гражданство</dt><dd>{p.citizenship.map((id) => s.world.countries[id]?.name).join(', ') || <span className="g-red">нет</span>}</dd>
            <dt>Проживание</dt><dd>{here?.name} · Сч. {yearOf(p)}</dd>
          </dl>
        </div>
        <ScriptMrz issuer={issuer} own={own} call={name.call} no={name.no} year={content.tables.age.year} fallback={mrz} />
      </section>
      <CitizenPage e={e} p={p} d={d} />
      <CulturePage p={p} d={d} here={here?.name ?? ''} />
      <section className="g-pp-page">
        <h4 className="g-pp-h">Отметки о пересечении границы</h4>
        {d.moves.length ? (
          <div className="g-pp-visas">
            {d.moves.map((m, i) => (
              <div key={i} className="g-pp-visa">
                {m.illegal ? <span className="g-pp-pencil">без отметки<br />{m.to}</span> : <Visa text={`Въезд ${m.to}`} small />}
                <small>{m.from} → {m.to}{m.year ? ` · Сч. ${m.year}` : ''}</small>
              </div>
            ))}
          </div>
        ) : <p className="g-muted">Граница не пересекалась.</p>}
      </section>
    </div>
  )
}
