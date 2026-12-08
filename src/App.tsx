import { useEffect, useState, type ReactNode } from 'react'
import type { Tab } from './common'
import { useTimer } from './timer'
import { subscribeSync, type SyncState } from './lib/sync'
import Oggi from './tabs/Oggi'
import Studio from './tabs/Studio'
import Focus from './tabs/Focus'
import Sblocco from './tabs/Sblocco'
import Sera from './tabs/Sera'
import Curiosita from './tabs/Curiosita'
import Profilo from './tabs/Profilo'

const NAV: { t: Tab; label: string; icon: ReactNode }[] = [
  { t: 'oggi', label: 'Oggi', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg> },
  { t: 'studio', label: 'Studio', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M9 8h6"/></svg> },
  { t: 'focus', label: 'Round', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg> },
  { t: 'sblocco', label: 'Sblocco', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg> },
  { t: 'curiosita', label: 'Curiosità', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.4.9 1.1.9 1.8V16h5.2v-.3c0-.7.3-1.4.9-1.8A6 6 0 0 0 12 3z"/></svg> },
  { t: 'sera', label: 'Sera', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z"/></svg> },
]

const initialTab = (): Tab => { const h = new Date().getHours(); return h >= 20 || h < 4 ? 'sera' : 'oggi' }

export default function App() {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [sync, setSync] = useState<SyncState>({ status: 'off' })
  const { t } = useTimer()
  useEffect(() => subscribeSync(setSync), [])

  // Se riapri l'app dopo le 20 (e non c'è un round in corso), si apre la Sera.
  useEffect(() => {
    let hiddenAt = 0
    const f = () => {
      if (document.hidden) { hiddenAt = Date.now(); return }
      if (Date.now() - hiddenAt > 30 * 60000 && !t.running) setTab(initialTab())
    }
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [t.running])

  // Quando suona la campanella, porta al Round.
  useEffect(() => { if (t.bell) setTab('focus') }, [t.bell])
  // Ogni volta che parte un round (da Oggi, Studio, Sblocco...), vai al Round.
  useEffect(() => { if (t.running && t.startAt > Date.now() - 3000) { setTab('focus'); window.scrollTo(0, 0) } }, [t.startAt, t.running])

  const go = (x: Tab) => { setTab(x); window.scrollTo(0, 0) }
  useEffect(() => { 
    // Riposo (lilla) anche per le curiosità: tempo per te, non studio.
    const rest = tab === 'sera' || tab === 'curiosita' || t.isBreak || (t.running && !!t.interestId)
    document.body.dataset.mood = rest ? 'rest' : 'work'
  }, [tab, t.isBreak, t.running, t.interestId])

  const syncLabel = { off: '', 'logged-out': 'solo su questo dispositivo', idle: '', syncing: 'sincronizzo…', error: 'sync non riuscita', offline: 'offline' }[sync.status]

  return (
    <>
      <div className="wrap">
        <div className="top">
          <span className="brand">Primo passo</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {syncLabel && <span className="sync">{syncLabel}</span>}
            <button className="iconbtn" aria-label="Profilo e impostazioni" aria-current={tab === 'profilo' ? 'page' : undefined} onClick={() => go('profilo')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
            </button>
          </span>
        </div>
        {tab === 'oggi' && <Oggi go={go} />}
        {tab === 'studio' && <Studio go={go} />}
        {tab === 'focus' && <Focus go={go} />}
        {tab === 'sblocco' && <Sblocco go={go} />}
        {tab === 'curiosita' && <Curiosita />}
        {tab === 'sera' && <Sera />}
        {tab === 'profilo' && <Profilo sync={sync} />}
      </div>
      <nav aria-label="Schede">
        {NAV.map((n) => (
          <button key={n.t} className="navb" aria-current={tab === n.t ? 'page' : undefined} onClick={() => go(n.t)}>
            {n.icon}{n.label}
            {n.t === 'focus' && t.running && tab !== 'focus' && <span className="dot" aria-label="round in corso" />}
          </button>
        ))}
      </nav>
    </>
  )
}
