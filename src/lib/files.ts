import { db, put, remove } from './db'
import { supabase } from './supabase'
import type { FileRec } from './types'
import { uid } from './util'

/** Salva il file sul dispositivo e (se sei loggata) anche su Supabase Storage, per vederlo dall'altro dispositivo. */
export async function uploadFile(file: File, courseId: string, kind: FileRec['kind']): Promise<FileRec> {
  const id = uid()
  await db.blobs.put({ id, blob: file })
  let path = ''
  if (supabase) {
    const { data: { session } } = await supabase.auth.getSession()
    if (session) {
      const safe = file.name.replace(/[^\w.\-]+/g, '_')
      path = `${session.user.id}/${id}/${safe}`
      const { error } = await supabase.storage.from('files').upload(path, file, { contentType: file.type || undefined })
      if (error) path = '' // resta solo in locale; nessun dramma
    }
  }
  const rec: FileRec = { id, courseId, name: file.name, kind, mime: file.type, size: file.size, path, createdAt: Date.now() }
  await put('files', rec)
  return rec
}

export async function getBlob(f: FileRec): Promise<Blob | null> {
  const local = await db.blobs.get(f.id)
  if (local) return local.blob
  if (supabase && f.path) {
    const { data } = await supabase.storage.from('files').download(f.path)
    if (data) { await db.blobs.put({ id: f.id, blob: data }); return data }
  }
  return null
}

export async function openFile(f: FileRec) {
  const w = window.open('', '_blank') // apri subito (Safari blocca i popup dopo un await)
  const b = await getBlob(f)
  if (!b) { w?.close(); alert('File non disponibile su questo dispositivo. Controlla di essere connessa.'); return }
  const url = URL.createObjectURL(b)
  if (w) w.location.href = url; else location.href = url
}

export async function deleteFile(f: FileRec) {
  await remove('files', f.id)
  await db.blobs.delete(f.id)
  if (supabase && f.path) await supabase.storage.from('files').remove([f.path])
}
