// Chiamate a Claude passando dalla Edge Function di Supabase (la chiave API non sta mai nell'app).
import { supabase } from './supabase'

async function call<T>(body: object): Promise<T> {
  if (!supabase) throw new Error('Claude richiede Supabase configurato (vedi README).')
  const { data, error } = await supabase.functions.invoke('claude', { body })
  if (error) {
    let msg = error.message
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* */ }
    throw new Error(msg)
  }
  return data as T
}

export const splitWithClaude = (course: string, kind: 'teoria' | 'esercizi', text: string) =>
  call<{ items: { title: string; mins: number }[] }>({ task: 'split', course, kind, text }).then((r) => r.items)

export const microStep = (need: string, context?: string) =>
  call<{ text: string }>({ task: 'microstep', need, context }).then((r) => r.text)
