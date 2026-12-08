import type { Profile } from './types'
import { addDays, today } from './util'

/**
 * Giorni di studio "equivalenti" da oggi (incluso) al giorno prima di `until`.
 * Giorno normale = 1 · giorno con il tuo ragazzo = 0.3 · festa = 0 · mezza giornata libera = 0.5
 */
export function studyDays(p: Profile | undefined, until: string) {
  let d = today(), n = 0
  for (let i = 0; i < 400 && d < until; i++, d = addDays(d, 1)) {
    if (!p) { n += 1; continue }
    if (p.holidays.includes(d)) continue
    if (p.partnerDays.includes(d)) { n += 0.3; continue }
    n += new Date(d + 'T12:00').getDay() === p.halfDayOff.weekday ? 0.5 : 1
  }
  return n
}
