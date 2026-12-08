export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => ymd(new Date())
export const addDays = (s: string, n: number) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return ymd(d) }
export const tomorrow = () => addDays(today(), 1)
export const daysTo = (d?: string) =>
  d ? Math.round((new Date(d + 'T00:00').getTime() - new Date(today() + 'T00:00').getTime()) / 864e5) : null
export const fmtDate = (t: number | string) =>
  new Date(typeof t === 'string' ? t + 'T12:00' : t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })
export const hm = (m: number) => {
  m = Math.round(m)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`
}
/** Lunedì di questa settimana, alle 00:00 (ms). */
export const weekStart = () => {
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime()
}
export const uid =() => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2))
export const WEEKDAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato']
export const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
