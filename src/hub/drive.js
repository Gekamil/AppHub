// Los archivos en el Google Drive de cada persona, en una carpeta «StudentHub». La app solo puede ver lo que ha creado ella.
// Cada archivo lleva su id de la app en appProperties.hub: no hace falta apuntar nada en los datos que se sincronizan.
import { authReady, idToken, driveKey, isGuestUser } from '../services/firebase'

const HOME = 'https://studenthub-design.vercel.app', API = (location.origin === HOME || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '' : HOME) + '/api/drive'
const G = 'https://www.googleapis.com/', CHUNK = 8 * 1048576 // múltiplo de 256 KB, como pide Google
const FIELDS = 'id,size,createdTime,appProperties'
let who = '', st = '', key = '', tok = null, ids = null, listed = 0, folder = '', starting = null
// '' aún no se sabe | 'no' sin configurar | 'ask' sin conectar | 'on' conectado | 'broken' hay que volver a conectar
export const driveState = () => st
const reset = (user) => { who = user?.uid || ''; st = ''; key = ''; tok = null; ids = null; folder = ''; starting = null }
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))

export function startDrive(user) {
  if (who !== (user?.uid || '')) reset(user)
  if (isGuestUser(user)) { st = 'no'; return Promise.resolve(st) }
  if (st) return Promise.resolve(st)
  return (starting = starting || (async () => {
    const me = who, back = /^#drive=([\w-]+)$/.exec(location.hash)?.[1] // se vuelve de dar permiso en Google
    await authReady()
    if (back === 'no') history.replaceState(history.state, '', location.pathname + location.search)
    else if (back) {
      key = back
      // si el permiso era para otra cuenta no se guarda; si solo falla la red, la dirección se queda como está y se reintenta
      try { await access(); await driveKey(user, back) } catch (e) { key = ''; st = ''; if (e.message !== 'conectar') throw e }
      history.replaceState(history.state, '', location.pathname + location.search)
    }
    key = key || (await driveKey(user)) || ''
    const on = key ? true : (await fetch(API).then((r) => r.json()).catch(() => ({}))).on
    if (me === who) st = key ? 'on' : on ? 'ask' : 'no'
    return back ? (key === back ? 'new' : 'refused') : st
  })().finally(() => { starting = null }))
}
export async function connectDrive() {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await idToken()}` }, body: JSON.stringify({ op: 'start', from: location.origin }) })
  if (!r.ok) throw new Error('No se puede conectar ahora')
  location.href = (await r.json()).url
}
// solo se olvida el permiso en esta cuenta: los archivos se quedan en Drive y al volver a conectar aparecen
export async function leaveDrive(user) { await driveKey(user, null); localStorage.removeItem(HALF); reset(user); st = 'ask' }

async function access(again) {
  if (!again && tok && tok.until > Date.now()) return tok.t
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await idToken()}` }, body: JSON.stringify({ op: 'token', key }) })
  if (r.status === 410) { st = 'broken'; throw new Error('conectar') }
  if (!r.ok) throw new Error('red')
  const j = await r.json()
  tok = { t: j.t, until: Date.now() + (j.s - 120) * 1000 }
  return tok.t
}
// una petición a Google, con el acceso al día y reintentos si va saturado
async function call(url, o = {}, ok = (r) => r.ok) {
  for (let i = 0, again = false; ; i++) {
    const t = await access(again); again = false
    const r = await fetch(url, { ...o, headers: { ...o.headers, Authorization: `Bearer ${t}` } })
    if (ok(r)) return r
    const why = r.status === 403 ? await r.clone().text() : ''
    if (/storageQuotaExceeded/.test(why)) throw new Error('lleno')
    if (r.status === 401 && !i) { again = true; continue }
    if (i < 4 && (r.status === 429 || r.status >= 500 || /ateLimitExceeded/.test(why))) { await wait(1000 * 2 ** i); continue }
    throw Object.assign(new Error('drive ' + r.status), { status: r.status })
  }
}
const search = async (q) => {
  const out = []
  for (let page = ''; ;) {
    const j = await (await call(`${G}drive/v3/files?` + new URLSearchParams({ q, pageSize: 1000, orderBy: 'createdTime', fields: `nextPageToken,files(${FIELDS})`, ...(page && { pageToken: page }) }))).json()
    out.push(...j.files)
    if (!(page = j.nextPageToken)) return out
  }
}
const note = (f) => { const id = f.appProperties?.hub; if (id === 'folder') folder = folder || f.id; else if (id && !ids.has(id)) ids.set(id, f) }
// todo lo que hay guardado: Map de id de la app → ficha de Drive
export async function inDrive(fresh) {
  if (!ids || (fresh && Date.now() - listed > 6e4)) { const l = await search('trashed=false'); ids = new Map(); folder = ''; l.forEach(note); listed = Date.now() }
  return ids
}
export const knownInDrive = (id) => !!ids?.has(id)
async function home() {
  await inDrive()
  if (!folder) folder = (await (await call(`${G}drive/v3/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'StudentHub', mimeType: 'application/vnd.google-apps.folder', appProperties: { hub: 'folder' } }) })).json()).id
  return folder
}
// subidas a medias: si se cierra la app, al volver se sigue por donde iba (Google las guarda una semana)
const HALF = 'hub_up_half', half = () => { try { return JSON.parse(localStorage.getItem(HALF) || '{}') } catch (e) { return {} } }
const setHalf = (id, u) => { const h = half(); if (u) h[id] = u; else delete h[id]; try { localStorage.setItem(HALF, JSON.stringify(h)) } catch (e) {} }
// `old`: venía de la nube de la app; se anota para borrar aquella copia más adelante
export async function putDrive(id, name, blob, { old = false, onStep } = {}) {
  if ((await inDrive()).has(id)) return
  const meta = { name, parents: [await home()], appProperties: { hub: id, ...(old && { old: '1' }) } }, type = blob.type || 'application/octet-stream'
  const begin = () => call(`${G}upload/drive/v3/files?uploadType=resumable&fields=${FIELDS}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Upload-Content-Type': type, 'X-Upload-Content-Length': String(blob.size) }, body: JSON.stringify(meta) })
  // la carpeta se ha borrado en Drive: se crea otra
  const open = async () => (await begin().catch(async (e) => { if (e.status !== 404) throw e; folder = ''; meta.parents = [await home()]; return begin() })).headers.get('Location')
  let up = half()[id], r = null
  const send = (range, body) => call(up, { method: 'PUT', headers: { ...(range && { 'Content-Range': range }) }, body }, (r) => r.ok || r.status === 308)
  try {
    if (up) r = await send(`bytes */${blob.size}`).catch((e) => { if (!e.status) throw e; return null })
    if (!r) { up = await open(); if (blob.size > CHUNK) setHalf(id, up) }
    for (let at = 0, fails = 0; ;) {
      if (!r) {
        const end = Math.min(blob.size, at + CHUNK), part = await blob.slice(at, end).arrayBuffer() // Safari envía mal un trozo de un Blob guardado: se manda ya leído
        if (part.byteLength !== end - at) throw new Error('no se puede leer')
        try { r = await send(blob.size ? `bytes ${at}-${end - 1}/${blob.size}` : '', part); fails = 0 } catch (e) {
          // se corta la red a mitad: se pregunta a Google por dónde iba y se sigue desde ahí
          if (e.status || e.message === 'lleno' || e.message === 'conectar' || ++fails > 3) throw e
          await wait(1500 * fails)
          r = await send(`bytes */${blob.size}`)
        }
      }
      if (r.ok) {
        const f = await r.json()
        setHalf(id)
        if (+f.size !== blob.size) { call(`${G}drive/v3/files/${f.id}`, { method: 'DELETE' }).catch(() => {}); throw new Error('a medias') }
        ids.set(id, f)
        return
      }
      const got = r.headers.get('Range')
      at = got ? +got.split('-')[1] + 1 : 0
      onStep?.(at / blob.size)
      r = null
    }
  } catch (e) { if (e.status) setHalf(id); listed = 0; ids = null; throw e } // quizá sí llegó: antes de repetir se vuelve a mirar
}
// null si no está en Drive
export async function getDrive(id) {
  let f = (await inDrive()).get(id)
  if (!f) { [f] = await search(`trashed=false and appProperties has {key='hub' and value='${id}'}`); if (!f) return null; ids.set(id, f) }
  return (await call(`${G}drive/v3/files/${f.id}?alt=media`)).blob()
}
const patch = (gid, o) => call(`${G}drive/v3/files/${gid}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) })
// a la papelera de Drive, donde se puede recuperar durante 30 días
export async function dropDrive(id) {
  for (const f of await search(`trashed=false and appProperties has {key='hub' and value='${id}'}`)) await patch(f.id, { trashed: true })
  ids?.delete(id)
}
export const oldGone = async (f) => { await patch(f.id, { appProperties: { old: null } }); delete f.appProperties.old }
