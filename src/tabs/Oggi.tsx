import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Checklist, LOW_ENERGY, moveOfDay, useDay, type Go } from '../common'
import { fromPage, useCurio } from '../lib/curio'
import { eventsOn, fmtTime, useCalendar } from '../lib/calendar'
import { db, useCol } from '../lib/db'
import { nextItem } from '../lib/stats'
import type { Day, Energy } from '../lib/types'
import { daysTo, today } from '../lib/util'
import { useTimer } from '../timer'

export default function Oggi({ go }: { go: Go }) {
  const { start } = useTimer()
  const [day, saveDay] = useDay()
  const courses = useCol('courses')
  const items = useCol('items')
  const proofs = useCol('proofs').sort((a, b) => b.t - a.t)
  const days = useCol('days')
  const [nowStep, setNowStep] = useState('')
  const curio = useCurio()
  const todayEv = eventsOn(useCalendar()?.events, today())

  // Ultimo primo passo scritto per oggi o prima
  const lastStep = useLiveQuery(async () => {
    const ds = (await db.records.where('col').equals('days').toArray())
      .map((r) => r.data as Day).filter((d) => d.firstStep && d.id <= today()).sort((a, b) => b.id.localeCompare(a.id))
    return ds[0]
  }, [])

  const h = new Date().getHours()
  const hello = h < 12 ? 'Buongiorno.' : h < 18 ? 'Buon pomeriggio.' : 'Buonasera.'
  const n = nextItem(courses, items)

  const exams = courses.flatMap((c) => c.exams.map((e) => ({ n: `${c.name} · ${e.kind}`, d: daysTo(e.date)! })))
    .filter((r) => r.d >= 0).sort((a, b) => a.d - b.d)

  // Segnale di sovraccarico: ultimi 3 check-in tutti "scarica"
  const lastChecks = days.filter((d) => d.energy && d.id <= today()).sort((a, b) => b.id.localeCompare(a.id)).slice(0, 3)
  const overload = lastChecks.length === 3 && lastChecks.every((d) => d.energy === 'scarica')

  const setEnergy = (e: Energy) => saveDay({ energy: e })

  return (
    <section>
      <h2>{hello}</h2>
      <p className="mut" style={{ margin: '6px 0 0' }}>{new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}. Prima di aprire i social, una cosa sola.</p>

      {!day.energy ? (
        <div className="card">
          <h3>Come stai oggi?</h3>
          <div className="seg">
            {(['carica', 'normale', 'scarica'] as Energy[]).map((e) => <button key={e} className="opt" onClick={() => setEnergy(e)}>{e[0].toUpperCase() + e.slice(1)}</button>)}
          </div>
        </div>
      ) : day.energy === 'scarica' ? (
        <div className="card">
          <h3>Giornata leggera</h3>
          <p style={{ margin: '6px 0 0' }}>Oggi basta il primo passo e un round da 25. Se non va, una cosa dal menu a bassa energia: <b>conta come giornata valida</b>.</p>
          <div className="row"><button className="btn ghost" onClick={() => start({ mins: LOW_ENERGY[0][1], label: LOW_ENERGY[0][0] })}>{LOW_ENERGY[0][0]}</button></div>
          <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => saveDay({ energy: undefined })}>Cambia risposta</button>
        </div>
      ) : day.energy === 'carica' ? (
        <p className="msg">Giornata carica: buona per l'argomento più tosto. Il riposo resta dov'è.</p>
      ) : null}

      {overload && (
        <div className="card">
          <h3>Ultimamente sei scarica</h3>
          <p style={{ margin: '6px 0 0' }}>Tre giorni di fila. È un segnale, non una colpa: alleggeriamo. Proteggi sport e sera libera, e tieni solo un blocco al giorno finché non torni normale.</p>
        </div>
      )}

      <div className="step">
        {lastStep?.firstStep ? (
          <>
            <div className="lab">{lastStep.id === today() ? 'Il primo passo di oggi' : 'Il tuo ultimo primo passo'}</div>
            <div className="txt">{lastStep.firstStep}</div>
            <button className="btn" onClick={() => start({ mins: 5, label: lastStep.firstStep })}>Inizio: solo 5 minuti</button>
          </>
        ) : (
          <>
            <div className="lab">Nessun primo passo per oggi</div>
            <div className="txt">Qual è la cosa più piccola che puoi fare adesso?</div>
            <input type="text" value={nowStep} onChange={(e) => setNowStep(e.target.value)} aria-label="Primo passo" placeholder="es. aprire il PDF della lezione 7" />
            <button className="btn" onClick={() => { const v = nowStep.trim(); if (v) saveDay({ firstStep: v }); start({ mins: 5, label: v || 'primo passo' }) }}>Inizio: solo 5 minuti</button>
          </>
        )}
      </div>

      {todayEv.length > 0 && (
        <div className="card">
          <h3>Oggi in calendario</h3>
          <ul className="log">
            {todayEv.map((e, i) => {
              const past = !e.allDay && e.end < Date.now()
              return <li key={i} className={past ? 'mut' : ''}><span><b>{e.allDay ? 'tutto il giorno' : `${fmtTime(e.start)}–${fmtTime(e.end)}`}</b> · {e.title}{e.where ? <small>{e.where}</small> : null}</span></li>
            })}
          </ul>
        </div>
      )}

      {n && (
        <div className="card">
          <h3>Prossimo in lista</h3>
          <p style={{ margin: '6px 0 0', overflowWrap: 'anywhere' }}>{n.course.short} · {n.item.title}</p>
          <div className="row">
            <button className="btn ghost" onClick={() => start({ mins: n.item.estMin <= 45 ? n.item.estMin : 25, label: n.item.title, itemId: n.item.id, courseId: n.course.id })}>Fai un round</button>
          </div>
        </div>
      )}

      {h >= 12 && curio.next && (
        <div className="card">
          <h3>Al posto dello scroll</h3>
          <p style={{ margin: '6px 0 0', overflowWrap: 'anywhere' }}>10 minuti di «{curio.next.title}»{fromPage(curio.next)}. Questa settimana: {curio.week(curio.next.id).length} di {curio.next.perWeek}.</p>
          <div className="row">
            <button className="btn ghost" onClick={() => start({ mins: 10, label: curio.next!.title, interestId: curio.next!.id })}>Leggo 10 minuti</button>
            <button className="btn ghost" onClick={() => go('curiosita')}>Curiosità</button>
          </div>
        </div>
      )}

      <div className="card">
        <h3>Prima del telefono</h3>
        <Checklist k="morning" items={[`Fuori dal letto e muoviti, prima del telefono: ${moveOfDay()}`, 'Acqua o caffè', 'Apri questa app, non i social', 'Fai il primo passo, anche solo 5 minuti']} />
      </div>

      <div className="card">
        <h3>Esami</h3>
        <div style={{ marginTop: 6 }}>
          {exams.length ? exams.map((r) => (
            <div className="cd" key={r.n}><span>{r.n}</span><b>{r.d === 0 ? 'oggi' : r.d === 1 ? 'domani' : `${r.d} giorni`}</b></div>
          )) : <p className="mut">Nessun esame in calendario. <button className="btn ghost sm" onClick={() => go('profilo')}>Aggiungi date</button></p>}
        </div>
      </div>

      {proofs[0] && (
        <div className="card"><h3>Ultima prova che ce la fai</h3><div className="proof">{proofs[0].text}</div></div>
      )}
    </section>
  )
}

