// Fotos y archivos de los apuntes. Viven en IndexedDB de este dispositivo y, con cuenta, también en la nube a trozos
// (Firestore admite 1 MB por documento). En el apunte solo queda la ficha {id, n, t, s}.
import { putFile, getFile, dropFile, isGuestUser } from '../services/firebase'

export const MAX_MB = 15
const urls = new Map(), busy = new Map()
let dbp = null
const db = () => (dbp = dbp || new Promise((ok, no) => {
  const r = indexedDB.open('hub_files', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'id' })
  r.onsuccess = () => ok(r.result)
  r.onerror = () => { dbp = null; no(r.error) }
}))
const run = async (mode, fn) => { const t = (await db()).transaction('f', mode), r = fn(t.objectStore('f')); return new Promise((ok, no) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error) }) }
const GONE = 'hub_files_gone'
const gone = () => { try { return JSON.parse(localStorage.getItem(GONE) || '{}') } catch (e) { return {} } }

// las fotos se reducen a 1600 px: se leen igual y ocupan diez veces menos
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif|bmp)$/.test(file.type) || file.size < 2e5) return file
  try {
    const bm = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(bm.width, bm.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k)
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height)
    const out = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.8))
    return out && out.size < file.size ? out : file
  } catch (e) { return file }
}

export async function addFile(file, user) {
  const blob = await shrink(file)
  if (blob.size > MAX_MB * 1048576) throw new Error(`"${file.name}" ocupa más de ${MAX_MB} MB`)
  const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), t = blob.type || 'application/octet-stream'
  navigator.storage?.persist?.().catch(() => {})
  await run('readwrite', (s) => s.put({ id, blob, up: false })).catch(() => { throw new Error('Este navegador no deja guardar archivos') })
  upload(id, user)
  return { id, n: file.name || 'Foto', t, s: blob.size }
}
async function upload(id, user) {
  if (isGuestUser(user)) return
  const f = await run('readonly', (s) => s.get(id))
  if (!f || f.up) return
  try { await putFile(user, id, new Uint8Array(await f.blob.arrayBuffer()), f.blob.type); await run('readwrite', (s) => s.put({ ...f, up: true })) } catch (e) {} // se reintenta al abrir
}
// Lo que se saca de un archivo (miniatura, texto leído) se guarda a su lado. El texto de las páginas escaneadas cuesta
// minutos de IA, así que ese sí va a la nube; lo demás se vuelve a sacar en cada dispositivo.
export const side = (id, k) => run('readonly', (s) => s.get(id + '~' + k)).then((r) => r?.v, () => null)
export async function setSide(id, k, v, user) {
  await run('readwrite', (s) => s.put({ id: id + '~' + k, v })).catch(() => {})
  if (user && !isGuestUser(user)) await putFile(user, id + 'x', new TextEncoder().encode(JSON.stringify(v)), 'application/json').catch(() => {})
}
export async function cloudSide(id, user) {
  if (isGuestUser(user)) return null
  try { const b = await getFile(user, id + 'x'); return b && JSON.parse(new TextDecoder().decode(b)) } catch (e) { return null }
}
export const urlNow = (id) => urls.get(id) || ''
// de este dispositivo o, si no está, de la nube. null si no se puede abrir ahora
export function fileURL(f, user) {
  if (urls.has(f.id)) return Promise.resolve(urls.get(f.id))
  if (!busy.has(f.id)) busy.set(f.id, (async () => {
    let blob = (await run('readonly', (s) => s.get(f.id)).catch(() => null))?.blob
    if (!blob && !isGuestUser(user)) {
      const b = await getFile(user, f.id).catch(() => null)
      if (b) { blob = new Blob([b], { type: f.t }); run('readwrite', (s) => s.put({ id: f.id, blob, up: true })).catch(() => {}) }
    }
    if (blob) urls.set(f.id, URL.createObjectURL(blob))
    return urls.get(f.id) || null
  })().finally(() => busy.delete(f.id)))
  return busy.get(f.id)
}
export async function textOf(f, user) { const u = await fileURL(f, user); return u ? (await fetch(u)).text() : '' }
// quitar no borra al momento: durante un día se puede deshacer o recuperar de una copia
export function forget(ids) { const g = gone(); ids.forEach((id) => (g[id] = Date.now())); localStorage.setItem(GONE, JSON.stringify(g)) }
// al abrir y ya sincronizado: sube lo pendiente y borra lo que lleva un día sin usarse. `used`: ids que siguen en algún apunte
export async function tidy(used, user) {
  const g = gone()
  for (const [id, at] of Object.entries(g)) {
    if (used.has(id)) { delete g[id]; continue }
    if (Date.now() - at < 864e5) continue
    try { if (!isGuestUser(user)) { await dropFile(user, id); await dropFile(user, id + 'x') } for (const k of ['', '~t', '~m']) await run('readwrite', (s) => s.delete(id + k)); delete g[id] } catch (e) {}
  }
  localStorage.setItem(GONE, JSON.stringify(g))
  for (const id of used) await upload(id, user).catch(() => {})
}
