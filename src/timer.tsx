// Il timer dei round. Lo stato è salvato in localStorage: se chiudi l'app e la riapri, il round continua.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { put } from './lib/db'
import { uid } from './lib/util'

export interface TimerState {
  running: boolean
  mins: number // 0 = flusso
  startAt: number
  endAt: number
  label: string
  itemId?: string
  courseId?: string
  interestId?: string // round su una curiosità personale, non studio
  isBreak: boolean
  bell: boolean // campanella suonata: mostra il controllo iperfocus
  finished: boolean
  bodyDouble?: { intent: string }
}
const LS = 'primopasso.timer'
const FLOW_CHECK = 50
const idle: TimerState = { running: false, mins: 25, startAt: 0, endAt: 0, label: '', isBreak: false, bell: false, finished: false }

interface Ctx {
  t: TimerState
  now: number
  start: (o: { mins?: number; label?: string; itemId?: string; courseId?: string; interestId?: string; isBreak?: boolean; bodyDouble?: { intent: string } }) => void
  stop: () => void
  setMins: (m: number) => void
  dismissBell: () => void
  lastRoundId: string | null
}
const TimerCtx = createContext<Ctx>(null!)
export const useTimer = () => useContext(TimerCtx)

let ac: AudioContext | null = null
function unlockAudio() {
  try {
    const W = window as unknown as { AudioContext: typeof AudioContext; webkitAudioContext: typeof AudioContext }
    ac = ac || new (W.AudioContext || W.webkitAudioContext)()
    ac.resume()
  } catch { /* */ }
}
export function beep() {
  try {
    if (!ac) return
    const t0 = ac.currentTime
    ;[0, 0.35, 0.7].forEach((d, i) => {
      const o = ac!.createOscillator(), g = ac!.createGain()
      o.frequency.value = [660, 880, 990][i]
      g.gain.setValueAtTime(0.0001, t0 + d)
      g.gain.exponentialRampToValueAtTime(0.4, t0 + d + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.3)
      o.connect(g).connect(ac!.destination)
      o.start(t0 + d); o.stop(t0 + d + 0.32)
    })
  } catch { /* */ }
  try { navigator.vibrate?.([300, 150, 300]) } catch { /* */ }
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<TimerState>(() => {
    try { return { ...idle, ...JSON.parse(localStorage.getItem(LS) || '{}') } } catch { return idle }
  })
  const [now, setNow] = useState(Date.now())
  const [lastRoundId, setLastRoundId] = useState<string | null>(null)
  const ref = useRef(t); ref.current = t
  const save = (s: TimerState) => { setT(s); localStorage.setItem(LS, JSON.stringify(s)) }

  const logRound = useCallback(async (s: TimerState, minutes: number) => {
    if (s.isBreak || minutes < 3) return
    const id = uid()
    if (s.interestId) { await put('sparks', { id, interestId: s.interestId, t: s.startAt, minutes: Math.round(minutes) }); return }
    await put('rounds',{ id, startedAt: s.startAt, minutes: Math.round(minutes), label: s.label, itemId: s.itemId, courseId: s.courseId })
    setLastRoundId(id)
  }, [])

  useEffect(() => {
    const tick = () => {
      const n = Date.now(); setNow(n)
      const s = ref.current
      if (!s.running || n < s.endAt) return
      beep()
      if (s.isBreak) { save({ ...idle, mins: 25, finished: false }); return }
      if (s.mins === 0) {
        // Flusso: non si ferma, ma ogni 50 minuti campanella e controllo
        save({ ...s, endAt: s.endAt + FLOW_CHECK * 60000, bell: true })
        return
      }
      logRound(s, s.mins)
      save({ ...s, running: false, bell: true, finished: true })
    }
    const i = setInterval(tick, 500)
    const vis = () => { if (!document.hidden) tick() }
    document.addEventListener('visibilitychange', vis)
    tick()
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', vis) }
  }, [logRound])

  const start: Ctx['start'] = (o) => {
    unlockAudio()
    const mins = o.mins ?? ref.current.mins
    const n = Date.now()
    setLastRoundId(null)
    save({
      running: true, mins, startAt: n, endAt: n + (mins || FLOW_CHECK) * 60000,
      label: o.label ?? (ref.current.label || 'studio'), itemId: o.itemId, courseId: o.courseId, interestId: o.interestId,
      isBreak: !!o.isBreak, bell: false, finished: false, bodyDouble: o.bodyDouble,
    })
  }
  const stop = () => {
    const s = ref.current
    if (s.running) logRound(s, (Date.now() - s.startAt) / 60000)
    save({ ...idle, mins: s.mins || 25, label: s.label, itemId: s.itemId, courseId: s.courseId, interestId: s.interestId, finished: s.running && !s.isBreak, bodyDouble: s.bodyDouble })
  }
  const setMins = (m: number) => { if (!ref.current.running) save({ ...ref.current, mins: m }) }
  const dismissBell = () => save({ ...ref.current, bell: false, finished: false, bodyDouble: undefined })

  return <TimerCtx.Provider value={{ t, now, start, stop, setMins, dismissBell, lastRoundId }}>{children}</TimerCtx.Provider>
}
