import { put, useRec } from './lib/db'
import type { Day } from './lib/types'
import { today } from './lib/util'

export function useDay(id = today()) {
  const d = useRec('days', id)
  const day: Day = d ?? { id }
  const save = (p: Partial<Day>) => put('days', { ...day, ...p, id })
  return [day, save] as const
}

/** Checklist che si azzera ogni giorno. */
export function Checklist({ k, items }: { k: string; items: string[] }) {
  const [day, save] = useDay()
  const done = day.checks?.[k] ?? []
  const toggle = (i: number, on: boolean) => {
    const next = done.filter((x) => x !== i); if (on) next.push(i)
    save({ checks: { ...(day.checks ?? {}), [k]: next } })
  }
  return (
    <div style={{ marginTop: 6 }}>
      {items.map((t, i) => (
        <label key={i} className={'chk' + (done.includes(i) ? ' done' : '')}>
          <input type="checkbox" checked={done.includes(i)} onChange={(e) => toggle(i, e.target.checked)} />
          <span>{t}</span>
        </label>
      ))}
    </div>
  )
}

export type Tab = 'oggi' | 'studio' | 'focus' | 'sblocco' | 'sera' | 'profilo'
export type Go = (t: Tab) => void

export const LOW_ENERGY: [string, number][] = [
  ['Riordinare gli appunti di una lezione', 10],
  ['Ricopiare a mano una scheda formule', 15],
  ['Guardare un video breve su un argomento del corso', 10],
  ['Fare 2 esercizi facili, già visti', 15],
  ['Rileggere il registro delle prove', 3],
]

export const addProof = (text: string) => put('proofs', { id: crypto.randomUUID(), t: Date.now(), text })
