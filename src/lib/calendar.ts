// Calendario: legge Google Calendar (o iCloud) tramite l'indirizzo iCal segreto, passando dalla
// Edge Function "calendar". Gli eventi restano in una cache su questo dispositivo (funziona offline).
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getRec } from './db'
import { supabase } from './supabase'
import { subscribeSync } from './sync'
import type { CalEvent } from './types'
import { addDays, today } from './util'

interface Cache { at: number; events: CalEvent[]; error?: string }
const KEY = 'calendar'
const EVERY = 30 * 60000 // aggiorna al massimo ogni 30 minuti
const PAST = 1, FUTURE = 21 // giorni tenuti in cache

/** Espande un file iCal negli eventi tra `from` e `to` (ripetizioni, eccezioni e fusi orari compresi). */
export async function parseIcs(text: string, from: Date, to: Date): Promise<CalEvent[]> {
  const ICAL = (await import('ical.js')).default
  const root = new ICAL.Component(ICAL.parse(text))
  for (const tz of root.getAllSubcomponents('vtimezone')) {
    try { ICAL.TimezoneService.register(tz) } catch { /* fuso già noto o non valido */ }
  }
  const masters = new Map<string, InstanceType<typeof ICAL.Event>>()
  const exceptions: InstanceType<typeof ICAL.Event>[] = []
  for (const v of root.getAllSubcomponents('vevent')) {
    const e = new ICAL.Event(v)
    if (e.isRecurrenceException()) exceptions.push(e); else masters.set(e.uid, e)
  }
  for (const x of exceptions) masters.get(x.uid)?.relateException(x)

  const out: CalEvent[] = []
  type T = InstanceType<typeof ICAL.Time>
  const add = (item: InstanceType<typeof ICAL.Event>, s: T, e: T | null) => {
    if (String(item.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED') return
    const start = s.toJSDate()
    const end = e ? e.toJSDate() : new Date(start.getTime() + (s.isDate ? 864e5 : 0))
    if (end < from || start > to) return
    out.push({ title: item.summary || '(senza titolo)', start: start.getTime(), end: end.getTime(), allDay: s.isDate, where: item.location || undefined })
  }
  for (const e of masters.values()) {
    if (!e.isRecurring()) { add(e, e.startDate, e.endDate); continue }
    const it = e.iterator()
    for (let n = 0, t = it.next(); t && n < 5000; n++, t = it.next()) {
      if (t.toJSDate() > to) break
      const d = e.getOccurrenceDetails(t)
      add(d.item, d.startDate, d.endDate)
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

let running: Promise<void> | null = null
/** Scarica e rilegge i calendari del profilo. Senza `force` lo fa solo se la cache ha più di 30 minuti. */
export function refreshCalendar(force = false) {
  if (!running) running = doRefresh(force).finally(() => { running = null })
  return running
}

async function doRefresh(force: boolean) {
  const urls = (await getRec('profile', 'me'))?.calUrls ?? []
  const cache = (await db.meta.get(KEY))?.v as Cache | undefined
  if (!urls.length) { if (cache) await db.meta.delete(KEY); return }
  if (!force && cache && Date.now() - cache.at < EVERY) return
  if (!supabase || !navigator.onLine) return
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return
  const from = new Date(addDays(today(), -PAST) + 'T00:00'), to = new Date(addDays(today(), FUTURE) + 'T00:00')
  const events: CalEvent[] = []
  const errors: string[] = []
  for (const url of urls) {
    try {
      const { data, error } = await supabase.functions.invoke('calendar', { body: { url } })
      if (error) {
        let msg = error.message
        try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* */ }
        throw new Error(msg)
      }
      events.push(...await parseIcs((data as { ics: string }).ics, from, to))
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e))
    }
  }
  // Se tutti i calendari falliscono, tieni gli eventi vecchi: meglio di niente.
  const keep = errors.length === urls.length && cache ? cache.events : events.sort((a, b) => a.start - b.start)
  await db.meta.put({ k: KEY, v: { at: Date.now(), events: keep, error: errors[0] } satisfies Cache })
}

export function startCalendar() {
  subscribeSync((s) => { if (s.status === 'idle') refreshCalendar() }) // dopo ogni sync (es. primo accesso su un nuovo dispositivo)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshCalendar() })
  refreshCalendar()
}

/** Gli eventi in cache e lo stato dell'ultimo aggiornamento. */
export function useCalendar() {
  return useLiveQuery(async () => (await db.meta.get(KEY))?.v as Cache | undefined, [])
}

/** Eventi che toccano il giorno `id` (YYYY-MM-DD): prima quelli di tutto il giorno, poi per orario. */
export function eventsOn(events: CalEvent[] | undefined, id: string) {
  const a = new Date(id + 'T00:00').getTime(), b = new Date(addDays(id, 1) + 'T00:00').getTime()
  return (events ?? []).filter((e) => e.start < b && e.end > a)
    .sort((x, y) => Number(y.allDay) - Number(x.allDay) || x.start - y.start)
}

export const fmtTime = (t: number) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
export const evLabel = (e: CalEvent) => (e.allDay ? '' : fmtTime(e.start) + ' ') + e.title

/** Indirizzo del calendario «Primo passo» da sottoscrivere. */
export const feedUrl = (token: string) => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/calendar?t=${token}`
