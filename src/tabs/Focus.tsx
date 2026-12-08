import { useEffect, useState } from 'react'
import { addProof, Checklist, type Go } from '../common'
import { patch, useRec } from '../lib/db'
import { useTimer } from '../timer'

/** Dopo un round su una curiosità: a che pagina sei arrivata? */
function PageAt({ id }: { id: string }) {
  const i = useRec('interests', id)
  const [p, setP] = useState('')
  const [ok, setOk] = useState(false)
  if (!i || i.kind !== 'libro') return null
  return (
    <div className="card">
      <h3>A che pagina sei arrivata?</h3>
      <div className="add" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
        <input type="number" inputMode="numeric" min={1} value={p} placeholder={i.page ? `eri a pagina ${i.page}` : 'pagina'} aria-label="Pagina" onChange={(e) => { setP(e.target.value); setOk(false) }} />
        <button className="btn" onClick={() => { if (+p > 0) { patch('interests', id, { page: +p }); setOk(true) } }}>Segna</button>
      </div>
      {ok && <div className="saved">Segnato. La prossima volta riparti da lì.</div>}
    </div>
  )
}

const PRE: [number, string][] = [[5, '5'], [25, '25'], [45, '45'], [0, 'Flusso']]
const C = 553

export default function Focus({ go }: { go: Go }) {
  const { t, now, start, stop, setMins, dismissBell } = useTimer()
  const [task, setTask] = useState(t.label)
  const [bd, setBd] = useState(false)
  const [how, setHow] = useState('')
  useEffect(() => { if (t.label) setTask(t.label) }, [t.label])

  let sec: number, frac: number
  if (t.running) {
    const left = (t.endAt - now) / 1000, tot = (t.endAt - t.startAt) / 1000
    sec = t.mins ? left : (now - t.startAt) / 1000
    frac = left / tot
  } else { sec = t.mins * 60; frac = 1 }
  const s = Math.max(0, Math.round(sec))
  const time = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  const what = t.isBreak ? 'pausa' : t.running ? (t.mins ? t.label : 'flusso · ' + t.label) : t.finished ? 'round finito' : 'pronta'

  const go_ = () => {
    const label = task.trim() || 'studio'
    const same = t.label === label
    start({ label, itemId: same ? t.itemId : undefined, courseId: same ? t.courseId : undefined, interestId: same ? t.interestId : undefined, bodyDouble: bd ? { intent: label } : undefined })
  }
  const finishLog = () => {
    const txt = t.bodyDouble ? `Round: ${t.bodyDouble.intent}${how.trim() ? ' — ' + how.trim() : ''}` : 'Round completato: ' + t.label
    addProof(txt); setHow(''); dismissBell(); go('sera')
  }

  return (
    <section>
      <h2>{t.isBreak ? 'Pausa' : 'Round di studio'}</h2>
      <p className="mut" style={{ margin: '6px 0 0' }}>{t.isBreak ? 'Alzati, guarda lontano, bevi. Il telefono resta giù.' : 'Alla campanella ti fermi un attimo e controlli se l\'iperfocus ti sta portando via.'}</p>
      <div className="ring">
        <svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88" fill="none" stroke="var(--line)" strokeWidth="12" /><circle cx="100" cy="100" r="88" fill="none" stroke="var(--fill)" strokeWidth="12" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0, Math.min(1, frac)))} /></svg>
        <div className="in"><div className="time">{time}</div><div className="what">{what}</div></div>
      </div>
      {!t.running && <>
        <div className="presets">
          {PRE.map(([m, l]) => <button key={m} className="opt" aria-pressed={t.mins === m} onClick={() => setMins(m)}>{l}</button>)}
        </div>
        <input type="text" value={task} onChange={(e) => setTask(e.target.value)} placeholder={bd ? 'Cosa fai in questo round? (una cosa sola)' : 'Su cosa? (es. esercizio 3, tema d\'esame giugno)'} style={{ marginTop: 12 }} aria-label="Su cosa lavori" />
        <label className="chk"><input type="checkbox" checked={bd} onChange={(e) => setBd(e.target.checked)} /><span>Con l'assistente (body doubling): ti chiedo cosa fai, alla fine com'è andata</span></label>
      </>}
      <div className="row">
        {!t.running ? <button className="btn" disabled={bd && !task.trim()} onClick={go_}>Inizia</button> : <button className="btn ghost" onClick={stop}>Ferma</button>}
      </div>
      {t.running && t.bodyDouble && <p className="proof">Stai facendo: {t.bodyDouble.intent}</p>}
      <p className="mut small">«Flusso» non si ferma: suona ogni 50 minuti per il controllo. Se blocchi lo schermo il tempo continua, ma il suono arriva solo quando riapri l'app.</p>

      {t.interestId && (t.finished || t.bell) && <PageAt id={t.interestId} />}
      {t.bell && !t.isBreak && (
        <div className="check">
          <h3>Campanella. Controllo veloce:</h3>
          <Checklist k={'check-' + t.startAt + '-' + Math.floor(t.endAt / 60000)} items={['Ho bevuto?', 'Ho mangiato? Mi serve il bagno?', 'Sto ancora facendo la cosa giusta, o mi sono persa in un dettaglio?', 'C\'è un impegno a breve (lezione, palestra, partenza)?']} />
          <p className="small" style={{ margin: '8px 0 0' }}>Sono le {new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}.</p>
          {t.bodyDouble && <label className="field"><span>Com'è andata con «{t.bodyDouble.intent}»?</span><textarea value={how} onChange={(e) => setHow(e.target.value)} /></label>}
          <div className="row">
            <button className="btn" onClick={() => { start({ mins: 5, label: 'pausa', isBreak: true }) }}>Pausa 5 min</button>
            {t.mins === 0 && t.running ? <button className="btn ghost" onClick={dismissBell}>Continuo</button>
              : <button className="btn ghost" onClick={() => start({ mins: t.interestId ? 10 : 25, label: t.label, itemId: t.itemId, courseId: t.courseId, interestId: t.interestId })}>{t.interestId ? 'Altri 10' : 'Altri 25'}</button>}
          </div>
          <div className="row" style={{ marginTop: 8 }}><button className="btn ghost" onClick={() => { if (t.running) stop(); finishLog() }}>Ho finito: mettilo nel registro</button></div>
        </div>
      )}
      {!t.bell && t.finished && !t.running && (
        <div className="row"><button className="btn ghost" onClick={finishLog}>Mettilo nel registro delle prove</button></div>
      )}
    </section>
  )
}
