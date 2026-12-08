import { useEffect, useState } from 'react'
import { DEFAULT_PROFILE, db, put, remove, useCol, useRec } from '../lib/db'
import { supabase } from '../lib/supabase'
import { syncNow, type SyncState } from '../lib/sync'
import { feedUrl, fmtTime, refreshCalendar, useCalendar } from '../lib/calendar'
import { copy } from '../lib/handoff'
import type { Course, Exam, ExamKind, Profile, Weekday } from '../lib/types'
import { fmtDate, today, uid, WEEKDAYS } from '../lib/util'

export default function Profilo({ sync }: { sync: SyncState }) {
  const p = useRec('profile', 'me') ?? DEFAULT_PROFILE
  const save = (x: Partial<Profile>) => put('profile', { ...p, ...x })
  return (
    <section>
      <h2>Profilo</h2>
      <p className="mut" style={{ margin: '6px 0 0' }}>Tutto quello che l'assistente deve sapere di te, così non devi rispiegarlo.</p>
      <Account sync={sync} />
      <Fixed p={p} save={save} />
      <ClaudeMode p={p} save={save} />
      <Calendar p={p} save={save} />
      <Courses />
      <Commitments p={p} save={save} />
      <Dates title="Giorni con il tuo ragazzo" hint="Diventano giorni a studio ridotto: l'app non ci pianifica sopra." list={p.partnerDays} onChange={(partnerDays) => save({ partnerDays })} />
      <Dates title="Feste e giorni liberi" hint="Giorni senza studio." list={p.holidays} onChange={(holidays) => save({ holidays })} />
      <Wishes />
      <Archive />
      <Backup />
    </section>
  )
}

function Account({ sync }: { sync: SyncState }) {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('')
  const [user, setUser] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user.email ?? null))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user.email ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  if (!supabase) return (
    <div className="card"><h3>Sincronizzazione</h3>
      <p className="small mut" style={{ margin: '6px 0 0' }}>Non configurata: i dati restano su questo dispositivo. Per vederli su iPhone e iPad insieme, e per usare Claude, segui il README (Supabase).</p></div>
  )
  const login = async (signup: boolean) => {
    setMsg('…')
    const r = signup ? await supabase!.auth.signUp({ email, password: pw }) : await supabase!.auth.signInWithPassword({ email, password: pw })
    setMsg(r.error ? r.error.message : signup && !r.data.session ? 'Controlla la mail per confermare, poi accedi.' : '')
  }
  return (
    <div className="card">
      <h3>Sincronizzazione</h3>
      {user ? <>
        <p className="small" style={{ margin: '6px 0 0' }}>Accesso fatto come <b>{user}</b>. {sync.status === 'syncing' ? 'Sincronizzo…' : sync.status === 'error' ? 'Ultima sync non riuscita: ' + sync.error : sync.last ? 'Ultima sync alle ' + new Date(sync.last).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) + '.' : ''}</p>
        <div className="row"><button className="btn ghost" onClick={() => syncNow()}>Sincronizza ora</button><button className="btn ghost" onClick={() => supabase!.auth.signOut()}>Esci</button></div>
      </> : <>
        <p className="small mut" style={{ margin: '6px 0 0' }}>Accedi per avere gli stessi dati su iPhone e iPad.</p>
        <label className="field"><span>Email</span><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field"><span>Password</span><input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <div className="row"><button className="btn" onClick={() => login(false)}>Accedi</button><button className="btn ghost" onClick={() => login(true)}>Crea account (solo la prima volta)</button></div>
        {msg && <p className="msg">{msg}</p>}
      </>}
    </div>
  )
}

function Fixed({ p, save }: { p: Profile; save: (x: Partial<Profile>) => void }) {
  return (
    <div className="card">
      <h3>Dati fissi</h3>
      <label className="field"><span>Corso di studi</span><input type="text" value={p.degree} onChange={(e) => save({ degree: e.target.value })} /></label>
      <label className="field"><span>Note per l'assistente</span><textarea value={p.notes} onChange={(e) => save({ notes: e.target.value })} /></label>
      <div className="field"><span>Quando studi</span>
        <label className="chk"><input type="checkbox" checked={p.studyMorning} onChange={(e) => save({ studyMorning: e.target.checked })} /><span>Mattina</span></label>
        <label className="chk"><input type="checkbox" checked={p.studyAfternoon} onChange={(e) => save({ studyAfternoon: e.target.checked })} /><span>Pomeriggio</span></label>
        <label className="chk"><input type="checkbox" checked={p.studyEvening} onChange={(e) => save({ studyEvening: e.target.checked })} /><span>Sera (di solito no: la sera è libera)</span></label>
      </div>
      <label className="field"><span>Esami realistici a sessione</span><input type="number" min={1} max={6} value={p.examsPerSession} onChange={(e) => save({ examsPerSession: +e.target.value || 2 })} /></label>
      <div className="field"><span>Mezza giornata libera a settimana</span>
        <div className="grid2">
          <select value={p.halfDayOff.weekday} onChange={(e) => save({ halfDayOff: { ...p.halfDayOff, weekday: +e.target.value as Weekday } })}>{WEEKDAYS.map((w, i) => <option key={i} value={i}>{w}</option>)}</select>
          <select value={p.halfDayOff.part} onChange={(e) => save({ halfDayOff: { ...p.halfDayOff, part: e.target.value as 'mattina' | 'pomeriggio' } })}><option>mattina</option><option>pomeriggio</option></select>
        </div>
      </div>
    </div>
  )
}

function Courses() {
  const courses = useCol('courses').sort((a, b) => a.order - b.order)
  const [name, setName] = useState('')
  const upd = (c: Course, x: Partial<Course>) => put('courses', { ...c, ...x })
  return (
    <div className="card">
      <h3>Corsi ed esami</h3>
      {courses.map((c) => (
        <div key={c.id} style={{ borderTop: '1px solid var(--line)', marginTop: 12, paddingTop: 8 }}>
          <div className="grid2">
            <label className="field"><span>Nome</span><input type="text" value={c.name} onChange={(e) => upd(c, { name: e.target.value })} /></label>
            <label className="field"><span>Nome breve</span><input type="text" value={c.short} onChange={(e) => upd(c, { short: e.target.value })} /></label>
          </div>
          {c.exams.map((ex) => (
            <div key={ex.id} className="lineform">
              <select value={ex.kind} aria-label="Tipo di prova" onChange={(e) => upd(c, { exams: c.exams.map((x) => x.id === ex.id ? { ...x, kind: e.target.value as ExamKind } : x) })}><option>scritto</option><option>orale</option><option>progetto</option></select>
              <input type="date" style={{ gridColumn: 'span 2' }} value={ex.date} aria-label="Data" onChange={(e) => upd(c, { exams: c.exams.map((x) => x.id === ex.id ? { ...x, date: e.target.value } : x) })} />
              <button className="ib" aria-label="Togli prova" onClick={() => upd(c, { exams: c.exams.filter((x) => x.id !== ex.id) })}>×</button>
            </div>
          ))}
          <div className="row">
            <button className="btn ghost sm" onClick={() => upd(c, { exams: [...c.exams, { id: uid(), kind: 'scritto', date: today() } as Exam] })}>+ prova d'esame</button>
            <button className="btn ghost sm" onClick={() => upd(c, { archived: !c.archived })}>{c.archived ? 'Riattiva' : 'Archivia (esame passato!)'}</button>
            <button className="btn ghost sm" onClick={() => { if (confirm('Eliminare il corso ' + c.name + '? Gli argomenti restano nascosti.')) remove('courses', c.id) }}>Elimina</button>
          </div>
        </div>
      ))}
      <form className="add" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }} onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; put('courses', { id: uid(), name: name.trim(), short: name.trim().slice(0, 16), exams: [], order: Date.now() }); setName('') }}>
        <input type="text" placeholder="Nuovo corso" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn">+</button>
      </form>
    </div>
  )
}

function Commitments({ p, save }: { p: Profile; save: (x: Partial<Profile>) => void }) {
  const [d, setD] = useState({ weekday: 1 as Weekday, start: '09:00', end: '11:00', label: '' })
  const sorted = [...p.commitments].sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || a.start.localeCompare(b.start))
  return (
    <div className="card">
      <h3>Impegni fissi</h3>
      <p className="small mut" style={{ margin: '4px 0 0' }}>Lezioni, fit boxe, sport. L'app non ci pianifica mai sopra.</p>
      <ul className="log">
        {sorted.map((c) => <li key={c.id}><span><b>{c.label}</b> · {WEEKDAYS[c.weekday]} {c.start}–{c.end}</span><button className="ib" aria-label="Elimina" onClick={() => save({ commitments: p.commitments.filter((x) => x.id !== c.id) })}>×</button></li>)}
      </ul>
      <label className="field"><span>Nuovo impegno</span><input type="text" placeholder="es. Lezione Strumentazione, palestra" value={d.label} onChange={(e) => setD({ ...d, label: e.target.value })} /></label>
      <div className="lineform">
        <select value={d.weekday} aria-label="Giorno" onChange={(e) => setD({ ...d, weekday: +e.target.value as Weekday })}>{WEEKDAYS.map((w, i) => <option key={i} value={i}>{w}</option>)}</select>
        <input type="time" value={d.start} aria-label="Inizio" onChange={(e) => setD({ ...d, start: e.target.value })} />
        <input type="time" value={d.end} aria-label="Fine" onChange={(e) => setD({ ...d, end: e.target.value })} />
        <button className="btn sm" onClick={() => { if (!d.label.trim()) return; save({ commitments: [...p.commitments, { ...d, id: uid(), label: d.label.trim() }] }); setD({ ...d, label: '' }) }}>+</button>
      </div>
    </div>
  )
}

function Dates({ title, hint, list, onChange }: { title: string; hint: string; list: string[]; onChange: (l: string[]) => void }) {
  const [d, setD] = useState(today())
  const future = list.filter((x) => x >= today()).sort()
  return (
    <div className="card">
      <h3>{title}</h3>
      <p className="small mut" style={{ margin: '4px 0 0' }}>{hint}</p>
      <div>{future.map((x) => <span key={x} className="pill">{fmtDate(x)}<button aria-label="Togli" onClick={() => onChange(list.filter((y) => y !== x))}>×</button></span>)}</div>
      <div className="add" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
        <input type="date" value={d} onChange={(e) => setD(e.target.value)} aria-label="Data" />
        <button className="btn" onClick={() => { if (d && !list.includes(d)) onChange([...list, d]) }}>+</button>
      </div>
    </div>
  )
}

function Wishes() {
  const wishes = useCol('wishes').sort((a, b) => b.t - a.t)
  const [t, setT] = useState('')
  return (
    <div className="card">
      <h3>Lista dei desideri</h3>
      <p className="small mut" style={{ margin: '4px 0 0' }}>Idee per l'app o per te, da riprendere con calma.</p>
      <ul className="log">{wishes.map((w) => <li key={w.id}><span>{w.text}</span><button className="ib" aria-label="Elimina" onClick={() => remove('wishes', w.id)}>×</button></li>)}</ul>
      <form className="add" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }} onSubmit={(e) => { e.preventDefault(); if (!t.trim()) return; put('wishes', { id: uid(), t: Date.now(), text: t.trim() }); setT('') }}>
        <input type="text" value={t} onChange={(e) => setT(e.target.value)} placeholder="Un desiderio" />
        <button className="btn">+</button>
      </form>
    </div>
  )
}

/** Tutto ciò che è archiviato, con un tocco per rimetterlo dov'era (pagina, note e storico restano). */
function Archive() {
  const courses = useCol('courses').filter((c) => c.archived)
  const interests = useCol('interests').filter((i) => i.archived)
  const sparks = useCol('sparks')
  return (
    <div className="card">
      <h3>Archivio</h3>
      <p className="small mut" style={{ margin: '4px 0 0' }}>Archiviare non cancella niente: rimettendolo, torna com'era, con pagine, note e storico.</p>
      <ul className="log">
        {interests.map((i) => {
          const n = sparks.filter((s) => s.interestId === i.id && s.minutes > 0).length
          return <li key={i.id}>
            <div><small>Curiosità{i.page ? ` · pagina ${i.page}` : ''}{n ? ` · ${n} momenti` : ''}</small><span>{i.title}</span></div>
            <button className="btn ghost sm" onClick={() => put('interests', { ...i, archived: false })}>Rimetti</button>
          </li>
        })}
        {courses.map((c) => (
          <li key={c.id}>
            <div><small>Corso</small><span>{c.name}</span></div>
            <button className="btn ghost sm" onClick={() => put('courses', { ...c, archived: false })}>Rimetti</button>
          </li>
        ))}
        {!interests.length && !courses.length && <li className="mut small">Niente in archivio.</li>}
      </ul>
    </div>
  )
}

function Backup() {
  const exportAll = async () => {
    const recs = (await db.records.toArray()).filter((r) => !r.deleted).map(({ col, data }) => ({ col, data }))
    const url = URL.createObjectURL(new Blob([JSON.stringify(recs, null, 1)], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = `primopasso-backup-${today()}.json`; a.click()
  }
  const importAll = async (f: File | undefined) => {
    if (!f) return
    const arr = JSON.parse(await f.text()) as { col: Parameters<typeof put>[0]; data: never }[]
    for (const r of arr) await put(r.col, r.data)
    alert(`Importati ${arr.length} elementi.`)
  }
  return (
    <div className="card">
      <h3>Backup</h3>
      <p className="small mut" style={{ margin: '4px 0 0' }}>Una copia dei tuoi dati in un file (i PDF esclusi).</p>
      <div className="row">
        <button className="btn ghost" onClick={exportAll}>Esporta</button>
        <label className="btn ghost" htmlFor="imp">Importa</label>
        <input id="imp" className="up" type="file" accept="application/json" onChange={(e) => importAll(e.target.files?.[0])} />
      </div>
    </div>
  )
}

function Calendar({ p, save }: { p: Profile; save: (x: Partial<Profile>) => Promise<void> | void }) {
  const cal = useCalendar()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const urls = p.calUrls ?? []
  const refresh = async () => { setBusy(true); try { await refreshCalendar(true) } finally { setBusy(false) } }
  const addUrl = async () => {
    const u = url.trim(); if (!u || urls.includes(u)) return
    await save({ calUrls: [...urls, u] }); setUrl(''); refresh()
  }
  const hide = (u: string) => u.replace(/(private-)[0-9a-f]+/i, '$1…').replace(/^https?:\/\//, '').slice(0, 60) + '…'
  return (
    <div className="card">
      <h3>Calendario</h3>
      {!supabase ? <p className="small mut" style={{ margin: '6px 0 0' }}>Serve la sincronizzazione (Supabase) per leggere il calendario.</p> : <>
        <p className="small mut" style={{ margin: '4px 0 0' }}>L'app legge i tuoi impegni da Google Calendar e te li mostra in Oggi e Sera. Funziona uguale su iPhone e Android.</p>
        <details className="edit">
          <summary>Come trovo l'indirizzo di Google Calendar</summary>
          <ol className="small" style={{ margin: '6px 0 0', paddingLeft: 20 }}>
            <li>Dal computer apri <b>calendar.google.com</b> (dal telefono questa opzione non c'è).</li>
            <li>A sinistra, sul calendario: <b>⋮ → Impostazioni e condivisione</b>.</li>
            <li>In fondo, <b>Integra calendario → Indirizzo segreto in formato iCal</b>: copialo e incollalo qui sotto.</li>
          </ol>
          <p className="small mut" style={{ margin: '6px 0 0' }}>È segreto: chi lo ha vede i tuoi impegni. Qui resta protetto dal tuo login. Se serve, Google ti fa reimpostarlo.</p>
        </details>
        <ul className="log">
          {urls.map((u) => <li key={u}><span className="small" style={{ overflowWrap: 'anywhere' }}>{hide(u)}</span><button className="ib" aria-label="Togli calendario" onClick={async () => { await save({ calUrls: urls.filter((x) => x !== u) }); refreshCalendar(true) }}>×</button></li>)}
        </ul>
        <div className="add" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
          <input type="text" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" aria-label="Indirizzo iCal" />
          <button className="btn" onClick={addUrl}>+</button>
        </div>
        {urls.length > 0 && <>
          <p className="small" style={{ margin: '8px 0 0' }}>
            {busy ? 'Leggo il calendario…' : cal?.error ? `Problema: ${cal.error}` : cal ? `${cal.events.length} eventi nelle prossime 3 settimane · aggiornato alle ${fmtTime(cal.at)}.` : 'Non ancora letto.'}
          </p>
          <div className="row"><button className="btn ghost sm" disabled={busy} onClick={refresh}>Aggiorna ora</button></div>
        </>}

        <h3 style={{ marginTop: 18, fontSize: 17 }}>Esami nel tuo calendario</h3>
        <p className="small mut" style={{ margin: '4px 0 0' }}>Un calendario «Primo passo · esami» da aggiungere a Google o all'iPhone: le date si aggiornano da sole quando le cambi qui.</p>
        {!p.calToken ? (
          <div className="row"><button className="btn ghost sm" onClick={() => save({ calToken: uid() + uid().slice(0, 8) })}>Crea il link</button></div>
        ) : <>
          <input type="text" readOnly value={feedUrl(p.calToken)} onFocus={(e) => e.target.select()} aria-label="Link del calendario esami" style={{ marginTop: 10, fontSize: 13 }} />
          <div className="row">
            <button className="btn ghost sm" onClick={async () => setCopied(await copy(feedUrl(p.calToken!)))}>{copied ? 'Copiato ✓' : 'Copia il link'}</button>
            <button className="btn ghost sm" onClick={() => { if (confirm('Il link vecchio smetterà di funzionare. Continuo?')) { save({ calToken: uid() + uid().slice(0, 8) }); setCopied(false) } }}>Nuovo link</button>
          </div>
          <ul className="small" style={{ margin: '8px 0 0', paddingLeft: 20 }}>
            <li><b>Google</b> (dal computer): Altri calendari <b>+</b> → <b>Da URL</b> → incolla.</li>
            <li><b>iPhone</b>: Impostazioni → Calendario → Account → Aggiungi account → Altro → <b>Aggiungi calendario sottoscritto</b> → incolla.</li>
          </ul>
        </>}
      </>}
    </div>
  )
}

function ClaudeMode({ p, save }: { p: Profile; save: (x: Partial<Profile>) => void }) {
  const mode = p.claudeMode ?? 'chat'
  return (
    <div className="card">
      <h3>Claude</h3>
      <label className="chk"><input type="radio" name="cm" checked={mode === 'chat'} onChange={() => save({ claudeMode: 'chat' })} /><span><b>Tramite l'app Claude</b>: usa il tuo abbonamento, nessun costo extra. L'app prepara la richiesta, tu incolli la risposta.</span></label>
      <label className="chk"><input type="radio" name="cm" checked={mode === 'api'} onChange={() => save({ claudeMode: 'api' })} /><span><b>Automatico (API)</b>: tutto dentro l'app, ma a consumo. Serve la chiave e la funzione Supabase (vedi README).</span></label>
    </div>
  )
}
