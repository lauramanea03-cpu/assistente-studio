import { useState } from 'react'
import { put, remove } from '../lib/db'
import { fromPage, useCurio } from '../lib/curio'
import type { Interest, Spark } from '../lib/types'
import { fmtDate, hm, uid, weekStart } from '../lib/util'
import { useTimer } from '../timer'

export default function Curiosita() {
  const { start } = useTimer()
  const { interests, sparks, week, next } = useCurio()
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<Interest['kind']>('libro')
  const ws = weekStart()
  const weekMin = sparks.filter((s) => s.t >= ws).reduce((n, s) => n + s.minutes, 0)
  const go = (i: Interest, mins: number) => start({ mins, label: i.title, interestId: i.id })

  return (
    <section>
      <h2>Curiosità</h2>
      <p className="mut" style={{ margin: '6px 0 0' }}>Cose solo per te, non per l'esame. Poco e spesso: 10 minuti al posto dello scroll.</p>

      {next && (
        <div className="step">
          <div className="lab">Stavi per aprire i social?</div>
          <div className="txt">10 minuti di «{next.title}»{fromPage(next)}.</div>
          <button className="btn" onClick={() => go(next, 10)}>Leggo 10 minuti</button>
        </div>
      )}
      {weekMin > 0 && <p className="small mut" style={{ margin: '10px 0 0' }}>Questa settimana: {hm(weekMin)} per te.</p>}

      {interests.map((i) => <Card key={i.id} i={i} done={week(i.id).length} notes={sparks.filter((s) => s.interestId === i.id && s.note)} go={go} />)}

      <div className="card">
        <h3>Dove infilarle</h3>
        <ul className="log">
          <li><span><b>Al posto dello scroll</b>: quando prendi il telefono senza un motivo, apri qui e fai 10 minuti.</span></li>
          <li><span><b>Dopo pranzo</b> o tra due round di studio: 5 minuti, come pausa che ricarica.</span></li>
          <li><span><b>A letto</b>: 10 minuti di libro su carta, luce bassa. Lo segni nella Sera.</span></li>
          <li><span><b>Nel weekend</b>: un momento lungo, 20-30 minuti, nella mezza giornata libera.</span></li>
        </ul>
      </div>

      <div className="card">
        <h3>Nuova curiosità</h3>
        <div className="seg" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button className="opt" aria-pressed={kind === 'libro'} onClick={() => setKind('libro')}>Libro</button>
          <button className="opt" aria-pressed={kind === 'altro'} onClick={() => setKind('altro')}>Altro</button>
        </div>
        <form className="add" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }} onSubmit={(e) => {
          e.preventDefault(); if (!title.trim()) return
          put('interests', { id: uid(), title: title.trim(), kind, perWeek: 3, order: Date.now() }); setTitle('')
        }}>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'libro' ? 'Titolo del libro' : 'es. corso online di Python, astronomia'} aria-label="Nuova curiosità" />
          <button className="btn">+</button>
        </form>
      </div>
    </section>
  )
}

function Card({ i, done, notes, go }: { i: Interest; done: number; notes: Spark[]; go: (i: Interest, m: number) => void }) {
  const [page, setPage] = useState('')
  const [note, setNote] = useState('')
  const save = (x: Partial<Interest>) => put('interests', { ...i, ...x })
  const pct = i.page && i.pages ? Math.min(100, Math.round((i.page / i.pages) * 100)) : null

  return (
    <div className="card">
      <h3>{i.title}<span className="tag">{i.kind}</span></h3>
      {i.kind === 'libro' && (i.page || i.pages) && (
        <>
          <p className="small mut" style={{ margin: '6px 0 0' }}>{i.page ? `Pagina ${i.page}` : 'Non iniziato'}{i.pages ? ` di ${i.pages}` : ''}{pct !== null ? ` · ${pct}%` : ''}</p>
          {pct !== null && <div className="bar" aria-hidden="true"><i style={{ width: pct + '%' }} /></div>}
        </>
      )}
      <div className="dots" aria-label={`Questa settimana ${done} volte su ${i.perWeek}`}>
        {Array.from({ length: Math.max(i.perWeek, done) }, (_, k) => <span key={k} className={k < done ? 'on' : ''} />)}
        <small className="mut">{done} di {i.perWeek} questa settimana</small>
      </div>
      <div className="seg">
        {[5, 10, 20].map((m) => <button key={m} className={'btn sm' + (m === 10 ? '' : ' ghost')} onClick={() => go(i, m)}>{m} min</button>)}
      </div>

      {i.kind === 'libro' && (
        <div className="add" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
          <input type="number" inputMode="numeric" min={1} value={page} onChange={(e) => setPage(e.target.value)} placeholder={i.page ? `Sono a pagina… (eri a ${i.page})` : 'Sono a pagina…'} aria-label="Pagina attuale" />
          <button className="btn ghost" onClick={() => { if (+page > 0) { save({ page: +page }); setPage('') } }}>Segna</button>
        </div>
      )}

      <label className="field"><span>Una cosa che ti ricordi (a memoria, una riga)</span>
        <div className="add" style={{ gridTemplateColumns: 'minmax(0,1fr) auto', marginTop: 0 }}>
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="es. il gradient descent scende lungo la pendenza" />
          <button className="btn ghost" type="button" onClick={() => { if (note.trim()) { put('sparks', { id: uid(), interestId: i.id, t: Date.now(), minutes: 0, note: note.trim() }); setNote('') } }}>Salva</button>
        </div>
      </label>
      {notes.length > 0 && (
        <ul className="log">
          {notes.slice(0, 5).map((s) => <li key={s.id}><div><small>{fmtDate(s.t)}</small><span>{s.note}</span></div><button className="ib" aria-label="Elimina" onClick={() => remove('sparks', s.id)}>×</button></li>)}
        </ul>
      )}

      <details className="edit">
        <summary>Modifica</summary>
        <label className="field"><span>Titolo</span><input type="text" value={i.title} onChange={(e) => save({ title: e.target.value })} /></label>
        <div className="grid2">
          {i.kind === 'libro' && <label className="field"><span>Pagine totali</span><input type="number" min={1} value={i.pages ?? ''} onChange={(e) => save({ pages: +e.target.value || undefined })} /></label>}
          <label className="field"><span>Volte a settimana</span>
            <select value={i.perWeek} onChange={(e) => save({ perWeek: +e.target.value })}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
        </div>
        <div className="row">
          <button className="btn ghost sm" onClick={() => save({ archived: true })}>Finito, archivia</button>
          <button className="btn ghost sm" onClick={() => { if (confirm('Eliminare «' + i.title + '»?')) remove('interests', i.id) }}>Elimina</button>
        </div>
      </details>
    </div>
  )
}
