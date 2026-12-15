/**
 * Передача хода между людьми за одним телефоном (этап 7г, 14.12; принято в макете 5а): между людьми дело закрыто —
 * обложка папки следующего инспектора с номером и грифом, «Передайте телефон», кнопка с его позывным. Ниже — лицевые
 * стороны всех за столом: портрет, номер, позывной, класс и страна, здоровье, Возможности и счастье. Смысл, рука и
 * журнал на лицевой стороне не видны: их видит только тот, кто открыл своё дело.
 */
import type { GameState, Player } from '../../engine/types.ts'
import { ARCHETYPES } from '../../engine/ai/persona.ts'
import { artUrl, portraitOf } from './art.ts'
import { signed, splitName } from './content.ts'
import { staffOf } from './staff.ts'

function Face({ s, p }: { s: GameState; p: Player }) {
  const { no, call } = splitName(p.name)
  const seat = s.config.seats[p.seat]
  const kind = seat?.ai ? ARCHETYPES.find((a) => a.id === seat.archetype)?.name ?? '' : ''
  const art = portraitOf(p)
  return (
    <div className={'mk-face' + (p.alive ? '' : ' g-face-dead')}>
      {art && <img src={artUrl(art)} alt={p.race} />}
      <div>
        <span className="mk-face-top"><b>{no ? `№ ${no}` : call}</b>{seat?.ai && <><span className="mk-ai">ИИ</span>{kind && <span className="mk-ai-kind">{kind}</span>}</>}</span>
        {no && <small>«{call}»</small>}
        <small>{p.cls} · {s.world.countries[p.country]?.name}{p.alive ? '' : ` · ${p.sex === 'ж' ? 'умерла' : 'умер'}: ${p.death?.cause}`}{p.finished ? ' · жизнь прожита' : ''}</small>
        <small className="mk-face-nums">Физ. {signed(p.phys)} · Псих. {signed(p.psy)} · Возм. {signed(p.vozm)} · Счастье {p.happiness}</small>
      </div>
    </div>
  )
}

/** Обложка дела того, кому передают телефон. what — зачем открывают: ход или заведение дела. */
export function Handover({ s, seat, name, what, onOpen }: { s: GameState; seat: number; name: string; what?: string; onOpen: () => void }) {
  const { no, call } = splitName(name)
  const staff = staffOf(s, seat)
  return (
    <div className="g-handover">
      <div className="mk-cover">
        <span className="mk-cover-form">Бюро переписи · форма Ж-1</span>
        <h1>Личное дело</h1>
        {no && <p className="mk-cover-no">№ {no}</p>}
        <p className="mk-call">«{call}»</p>
        <span className="mk-grif">Для служебного<br />пользования</span>
        {staff && <figure className="g-staff"><img src={artUrl(staff.img)} alt={staff.title} /><figcaption>{staff.title}</figcaption></figure>}
        <p className="mk-cover-pass">Передайте телефон {no ? `инспектору № ${no}` : `инспектору «${call}»`}{what ? ` — ${what}` : ''}</p>
        <button className="mk-main" onClick={onOpen}>«{call}»: открыть дело</button>
      </div>
      {s.phase !== 'подготовка' && (
        <>
          <h3 className="mk-others-h">Лицевые стороны</h3>
          <div className="mk-others">{s.players.map((x) => <Face key={x.seat} s={s} p={x} />)}</div>
        </>
      )}
    </div>
  )
}
