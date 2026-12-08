import type { Course, Item, Round } from './types'
import { daysTo, today, ymd } from './util'

/** Minuti reali per argomento, dai round. */
export function actualByItem(rounds: Round[]) {
  const m = new Map<string, number>()
  for (const r of rounds) if (r.itemId) m.set(r.itemId, (m.get(r.itemId) ?? 0) + r.minutes)
  return m
}

/** Il tuo ritmo: reale/stimato sugli argomenti finiti che hanno round registrati (servono almeno 3). */
export function pace(items: Item[], rounds: Round[]) {
  const act = actualByItem(rounds)
  let est = 0, real = 0, n = 0
  for (const i of items) {
    const a = act.get(i.id)
    if (i.done && a && i.estMin > 0) { est += i.estMin; real += a; n++ }
  }
  if (n < 3 || est === 0) return { factor: 1, n }
  return { factor: Math.min(3, Math.max(0.5, real / est)), n }
}

export function nextExam(c: Course) {
  return c.exams.filter((e) => (daysTo(e.date) ?? -1) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0]
}
export function firstExam(c: Course) {
  // Per scritto + orale: la teoria va finita prima dello scritto, quindi conta la prima prova.
  return nextExam(c)
}

/** Il primo argomento non fatto dell'esame più vicino. */
export function nextItem(courses: Course[], items: Item[]) {
  const sorted = [...courses].filter((c) => !c.archived).sort((a, b) => {
    const da = daysTo(firstExam(a)?.date) ?? 9999, dbb = daysTo(firstExam(b)?.date) ?? 9999
    return da - dbb || a.order - b.order
  })
  for (const c of sorted) {
    const it = items.filter((i) => i.courseId === c.id && !i.done).sort((a, b) => a.order - b.order)[0]
    if (it) return { item: it, course: c }
  }
  return null
}

export const isToday = (t: number) => ymd(new Date(t)) === today()
