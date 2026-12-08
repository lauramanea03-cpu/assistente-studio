// Tutti i dati dell'app (punto 13 della specifica).
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6 // 0 = domenica

export interface Commitment { id: string; weekday: Weekday; start: string; end: string; label: string }

export interface Profile {
  id: 'me'
  degree: string
  notes: string
  studyMorning: boolean
  studyAfternoon: boolean
  studyEvening: boolean
  examsPerSession: number
  halfDayOff: { weekday: Weekday; part: 'mattina' | 'pomeriggio' }
  partnerDays: string[] // date YYYY-MM-DD: giorni a studio ridotto
  holidays: string[]
  commitments: Commitment[]
  commute: string
  /** chat = tramite l'app Claude del tuo abbonamento (gratis) · api = Edge Function con chiave a consumo */
  claudeMode?: 'chat' | 'api'
}

export type ExamKind = 'scritto' | 'orale' | 'progetto'
export interface Exam { id: string; kind: ExamKind; date: string }
export interface Course { id: string; name: string; short: string; exams: Exam[]; order: number; archived?: boolean }

export interface FileRec {
  id: string; courseId: string; name: string; kind: 'materiale' | 'esercizi'
  mime: string; size: number; path: string; createdAt: number
}

/** 0 non l'ho capito · 1 l'ho capito · 2 so spiegarlo · 3 so farci esercizi */
export type Confidence = 0 | 1 | 2 | 3
export interface Item {
  id: string; courseId: string; kind: 'teoria' | 'esercizi'; title: string
  estMin: number; done: boolean; doneAt?: number; confidence?: Confidence
  fileId?: string; order: number
}

export interface Round { id: string; startedAt: number; minutes: number; label: string; itemId?: string; courseId?: string }
export interface Proof { id: string; t: number; text: string }

export type Energy = 'carica' | 'normale' | 'scarica'
export interface Day { id: string; firstStep?: string; energy?: Energy; checks?: Record<string, number[]> }

export interface Wish { id: string; t: number; text: string }

export interface Collections {
  profile: Profile; courses: Course; files: FileRec; items: Item
  rounds: Round; proofs: Proof; days: Day; wishes: Wish
}
export type Col = keyof Collections
