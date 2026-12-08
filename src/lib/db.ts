// Database locale (IndexedDB) = fonte di verità sul dispositivo. Funziona offline.
// Ogni modifica è marcata "dirty" e poi sincronizzata con Supabase (vedi sync.ts).
import Dexie, { type Table } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Col, Collections, Course, Interest, Profile } from './types'

export interface Rec { key: string; col: Col; id: string; data: unknown; updatedAt: number; deleted: 0 | 1; dirty: 0 | 1 }
export interface Blob_ { id: string; blob: Blob }
export interface Meta { k: string; v: unknown }

class AppDB extends Dexie {
  records!: Table<Rec, string>
  blobs!: Table<Blob_, string>
  meta!: Table<Meta, string>
  constructor() {
    super('primopasso')
    this.version(1).stores({ records: '&key, col, dirty', blobs: '&id', meta: '&k' })
  }
}
export const db = new AppDB()

let onChange: () => void = () => {}
export const setOnChange = (f: () => void) => { onChange = f }

export async function put<C extends Col>(col: C, obj: Collections[C]) {
  const id = (obj as { id: string }).id
  await db.records.put({ key: `${col}:${id}`, col, id, data: obj, updatedAt: Date.now(), deleted: 0, dirty: 1 })
  onChange()
}
export async function patch<C extends Col>(col: C, id: string, p: Partial<Collections[C]>) {
  const r = await db.records.get(`${col}:${id}`)
  if (r) await put(col, { ...(r.data as Collections[C]), ...p })
}
export async function remove(col: Col, id: string) {
  const r = await db.records.get(`${col}:${id}`)
  if (!r) return
  await db.records.put({ ...r, deleted: 1, dirty: 1, updatedAt: Date.now() })
  onChange()
}

export function useCol<C extends Col>(col: C): Collections[C][] {
  return useLiveQuery(
    () => db.records.where('col').equals(col).filter((r) => !r.deleted).toArray()
      .then((rs) => rs.map((r) => r.data as Collections[C])),
    [col],
  ) ?? []
}
export function useRec<C extends Col>(col: C, id: string): Collections[C] | undefined {
  return useLiveQuery(
    () => db.records.get(`${col}:${id}`).then((r) => (r && !r.deleted ? (r.data as Collections[C]) : undefined)),
    [col, id],
  )
}
export async function getRec<C extends Col>(col: C, id: string) {
  const r = await db.records.get(`${col}:${id}`)
  return r && !r.deleted ? (r.data as Collections[C]) : undefined
}

// ---- Dati iniziali (dalla tua versione attuale). Non vengono sincronizzati finché non li modifichi,
// così su un secondo dispositivo vincono sempre i dati veri dal server.
export const DEFAULT_PROFILE: Profile = {
  id: 'me',
  degree: 'Ingegneria Medica, laurea magistrale',
  notes: 'ADHD. Viaggio in macchina per arrivare in università: al ritorno solo decompressione.',
  studyMorning: true, studyAfternoon: true, studyEvening: false,
  examsPerSession: 2,
  halfDayOff: { weekday: 6, part: 'pomeriggio' },
  partnerDays: [], holidays: [],
  commitments: [{ id: 'boxe', weekday: 3, start: '18:00', end: '19:30', label: 'Fit boxe' }],
  commute: 'macchina',
}
const DEFAULT_COURSES: Course[] = [
  { id: 'elab', name: 'Elaborazione di Immagini', short: 'Elab. Immagini', order: 0, exams: [{ id: 'elab-s', kind: 'scritto', date: '2027-01-15' }] },
  { id: 'strum', name: 'Strumentazione e Monitoraggio', short: 'Strumentazione', order: 1, exams: [{ id: 'strum-s', kind: 'scritto', date: '2027-01-25' }, { id: 'strum-o', kind: 'orale', date: '2027-01-26' }] },
  { id: 'wear', name: 'Wearable & EM Technologies', short: 'Wearable', order: 2, exams: [] },
]
export async function seed() {
  const seedOne = async (col: Col, obj: { id: string }) => {
    const key = `${col}:${obj.id}`
    if (!(await db.records.get(key))) await db.records.put({ key, col, id: obj.id, data: obj, updatedAt: 1, deleted: 0, dirty: 0 })
  }
  await seedOne('profile', DEFAULT_PROFILE)
  for (const c of DEFAULT_COURSES) await seedOne('courses', c)
  await seedOne('interests', { id: 'ml', title: 'Libro di machine learning', kind: 'libro', perWeek: 4, order: 0 } as Interest)
}
