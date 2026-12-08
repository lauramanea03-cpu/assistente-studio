import { useState } from 'react'
import { addProof, Checklist, useDay } from '../common'
import { remove, useCol } from '../lib/db'
import { fmtDate, tomorrow } from '../lib/util'

export default function Sera() {
  const [tmrDay, saveTmr] = useDay(tomorrow())
  const [stepEdit, setStep] = useState<string | null>(null)
  const step = stepEdit ?? tmrDay.firstStep ?? ''
  const [ok, setOk] = useState(false)
  const [proof, setProof] = useState('')
  const proofs = useCol('proofs').sort((a, b) => b.t - a.t)

  return (
    <section>
      <h2>Chiudi la giornata</h2>
      <p className="mut" style={{ margin: '6px 0 0' }}>Tre mosse, poi il telefono va lontano dal letto.</p>
      <div className="card">
        <h3>1 · Il primo passo di domani</h3>
        <p className="small mut" style={{ margin: '4px 0 8px' }}>Piccolissimo e concreto: «apri il PDF lezione 7, slide 3».</p>
        <input type="text" value={step} onChange={(e) => { setStep(e.target.value); setOk(false) }} aria-label="Primo passo di domani" />
        <div className="row"><button className="btn" onClick={() => { if (step.trim()) { saveTmr({ firstStep: step.trim() }); setOk(true) } }}>Salva per domani</button></div>
        {ok && <div className="saved">Salvato. Domattina lo trovi qui.</div>}
      </div>
      <div className="card">
        <h3>2 · Una cosa che oggi hai fatto</h3>
        <p className="small mut" style={{ margin: '4px 0 8px' }}>Anche minima. Va nel registro delle prove.</p>
        <textarea value={proof} onChange={(e) => setProof(e.target.value)} aria-label="Cosa hai fatto oggi" />
        <div className="row"><button className="btn" onClick={() => { if (proof.trim()) { addProof(proof.trim()); setProof('') } }}>Aggiungi al registro</button></div>
      </div>
      <div className="card">
        <h3>3 · Spegni</h3>
        <Checklist k="evening" items={['Telefono in carica fuori dalla camera (o almeno lontano dal letto)', 'Sveglia impostata', 'Borsa e chiavi pronte per domattina', 'Ultimi 20 minuti: niente schermi, solo cose lente']} />
      </div>
      <div className="card">
        <h3>Registro delle prove</h3>
        <p className="small mut" style={{ margin: '4px 0 0' }}>Quando la paura dice «non ce la fai», rileggi qui.</p>
        <ul className="log">
          {proofs.length ? proofs.map((e) => (
            <li key={e.id}><div><small>{fmtDate(e.t)}</small><span>{e.text}</span></div><button className="ib" aria-label="Elimina" onClick={() => remove('proofs', e.id)}>×</button></li>
          )) : <li className="mut">Ancora vuoto. Stasera scrivi la prima cosa.</li>}
        </ul>
      </div>
    </section>
  )
}
