// Curiosità personali: quale proporre adesso e quante volte l'hai fatta questa settimana.
import { put, useCol } from './db'
import type { Interest } from './types'
import { uid, weekStart } from './util'

export function useCurio() {
  const interests = useCol('interests').filter((i) => !i.archived).sort((a, b) => a.order - b.order)
  const sparks = useCol('sparks').sort((a, b) => b.t - a.t)
  const ws = weekStart()
  /** Momenti di questa settimana (solo quelli con dei minuti, non le note). */
  const week = (id: string) => sparks.filter((s) => s.interestId === id && s.minutes > 0 && s.t >= ws)
  // Propone quella più indietro rispetto all'obiettivo della settimana.
  const next: Interest | undefined = [...interests].sort((a, b) =>
    week(a.id).length / (a.perWeek || 1) - week(b.id).length / (b.perWeek || 1) || a.order - b.order)[0]
  return { interests, sparks, week, next }
}

export const fromPage = (i: Interest) => (i.page ? `, da pagina ${i.page}` : '')

/** Segna un momento fatto senza timer (es. libro di carta la sera). */
export async function logSpark(i: Interest, minutes: number, page?: number) {
  await put('sparks', { id: uid(), interestId: i.id, t: Date.now(), minutes, page })
  if (page && page !== i.page) await put('interests', { ...i, page })
}
