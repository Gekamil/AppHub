// Fusión entre dispositivos: cada cosa (tarea, calendario, rol, apunte, nota…) lleva la hora de su último cambio
// y gana el cambio más reciente de cada una. Nunca se borra nada sin una marca de borrado explícita.

// JSON con las claves ordenadas: Firestore devuelve los campos en otro orden
export const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((z) => [z, x[z]])) : x))
const AREA_LISTS = { notes: 'n', grades: 'g' }
const PREF_LISTS = ['exams', 'chat', 'mem', 'rout']

export function flatten({ tasks = [], calendars = [], roles = [], prefs = {} }) {
  const f = new Map()
  const subs = new Set(calendars.filter((c) => c?.hubType === 'sub' || c?.syncUrl).map((c) => String(c.id)))
  // los eventos de calendarios suscritos no se suben: cada dispositivo los descarga de su enlace
  for (const t of tasks || []) if (t && t.id != null && !subs.has(String(t.calendarId))) f.set('t:' + t.id, t)
  for (const c of calendars || []) if (c && c.id != null) { const { hubSynced, ...rest } = c; f.set('c:' + c.id, rest) }
  for (const r of roles || []) if (r && r.id != null) f.set('r:' + r.id, r)
  // copia: los apuntes, notas y ajustes se editan sobre el mismo objeto; sin copiar, la foto anterior cambiaría con ellos y el cambio no se vería
  for (const [k, v] of Object.entries(JSON.parse(JSON.stringify(prefs || {})))) {
    if (v === undefined) continue
    if (k === 'areas') {
      for (const a of v || []) {
        const { notes, grades, ...rest } = a
        f.set('a:' + a.id, rest)
        for (const [l, p] of Object.entries(AREA_LISTS)) for (const x of a[l] || []) f.set(`${p}:${a.id}/${x.id}`, x)
      }
    } else if (PREF_LISTS.includes(k)) for (const x of v || []) f.set(`l:${k}/${x.id}`, x)
    else f.set('p:' + k, v)
  }
  return f
}

export function unflatten(f) {
  const out = { tasks: [], calendars: [], roles: [], prefs: { areas: [] } }, areas = new Map()
  const pick = (p) => [...f].filter(([k]) => k.startsWith(p + ':'))
  out.tasks = pick('t').map(([, v]) => v)
  out.calendars = pick('c').map(([, v]) => v)
  out.roles = pick('r').map(([, v]) => v)
  for (const [, v] of pick('a')) { const a = { ...v }; areas.set(String(a.id), a); out.prefs.areas.push(a) }
  for (const [l, p] of Object.entries(AREA_LISTS)) for (const [k, v] of pick(p)) {
    const a = areas.get(k.slice(2, k.indexOf('/')))
    if (a) (a[l] = a[l] || []).push(v)
  }
  for (const k of PREF_LISTS) out.prefs[k] = []
  for (const [k, v] of pick('l')) out.prefs[k.slice(2, k.indexOf('/'))]?.push(v)
  for (const [k, v] of pick('p')) out.prefs[k.slice(2)] = v
  return out
}

// Lo de un calendario suscrito no se sube y se sustituye al descargar su enlace: lo que apuntes tú ahí se pasa a un calendario propio.
// Lo del enlace lleva la marca ics; lo anterior a esa marca se reconoce por su id, que es la hora a la que se creó
export function rescue(S) {
  const subs = new Map(S.cals.filter((c) => c.ty === 'sub' && c.synced).map((c) => [String(c.id), c]))
  const mine = S.items.filter((x) => { const c = subs.get(String(x.cal)); return c && !x._src?.ics && !x._src?.isExternalSync && (x.ty === 'task' || !!x.alarm || !!x.area || !!x.ico || +x.id > c.synced + 1e6) })
  if (!mine.length) return 0
  let to = S.cals.find((c) => c.ty === 'own')
  if (!to) S.cals.push(to = { id: 'cal-default', n: 'Personal', h: 'blue', ty: 'own', url: '', code: '', edit: false, skip: [], synced: 0 })
  for (const x of mine) x.cal = to.id
  return mine.length
}

// anota la hora de lo que ha cambiado o desaparecido desde la última vez
export function stamp(prev, next, meta, now = Date.now()) {
  const m = { ...meta }
  for (const [k, v] of next) if (!prev.has(k) || stable(prev.get(k)) !== stable(v)) m[k] = Math.max(now, (m[k] || 0) + 1)
  for (const k of prev.keys()) if (!next.has(k)) m[k] = Math.max(now, (m[k] || 0) + 1)
  return m
}

const KEEP_DELETED = 365 * 864e5
export function merge(local, lm, remote, rm, now = Date.now()) {
  const flat = new Map(), meta = {}
  let toLocal = false, toRemote = false
  for (const k of new Set([...local.keys(), ...remote.keys(), ...Object.keys(lm), ...Object.keys(rm)])) {
    const a = lm[k] || 0, b = rm[k] || 0, hasL = local.has(k), hasR = remote.has(k)
    // a la misma hora manda la nube; si en la nube falta sin marca de borrado más nueva, se conserva lo de aquí
    const useLocal = a > b || (a === b && hasL && !hasR)
    const has = useLocal ? hasL : hasR, v = useLocal ? local.get(k) : remote.get(k), ts = Math.max(a, b)
    if (has) flat.set(k, v)
    if (ts && (has || now - ts < (k.startsWith('l:chat/') ? KEEP_DELETED / 12 : KEEP_DELETED))) meta[k] = ts
    if (has !== hasL || (has && stable(v) !== stable(local.get(k)))) toLocal = true
    if (has !== hasR || (has && stable(v) !== stable(remote.get(k)))) toRemote = true
    if (a > b) toRemote = true
  }
  return { flat, meta, toLocal, toRemote }
}
