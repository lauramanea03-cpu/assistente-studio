import { useState } from 'react'
import { LOW_ENERGY, type Go } from '../common'
import { useCol, useRec } from '../lib/db'
import { microStep } from '../lib/claude'
import { copy, localMicroStep, microPrompt, openClaude } from '../lib/handoff'
import { pick } from '../lib/util'
import { useTimer } from '../timer'


export default function Sblocco({ go }: { go: Go }) {
  const { start } = useTimer()
  const [open, setOpen] = useState(0)
  const proofs = useCol('proofs')
  const items = useCol('items').filter((i) => !i.done).sort((a, b) => a.order - b.order)
  const courses = useCol('courses')
  const files = useCol('files')
  const apiMode = useRec('profile', 'me')?.claudeMode === 'api'
  const [need, setNeed] = useState('')
  const [pickId, setPickId] = useState('')
  const [ai, setAi] = useState('')
  const [loading, setLoading] = useState(false)
  const [randProof, setRand] = useState<(typeof proofs)[number] | null>(null)

  const toggle = (n: number) => { setOpen(open === n ? 0 : n); if (n === 1 && proofs.length) setRand(pick(proofs)) }
  const ask = async () => {
    const it = items.find((i) => i.id === pickId)
    const what = it ? it.title : need.trim()
    if (!what) { setAi('Scrivi anche solo due parole, o scegli dalla lista.'); return }
    const local = () => localMicroStep(need.trim(), it, it?.fileId ? files.find((f) => f.id === it.fileId) : undefined)
    if (!apiMode) { setAi(local()); return }
    setLoading(true); setAi('Ci penso…')
    try {
      const c = it && courses.find((x) => x.id === it.courseId)
      setAi(await microStep(what, c ? `corso ${c.name}, ${it!.kind}` : undefined))
    } catch { setAi(local()) } finally { setLoading(false) }
  }
  const chosen = items.find((i) => i.id === pickId)

  return (
    <section>
      <h2>Sono ferma</h2>
      <p className="mut" style={{ margin: '6px 0 0' }}>Quale blocco è? Ognuno ha una via d'uscita diversa.</p>

      <button className="blk" aria-expanded={open === 1} onClick={() => toggle(1)}><b>Ho paura che venga male</b><span className="mut small">paura di fare schifo, di non essere brava</span></button>
      {open === 1 && <div className="pane">
        <p>Oggi fai la <b>versione brutta, apposta</b>: l'esercizio più facile, anche sbagliato. Hai 10 minuti, non devi fare bene.</p>
        {randProof && <div className="proof">Dal tuo registro, {new Date(randProof.t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}: {randProof.text}</div>}
        <div className="row"><button className="btn" onClick={() => start({ mins: 10, label: 'versione brutta' })}>10 minuti brutti</button></div>
      </div>}

      <button className="blk" aria-expanded={open === 2} onClick={() => toggle(2)}><b>Non so da dove partire</b><span className="mut small">troppa roba, nessun inizio</span></button>
      {open === 2 && <div className="pane">
        {items.length > 0 && <label className="field"><span>Scegli dalla lista Studio…</span>
          <select value={pickId} onChange={(e) => setPickId(e.target.value)}>
            <option value="">—</option>
            {courses.map((c) => {
              const its = items.filter((i) => i.courseId === c.id)
              return its.length ? <optgroup key={c.id} label={c.short}>{its.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}</optgroup> : null
            })}
          </select></label>}
        {!pickId && <label className="field"><span>{items.length ? '…oppure scrivi cosa devi fare, anche detto male' : 'Cosa devi fare, anche detto male?'}</span>
          <input type="text" value={need} onChange={(e) => setNeed(e.target.value)} placeholder="es. ripassare la trasformata di Fourier 2D" /></label>}
        <div className="row"><button className="btn" disabled={loading} onClick={ask}>Dammi il primo passo</button></div>
        {ai && <p className="ai">{ai}</p>}
        {ai && !loading && <div className="row"><button className="btn ghost" onClick={() => start({ mins: 5, label: ai, itemId: chosen?.id, courseId: chosen?.courseId })}>Lo faccio: 5 minuti</button></div>}
        {ai && !loading && !apiMode && <div className="row">
          <button className="btn ghost sm" onClick={ask}>Un altro</button>
          <button className="btn ghost sm" onClick={async () => { const c = chosen && courses.find((x) => x.id === chosen.courseId); await copy(microPrompt(chosen?.title ?? need.trim(), c ? `corso ${c.name}` : undefined)); openClaude() }}>Chiedi a Claude (richiesta copiata)</button>
        </div>}
      </div>}

      <button className="blk" aria-expanded={open === 3} onClick={() => toggle(3)}><b>Sono bloccata del tutto</b><span className="mut small">niente energia, niente testa</span></button>
      {open === 3 && <div className="pane">
        <p>Lo studio principale oggi può aspettare. Scegline una: <b>conta come giornata valida</b>.</p>
        {LOW_ENERGY.map(([t, m]) => <button key={t} className="low" onClick={() => t.includes('registro') ? go('sera') : start({ mins: m, label: t })}><span>{t}</span><span>{m} min</span></button>)}
      </div>}
    </section>
  )
}
