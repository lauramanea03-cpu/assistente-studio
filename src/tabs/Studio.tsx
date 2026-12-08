import { useEffect, useRef, useState } from 'react'
import { addProof, type Go } from '../common'
import { put, remove, useCol, useRec } from '../lib/db'
import { deleteFile, getBlob, openFile, uploadFile } from '../lib/files'
import { splitWithClaude } from '../lib/claude'
import { pdfText } from '../lib/pdf'
import { copy, openClaude, parseList, splitPrompt } from '../lib/handoff'
import { actualByItem, firstExam, pace } from '../lib/stats'
import { studyDays } from '../lib/capacity'
import type { Confidence, FileRec, Item } from '../lib/types'
import { daysTo, hm, uid } from '../lib/util'
import { useTimer } from '../timer'

const MARGIN = 1.25 // margine del 20-30%
export const CONF: [Confidence, string][] = [[0, 'non l\'ho capito'], [1, 'l\'ho capito'], [2, 'so spiegarlo'], [3, 'so farci esercizi']]

export default function Studio({ go }: { go: Go }) {
  const courses = useCol('courses').filter((c) => !c.archived).sort((a, b) => a.order - b.order)
  const [curId, setCur] = useState<string>('')
  const cur = courses.find((c) => c.id === curId) ?? courses[0]
  const allItems = useCol('items')
  const rounds = useCol('rounds')
  const files = useCol('files').filter((f) => f.courseId === cur?.id).sort((a, b) => b.createdAt - a.createdAt)
  const profile = useRec('profile', 'me')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState('')
  const [proposal, setProposal] = useState<null | { file?: FileRec; kind: Item['kind']; arr: { title: string; mins: number; on: boolean }[] }>(null)
  const propRef = useRef<HTMLDivElement>(null)
  const [handoff, setHandoff] = useState<null | { file?: FileRec; kind: Item['kind'] }>(null)
  const apiMode = profile?.claudeMode === 'api'

  if (!cur) return <section><h2>Materiale</h2><p className="mut">Aggiungi un corso dal profilo.</p><button className="btn" onClick={() => go('profilo')}>Apri il profilo</button></section>

  const items = allItems.filter((i) => i.courseId === cur.id)
  const { factor, n: paceN } = pace(allItems, rounds)
  const actual = actualByItem(rounds)
  const left = (k: Item['kind']) => items.filter((i) => i.kind === k && !i.done).reduce((s, i) => s + (i.estMin || 0), 0)
  const lt = left('teoria'), le = left('esercizi')
  const exam = firstExam(cur)
  const g = daysTo(exam?.date)
  const tot = (lt + le) * MARGIN * factor
  const sd = exam ? studyDays(profile, exam.date) : 0

  const addItem = (kind: Item['kind'], title: string, mins: number, fileId?: string) =>
    put('items', { id: uid(), courseId: cur.id, kind, title, estMin: mins || 30, done: false, fileId, order: Date.now() + Math.random() })

  async function onUpload(list: FileList | null, kind: FileRec['kind']) {
    if (!list?.length) return
    for (const f of Array.from(list)) {
      setMsg('Carico ' + f.name + '…')
      try { await uploadFile(f, cur.id, kind) } catch (e) { setMsg('Non sono riuscita a caricare ' + f.name + '.'); return }
    }
    setMsg(list.length > 1 ? 'File caricati.' : 'File caricato.' + (/pdf/.test(list[0].type) ? ' Ora puoi dividerlo con Claude.' : ''))
  }

  async function split(f: FileRec) {
    setBusy(f.id)
    try {
      setMsg('Leggo il PDF…')
      const b = await getBlob(f)
      if (!b) throw new Error('File non disponibile.')
      const text = await pdfText(b)
      if (text.replace(/\[pag\. \d+\]/g, '').trim().length < 200) { setMsg('Questo PDF ha poco testo (forse immagini o scritte a mano): aggiungi gli argomenti a mano.'); return }
      setMsg('Claude sta dividendo in pezzi…')
      const kind = f.kind === 'esercizi' ? 'esercizi' : 'teoria'
      const arr = (await splitWithClaude(cur.name, kind, text)).filter((x) => x?.title).slice(0, 25)
        .map((x) => ({ title: String(x.title).slice(0, 140), mins: Math.max(5, Math.min(240, Math.round(+x.mins || 30))), on: true }))
      if (!arr.length) throw new Error('Nessuna voce trovata.')
      setProposal({ file: f, kind, arr }); setMsg('')
      setTimeout(() => propRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    } catch (e) {
      setMsg('Non sono riuscita a dividere il file. ' + (e instanceof Error ? e.message : ''))
    } finally { setBusy('') }
  }

  return (
    <section>
      <h2>Materiale</h2>
      <p className="mut" style={{ margin: '6px 0 0' }}>Carica slide ed esercizi, dividili in pezzi, stima i tempi.</p>
      <div className="chips">
        {courses.map((c) => <button key={c.id} className="chip" aria-pressed={c.id === cur.id} onClick={() => { setCur(c.id); setProposal(null); setMsg('') }}>{c.short}</button>)}
      </div>

      <div className="sum">
        <div><b>{hm(lt * MARGIN * factor)}</b><span>teoria da fare</span></div>
        <div><b>{hm(le * MARGIN * factor)}</b><span>esercizi da fare</span></div>
        <div><b>{g === null ? '—' : g}</b><span>{g === null ? 'nessuna data' : `giorni allo ${exam!.kind}`}</span></div>
      </div>
      <p className="perday">
        {!items.length ? 'Carica un file o aggiungi un argomento per vedere il conto.'
          : g !== null && sd > 0 ? `Circa ${hm(tot / sd)} al giorno di studio, già con il margine e senza contare riposo, giorni con il tuo ragazzo e feste.`
          : `In tutto ${hm(tot)}, margine compreso.`}
      </p>
      {paceN >= 3 && Math.abs(factor - 1) >= 0.1 && (
        <p className="small mut" style={{ margin: '4px 0 0' }}>
          Di solito ci metti il {Math.round(Math.abs(factor - 1) * 100)}% {factor > 1 ? 'in più' : 'in meno'} delle stime: i conti qui sopra ne tengono già conto.
        </p>
      )}
      {exam?.kind === 'scritto' && cur.exams.some((e) => e.kind === 'orale') && (
        <p className="small mut" style={{ margin: '4px 0 0' }}>Scritto e orale vicini: la teoria va finita prima dello scritto.</p>
      )}

      <div className="card">
        <h3>File</h3>
        <div className="row">
          <label className="btn" htmlFor="upM">Carica materiale</label>
          <input className="up" type="file" id="upM" accept=".pdf,image/*,.txt,.md" multiple onChange={(e) => { onUpload(e.target.files, 'materiale'); e.target.value = '' }} />
          <label className="btn ghost" htmlFor="upE">Carica esercizi</label>
          <input className="up" type="file" id="upE" accept=".pdf,image/*,.txt,.md" multiple onChange={(e) => { onUpload(e.target.files, 'esercizi'); e.target.value = '' }} />
        </div>
        {msg && <p className="msg">{msg}</p>}
        <ul className="list">
          {files.length ? files.map((f) => (
            <li key={f.id} className="fl">
              <div><button className="name" onClick={() => openFile(f)}>{f.name}</button><span className="tag">{f.kind}</span></div>
              <div className="ctl">
                {(!apiMode || /pdf/.test(f.mime)) && <button className="btn ghost sm" disabled={!!busy} onClick={() => apiMode ? split(f) : (setProposal(null), setHandoff({ file: f, kind: f.kind === 'esercizi' ? 'esercizi' : 'teoria' }))}>{busy === f.id ? '…' : 'Dividi con Claude'}</button>}
                <button className="ib" aria-label="Elimina file" onClick={() => { if (confirm('Eliminare ' + f.name + '?')) deleteFile(f) }}>×</button>
              </div>
            </li>
          )) : <li className="mut small">Nessun file per questo corso. Le slide in PDF si possono dividere in argomenti in automatico.</li>}
        </ul>

        {!apiMode && !handoff && <div className="row"><button className="btn ghost sm" onClick={() => { setProposal(null); setHandoff({ kind: 'teoria' }) }}>Incolla una lista da Claude</button></div>}
        {handoff && <ChatSplit course={cur.name} {...handoff} onCancel={() => setHandoff(null)}
          onResult={(kind, arr) => { setProposal({ file: handoff.file, kind, arr: arr.map((x) => ({ ...x, on: true })) }); setHandoff(null); setTimeout(() => propRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50) }} />}

        {proposal && (
          <div className="prop" ref={propRef}>
            <h3>{proposal.kind === 'esercizi' ? 'Esercizi' : 'Argomenti'}{proposal.file ? ` da «${proposal.file.name}»` : ' da Claude'}</h3>
            <p className="small mut" style={{ margin: '4px 0 0' }}>Togli la spunta a quello che non serve e correggi i minuti.</p>
            <ul className="list">
              {proposal.arr.map((x, i) => (
                <li key={i}><div className="it">
                  <input type="checkbox" checked={x.on} aria-label="Includi" onChange={(e) => { const arr = [...proposal.arr]; arr[i] = { ...x, on: e.target.checked }; setProposal({ ...proposal, arr }) }} />
                  <span className="t">{x.title}</span>
                  <span className="ctl"><input type="number" min={5} step={5} value={x.mins} aria-label="Minuti" onChange={(e) => { const arr = [...proposal.arr]; arr[i] = { ...x, mins: +e.target.value || 0 }; setProposal({ ...proposal, arr }) }} /></span>
                </div></li>
              ))}
            </ul>
            <div className="row">
              <button className="btn" onClick={async () => { for (const x of proposal.arr) if (x.on) await addItem(proposal.kind, x.title, x.mins, proposal.file?.id); setProposal(null) }}>Aggiungi</button>
              <button className="btn ghost" onClick={() => setProposal(null)}>Annulla</button>
            </div>
          </div>
        )}
      </div>

      <ItemList title="Teoria" kind="teoria" items={items} actual={actual} onAdd={addItem} placeholder="Nuovo argomento" def={45} />
      <ItemList title="Esercizi" kind="esercizi" items={items} actual={actual} onAdd={addItem} placeholder="Nuovo esercizio o tema d'esame" def={30} />
    </section>
  )
}

function ItemList({ title, kind, items, actual, onAdd, placeholder, def }: {
  title: string; kind: Item['kind']; items: Item[]; actual: Map<string, number>
  onAdd: (k: Item['kind'], t: string, m: number) => void; placeholder: string; def: number
}) {
  const { start } = useTimer()
  const [t, setT] = useState(''); const [m, setM] = useState(def)
  const [open, setOpen] = useState<string | null>(null)
  const list = items.filter((i) => i.kind === kind).sort((a, b) => Number(a.done) - Number(b.done) || a.order - b.order)
  return (
    <div className="card">
      <h3>{title}</h3>
      <ul className="list">
        {list.length ? list.map((i) => (
          <li key={i.id} className={i.done ? 'done' : ''}>
            <div className="it">
              <input type="checkbox" aria-label="Fatto" checked={i.done} onChange={(e) => { put('items', { ...i, done: e.target.checked, doneAt: e.target.checked ? Date.now() : undefined }); if (e.target.checked) addProof('Fatto: ' + i.title) }} />
              <button className="t" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer' }} onClick={() => setOpen(open === i.id ? null : i.id)}>
                {i.title}
                {(i.confidence !== undefined || actual.get(i.id)) && <span className="small mut" style={{ display: 'block' }}>
                  {i.confidence !== undefined ? CONF[i.confidence][1] : ''}{i.confidence !== undefined && actual.get(i.id) ? ' · ' : ''}{actual.get(i.id) ? `${hm(actual.get(i.id)!)} fatti` : ''}
                </span>}
              </button>
              <span className="ctl">
                <input type="number" min={5} step={5} value={i.estMin} aria-label="Minuti stimati" onChange={(e) => put('items', { ...i, estMin: Math.max(0, +e.target.value || 0) })} />
                <button className="ib play" aria-label="Fai un round" onClick={() => start({ mins: i.estMin && i.estMin <= 45 ? i.estMin : 25, label: i.title, itemId: i.id, courseId: i.courseId })}>▶</button>
                <button className="ib" aria-label="Elimina" onClick={() => remove('items', i.id)}>×</button>
              </span>
            </div>
            {open === i.id && (
              <div className="conf" role="group" aria-label="Quanto sei sicura">
                {CONF.map(([v, l]) => <button key={v} aria-pressed={i.confidence === v} onClick={() => put('items', { ...i, confidence: v })}>{l}</button>)}
              </div>
            )}
          </li>
        )) : <li className="mut small">{kind === 'teoria' ? 'Nessun argomento. Aggiungilo qui sotto o dividi un PDF.' : 'Nessun esercizio ancora.'}</li>}
      </ul>
      <form className="add" onSubmit={(e) => { e.preventDefault(); if (!t.trim()) return; onAdd(kind, t.trim(), m); setT('') }}>
        <input type="text" placeholder={placeholder} aria-label={placeholder} value={t} onChange={(e) => setT(e.target.value)} />
        <input type="number" min={5} step={5} value={m} aria-label="Minuti" onChange={(e) => setM(+e.target.value)} />
        <button className="btn">+</button>
      </form>
    </div>
  )
}

/** Dividi con Claude tramite l'app Claude (abbonamento, nessun costo extra). */
function ChatSplit({ course, file, kind: k0, onCancel, onResult }: {
  course: string; file?: FileRec; kind: Item['kind']; onCancel: () => void
  onResult: (k: Item['kind'], arr: { title: string; mins: number }[]) => void
}) {
  const [kind, setKind] = useState(k0)
  const [copied, setCopied] = useState(false)
  const [answer, setAnswer] = useState('')
  const [err, setErr] = useState('')
  const [shareFile, setShareFile] = useState<File | null>(null)
  useEffect(() => {
    if (!file) return
    getBlob(file).then((b) => { if (b) setShareFile(new File([b], file.name, { type: file.mime || b.type })) })
  }, [file])
  const canShare = !!shareFile && !!navigator.canShare?.({ files: [shareFile] })
  const send = () => {
    // niente await prima di share(): Safari lo vuole subito dopo il tocco
    if (canShare) navigator.share({ files: [shareFile!] }).catch(() => {})
    else openClaude()
  }
  const read = () => {
    const arr = parseList(answer)
    if (!arr.length) { setErr('Non trovo voci: incolla l\'elenco che ti ha dato Claude.'); return }
    onResult(kind, arr)
  }
  return (
    <div className="prop">
      <h3>Dividi con Claude{file ? ` «${file.name}»` : ''}</h3>
      {!file && <div className="seg" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <button className="opt" aria-pressed={kind === 'teoria'} onClick={() => setKind('teoria')}>Teoria</button>
        <button className="opt" aria-pressed={kind === 'esercizi'} onClick={() => setKind('esercizi')}>Esercizi</button>
      </div>}
      <p className="small" style={{ margin: '10px 0 0' }}><b>1.</b> Copia la richiesta.</p>
      <div className="row" style={{ marginTop: 6 }}><button className="btn ghost" onClick={async () => setCopied(await copy(splitPrompt(course, kind, file?.name)))}>{copied ? 'Copiata ✓' : 'Copia la richiesta'}</button></div>
      <p className="small" style={{ margin: '10px 0 0' }}><b>2.</b> {file ? (canShare ? 'Manda il file a Claude (scegli Claude dalla lista), poi incolla la richiesta e invia.' : 'Apri Claude, allega il file con la graffetta, incolla la richiesta e invia.') : 'Apri Claude, allega il materiale, incolla la richiesta e invia.'}</p>
      <div className="row" style={{ marginTop: 6 }}><button className="btn ghost" onClick={send}>{canShare ? 'Manda il file a Claude' : 'Apri Claude'}</button></div>
      <p className="small" style={{ margin: '10px 0 0' }}><b>3.</b> Copia la risposta di Claude e incollala qui.</p>
      <textarea value={answer} onChange={(e) => { setAnswer(e.target.value); setErr('') }} placeholder="Filtri in frequenza (pag. 12-20) | 45" aria-label="Risposta di Claude" style={{ marginTop: 6 }} />
      {err && <p className="msg">{err}</p>}
      <div className="row"><button className="btn" onClick={read}>Leggi la lista</button><button className="btn ghost" onClick={onCancel}>Annulla</button></div>
    </div>
  )
}
