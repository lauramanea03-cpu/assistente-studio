// Sincronizzazione con Supabase: pull (scarica le modifiche dal server) poi push (invia le tue).
// Regola: vince la modifica più recente. Per un'app usata da una sola persona basta e avanza.
import { db, type Rec } from './db'
import { supabase } from './supabase'
import type { Col } from './types'

export type SyncState = { status: 'off' | 'logged-out' | 'idle' | 'syncing' | 'error' | 'offline'; last?: number; error?: string }
let state: SyncState = { status: supabase ? 'logged-out' : 'off' }
const subs = new Set<(s: SyncState) => void>()
const set = (s: Partial<SyncState>) => { state = { ...state, ...s }; subs.forEach((f) => f(state)) }
export const subscribeSync = (f: (s: SyncState) => void) => { subs.add(f); f(state); return () => { subs.delete(f) } }

let running: Promise<void> | null = null
export function syncNow() {
  if (!running) running = doSync().finally(() => { running = null })
  return running
}

async function doSync() {
  if (!supabase) return
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return set({ status: 'logged-out' })
  if (!navigator.onLine) return set({ status: 'offline' })
  set({ status: 'syncing' })
  try {
    // 1) PULL
    const cursorRec = await db.meta.get('lastPull')
    let cursor = (cursorRec?.v as string) || '1970-01-01T00:00:00Z'
    for (;;) {
      // 5 secondi di sovrapposizione: meglio riscaricare qualcosa che perderlo
      const from = new Date(new Date(cursor).getTime() - 5000).toISOString()
      const { data, error } = await supabase.from('records')
        .select('collection,id,data,updated_at,deleted,synced_at')
        .gt('synced_at', from).order('synced_at').limit(500)
      if (error) throw error
      if (!data.length) break
      await db.transaction('rw', db.records, async () => {
        for (const r of data) {
          const key = `${r.collection}:${r.id}`
          const local = await db.records.get(key)
          if (!local || Number(r.updated_at) >= local.updatedAt) {
            await db.records.put({ key, col: r.collection as Col, id: r.id, data: r.data, updatedAt: Number(r.updated_at), deleted: r.deleted ? 1 : 0, dirty: 0 })
          }
        }
      })
      const last = data[data.length - 1].synced_at as string
      if (last === cursor) break
      cursor = last
      if (data.length < 500) break
    }
    await db.meta.put({ k: 'lastPull', v: cursor })

    // 2) PUSH
    const dirty = await db.records.where('dirty').equals(1).toArray()
    for (let i = 0; i < dirty.length; i += 200) {
      const chunk = dirty.slice(i, i + 200)
      const { error } = await supabase.from('records').upsert(
        chunk.map((r) => ({ user_id: session.user.id, collection: r.col, id: r.id, data: r.data, updated_at: r.updatedAt, deleted: !!r.deleted })),
        { onConflict: 'user_id,collection,id' },
      )
      if (error) throw error
      await db.transaction('rw', db.records, async () => {
        for (const r of chunk) {
          const cur = await db.records.get(r.key)
          if (cur && cur.updatedAt === r.updatedAt) await db.records.put({ ...cur, dirty: 0 } as Rec)
        }
      })
    }
    set({ status: 'idle', last: Date.now(), error: undefined })
  } catch (e) {
    // Gli errori di Supabase sono oggetti semplici ({ message, code, hint }), non Error.
    const o = e as { message?: string; code?: string; hint?: string }
    const msg = e instanceof Error ? e.message : o?.message ? [o.message, o.code && `(${o.code})`, o.hint].filter(Boolean).join(' ') : JSON.stringify(e)
    console.error('sync', e)
    set({ status: 'error', error: msg })
  }
}

let debounce: ReturnType<typeof setTimeout> | undefined
export const scheduleSync = () => { clearTimeout(debounce); debounce = setTimeout(syncNow, 1500) }

export function startSync() {
  if (!supabase) return
  supabase.auth.onAuthStateChange((_e, s) => { if (s) syncNow(); else set({ status: 'logged-out' }) })
  window.addEventListener('online', () => syncNow())
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow() })
  setInterval(syncNow, 60_000)
  syncNow()
}
