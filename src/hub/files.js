// Fotos y archivos de los apuntes. Viven en IndexedDB de este dispositivo y, con cuenta, también en el Google Drive de
// cada persona. Sin Drive van a la nube de la app a trozos (Firestore admite 1 MB por documento), que es poca y de todos.
// En el apunte solo queda la ficha {id, n, t, s}.
import { putFile, getFile, dropFile, isGuestUser } from '../services/firebase'
import { startDrive, driveState, inDrive, knownInDrive, putDrive, getDrive, dropDrive, oldGone } from './drive'

export const CLOUD_MAX = 15 * 1048576 // lo máximo por archivo en la nube de la app; en Drive no hay tope
const FREE = 40 * 1048576 // lo que cada cuenta puede ocupar en la nube de la app cuando se puede usar Drive
const KEEP = 600 * 1048576 // lo que se guarda aquí de lo que ya está en Drive: el resto se vuelve a bajar al abrirlo
const urls = new Map(), blobs = new Map(), busy = new Map()
let dbp = null
const db = () => (dbp = dbp || new Promise((ok, no) => {
  const r = indexedDB.open('hub_files', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'id' })
  r.onsuccess = () => ok(r.result)
  r.onerror = () => { dbp = null; no(r.error) }
}))
const run = async (mode, fn) => { const t = (await db()).transaction('f', mode), r = fn(t.objectStore('f')); return new Promise((ok, no) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error) }) }
const local = (id) => run('readonly', (s) => s.get(id)).catch(() => null)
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
  const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), t = blob.type || 'application/octet-stream'
  navigator.storage?.persist?.().catch(() => {})
  await run('readwrite', (s) => s.put({ id, blob, up: false, n: file.name })).catch((e) => {
    throw Object.assign(new Error(e?.name === 'QuotaExceededError' ? 'No queda sitio en este dispositivo' : 'Este navegador no deja guardar archivos'), { full: true })
  })
  enqueue(id, user)
  return { id, n: file.name || 'Foto', t, s: blob.size }
}
/* ---------- subir, de uno en uno ---------- */
const jobs = new Map() // id → {k: 'wait' | 'up' | 'fail' | 'here', p: parte subida, e: motivo}
let tell = () => {}, mine = () => [], going = false
// mine(): fichas de los archivos que hay en los apuntes; tell(id): ha cambiado el estado de uno
export function filesUI(o) { ({ tell, mine } = o); jobs.clear() }
export const upState = (id) => jobs.get(id)
const set = (id, v) => { if (v) jobs.set(id, v); else jobs.delete(id); tell(id) }
function enqueue(id, user) {
  if (isGuestUser(user) || ['wait', 'up'].includes(jobs.get(id)?.k)) return
  set(id, { k: 'wait' }); pump(user)
}
export function retry(user) { for (const [id, j] of jobs) if (j.k === 'fail') enqueue(id, user) }
async function pump(user) {
  if (going) return
  going = true
  try {
    for (let id; (id = [...jobs].find(([, j]) => j.k === 'wait')?.[0]);) {
      const go = () => upload(id, user) // con la app abierta en dos pestañas, solo sube una a la vez
      try { set(id, await (navigator.locks ? navigator.locks.request('hub-up', go) : go())) } catch (e) {
        console.warn('[archivo]', e)
        set(id, { k: 'fail', e: e.message })
        // sin red, con Drive lleno o desconectado fallarían todos: se quedan pendientes y se reintentan al volver
        if (!e.status) { for (const [i, j] of jobs) if (j.k === 'wait') set(i, { k: 'fail', e: e.message }); break }
      }
    }
  } finally { going = false }
  trim().catch(() => {})
}
// devuelve el estado en el que se queda si no se puede subir; null si ya está guardado
async function upload(id, user) {
  const f = await local(id), card = mine().find((z) => z.id === id)
  await startDrive(user)
  if (driveState() === 'broken') throw new Error('conectar')
  if (driveState() === 'on') {
    if ((await inDrive()).has(id)) { if (f && !f.d) await run('readwrite', (s) => s.put({ ...f, up: true, d: true })); return null }
    let blob = f?.blob
    if (!blob) { const b = await getFile(user, id); if (!b) return null; blob = new Blob([b], { type: card?.t || '' }) }
    set(id, { k: 'up', p: 0 })
    await putDrive(id, f?.n || card?.n || 'Archivo', blob, { old: !f || (f.up && !f.d), onStep: (p) => set(id, { k: 'up', p }) })
    if (f) await run('readwrite', (s) => s.put({ ...f, up: true, d: true }))
    return null
  }
  if (!f || f.up) return null
  if (f.blob.size > CLOUD_MAX) return { k: 'here' }
  if (driveState() === 'ask' && mine().reduce((s, z) => s + (z.id === id || jobs.has(z.id) ? 0 : z.s || 0), f.blob.size) > FREE) return { k: 'here' }
  set(id, { k: 'up', p: 0 })
  await putFile(user, id, new Uint8Array(await f.blob.arrayBuffer()), f.blob.type)
  await run('readwrite', (s) => s.put({ ...f, up: true }))
  return null
}
// si lo guardado aquí pasa de KEEP se quita lo más antiguo que ya esté en Drive (los ids empiezan por la fecha)
async function trim() {
  if (driveState() !== 'on') return
  const all = []
  await run('readonly', (s) => { s.openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { if (c.value.blob) all.push([c.value.id, c.value.blob.size, c.value.d]); c.continue() } } })
  let sum = all.reduce((s, x) => s + x[1], 0)
  for (const [id, size, d] of all) { if (sum <= KEEP) return; if (d && knownInDrive(id)) { await run('readwrite', (s) => s.delete(id)); sum -= size } }
}

// Documentos de un área compartida: una copia en la nube del código, para que los abra quien lo tiene
const SHF = 'hub_files_shared', tried = new Set()
export const sharedCodes = new Set()
export async function shareFiles(code, files, user) {
  sharedCodes.add(code)
  const key = (f) => code + '/' + f.id
  for (const f of files) {
    const done = JSON.parse(localStorage.getItem(SHF) || '[]')
    if (done.includes(key(f)) || tried.has(key(f)) || f.s > CLOUD_MAX) continue
    tried.add(key(f))
    try {
      const b = blobs.get(await fileURL(f, user))
      if (!b || b.size > CLOUD_MAX) continue
      await putFile(code, f.id, new Uint8Array(await b.arrayBuffer()), b.type)
      localStorage.setItem(SHF, JSON.stringify([...done, key(f)]))
    } catch (e) { console.warn('[archivo compartido]', e) }
  }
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
export const blobOf = (url) => blobs.get(url)
export const urlNow = (id) => urls.get(id) || ''
// verlo obligaría a descargar algo grande: para una miniatura no compensa
export const heavy = async (id) => (mine().find((z) => z.id === id)?.s || 0) > 5 * 1048576 && !(await local(id))
// de este dispositivo o, si no está, de la nube. null si no se puede abrir ahora
export function fileURL(f, user) {
  if (urls.has(f.id)) return Promise.resolve(urls.get(f.id))
  if (!busy.has(f.id)) busy.set(f.id, (async () => {
    let blob = (await local(f.id))?.blob, d = false
    if (!blob && !isGuestUser(user)) {
      await startDrive(user).catch(() => {})
      let b = driveState() === 'on' ? await getDrive(f.id).catch(() => null) : null
      d = !!b
      b = b || await getFile(user, f.id).catch(() => null)
      for (const c of sharedCodes) b = b || await getFile(c, f.id).catch(() => null)
      if (b) { blob = new Blob([b], { type: f.t }); run('readwrite', (s) => s.put({ id: f.id, blob, up: true, d, n: f.n })).then(trim).catch(() => {}) }
    }
    if (blob) { const u = URL.createObjectURL(blob); urls.set(f.id, u); blobs.set(u, blob) }
    return urls.get(f.id) || null
  })().finally(() => busy.delete(f.id)))
  return busy.get(f.id)
}
export async function textOf(f, user) { const u = await fileURL(f, user); return u ? (await fetch(u)).text() : '' }
// quitar no borra al momento: durante un día se puede deshacer o recuperar de una copia
export function forget(ids) { const g = gone(); ids.forEach((id) => (g[id] = Date.now())); localStorage.setItem(GONE, JSON.stringify(g)) }
// al abrir y ya sincronizado: sube lo pendiente y borra lo que lleva un día sin usarse. `used`: ids que siguen en algún apunte
let tidied = 0
export async function tidy(used, user, now) {
  if (!now && Date.now() - tidied < 6e4) return // se llama con cada sincronización
  tidied = Date.now()
  await startDrive(user).catch(() => {})
  const on = driveState() === 'on', D = on ? await inDrive(true).catch(() => null) : null, done = []
  for (const [id, at] of Object.entries(gone())) {
    if (used.has(id)) { done.push(id); continue }
    if (Date.now() - at < 864e5 || (on && !D)) continue
    try { if (!isGuestUser(user)) { if (on) await dropDrive(id); await dropFile(user, id); await dropFile(user, id + 'x') } for (const k of ['', '~t', '~m']) await run('readwrite', (s) => s.delete(id + k)); done.push(id) } catch (e) {}
  }
  const g = gone(); done.forEach((id) => delete g[id]); localStorage.setItem(GONE, JSON.stringify(g))
  if (isGuestUser(user)) return
  for (const id of used) {
    const d = D?.get(id)
    if (!d) { if (D || (await local(id))?.up === false) enqueue(id, user); continue }
    // la copia que quedó en la nube de la app se borra cuando lleva tres días en Drive: así los otros dispositivos se ponen al día
    if (d.appProperties?.old && Date.now() - new Date(d.createdTime) > 3 * 864e5) try { await dropFile(user, id); await oldGone(d) } catch (e) {}
  }
}
