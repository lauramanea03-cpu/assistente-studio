// Claude "tramite chat": l'app prepara la richiesta, tu la incolli nell'app Claude (abbonamento claude.ai,
// nessun costo extra), poi incolli qui la risposta. Più il primo passo calcolato in locale, senza Claude.
import type { FileRec, Item } from './types'
import { pick } from './util'

export const CLAUDE_URL = 'https://claude.ai/new'

export async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}
export const openClaude = () => window.open(CLAUDE_URL, '_blank')

export function splitPrompt(course: string, kind: Item['kind'], fileName?: string) {
  const ex = kind === 'esercizi'
  return [
    `Ti allego ${fileName ? `il file «${fileName}»` : 'il materiale'} del corso «${course}» (${ex ? 'esercizi' : 'slide o appunti'}).`,
    ex
      ? 'Elenca gli esercizi (o gruppi di esercizi simili) da svolgere.'
      : "Dividilo in argomenti di studio, nell'ordine del file, accorpando le slide in blocchi da 20 a 90 minuti.",
    'Per ogni voce stima i minuti per me (ADHD, studio attivo: scrittura a memoria, formule, esercizi; non rilettura).',
    'Al massimo 25 voci. Rispondi SOLO con l\'elenco, una voce per riga, esattamente in questo formato:',
    'Titolo breve (pag. X-Y) | minuti',
    'Esempio: Filtri in frequenza (pag. 12-20) | 45',
    'Niente altro testo prima o dopo.',
  ].join('\n')
}

export function microPrompt(need: string, context?: string) {
  return `Sono bloccata, non so da dove partire. Devo fare: «${need}»${context ? ` (${context})` : ''}. ` +
    'Dammi UN solo primo passo fisico, piccolissimo e concreto, da fare in meno di 5 minuti. Massimo 30 parole, niente elenchi.'
}

/** Legge righe tipo "Titolo (pag. 3-5) | 45", "- Titolo — 45 min", "1. Titolo: 30'". */
export function parseList(text: string): { title: string; mins: number }[] {
  const out: { title: string; mins: number }[] = []
  for (let line of text.split(/\r?\n/)) {
    line = line.replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, '').replace(/\*\*/g, '').trim()
    if (!line || /^titolo\b/i.test(line) || /:\s*$/.test(line)) continue
    const m = line.match(/^(.*?)[\s|:\-–—,]*\(?\s*(\d{1,3})\s*(?:min(?:uti)?|m|'|′)?\s*\)?\s*$/i)
    if (m && m[1].trim().length > 1 && !/pag\.?\s*[\d\s-]*$/i.test(m[1] + m[2]) ) {
      out.push({ title: m[1].replace(/[\s|:\-–—]+$/, '').trim().slice(0, 140), mins: Math.max(5, Math.min(240, +m[2])) })
    } else if (line.length > 2) {
      out.push({ title: line.slice(0, 140), mins: 30 })
    }
  }
  return out.slice(0, 40)
}

/** Un primo passo piccolissimo, calcolato senza Claude. */
export function localMicroStep(need: string, item?: Item, file?: FileRec): string {
  if (item) {
    const p = item.title.match(/pag\.?\s*(\d+)/i)
    const where = file ? `«${file.name}»${p ? ` a pagina ${p[1]}` : ''}` : p ? `il materiale a pagina ${p[1]}` : 'il materiale'
    const t = item.title.replace(/\s*\(pag[^)]*\)\s*/i, '').trim()
    return pick(item.kind === 'esercizi' ? [
      `Leggi solo il testo di «${t}», senza risolverlo. Scrivi su un foglio i dati che ti dà.`,
      `Di «${t}» scrivi solo la prima riga della soluzione, anche sbagliata.`,
      `Cerca un esercizio già svolto simile a «${t}» e copia a mano solo l'impostazione.`,
    ] : [
      `Apri ${where} e leggi solo i titoli. Poi chiudi e scrivi a memoria 3 parole su «${t}».`,
      `Scrivi «${t}» in cima a un foglio bianco e sotto tutto quello che ricordi: 3 minuti, senza guardare.`,
      `Apri ${where} e copia a mano solo la prima formula o il primo schema.`,
    ])
  }
  if (need) return pick([
    `Scrivi «${need}» in cima a un foglio e sotto 3 cose che sai già. 3 minuti, senza guardare niente.`,
    `Apri il materiale su «${need}» e leggi solo i titoli delle prime 5 pagine.`,
    `Trova il file giusto per «${need}» e aprilo. Basta questo.`,
  ])
  return pick(['Apri il PDF e leggi solo i titoli delle prime 5 slide.', "Prendi l'esercizio più corto di un tema d'esame e leggi solo il testo."])
}
