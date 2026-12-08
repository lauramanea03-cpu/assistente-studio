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
  /** Indirizzi iCal da leggere (es. l'indirizzo segreto di Google Calendar). */
  calUrls?: string[]
  /** Token del calendario «Primo passo» (esami) da sottoscrivere in Google/iPhone. */
  calToken?: string
}

/** Un evento del calendario, già espanso (le ripetizioni sono eventi separati). */
export interface CalEvent { title: string; start: number; end: number; allDay: boolean; where?: string }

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

/** Curiosità personali (non per l'esame): un libro, un corso online, un argomento. */
export interface Interest {
  id: string; title: string; kind: 'libro' | 'altro'
  page?: number; pages?: number // dove sei arrivata, pagine totali
  perWeek: number // quante volte a settimana, come obiettivo morbido
  order: number; archived?: boolean
}
/** Un momento dedicato a una curiosità (minutes > 0) o una cosa che ricordi (minutes = 0, note). */
export interface Spark { id: string; interestId: string; t: number; minutes: number; page?: number; note?: string }

export interface Collections {
  profile: Profile; courses: Course; files: FileRec; items: Item
  rounds: Round; proofs: Proof; days: Day; wishes: Wish
  interests: Interest; sparks: Spark
}
export type Col = keyof Collections
