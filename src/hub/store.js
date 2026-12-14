// Capa de datos de la nueva interfaz.
// Guarda en el mismo formato que la app anterior (tareas, calendarios y roles de la cuenta),
// así siguen funcionando la sincronización con Render/Firestore, el bot de WhatsApp y la IA.
import {
  getUserTasks, saveUserTasks, getUserCalendars, saveUserCalendars, saveUserRoles,
  isGuestUser, hasCloudSession, updateCloudAccount, updateCloudDoc, watchCloudAccount, reconnectCloud,
} from '../services/firebase'
import { flatten, unflatten, stamp, merge, stable } from './merge'
import { pad, K, FK } from './dates'
import { put } from './pack'
import { areaOfCal, notesFlat, flatNotes, readNotes, splitMeta, takeNotes } from './shared'
import { shareFiles } from './files'

/* ---------- fechas ---------- */
export { pad, K, FK }
export const fmt = (h) => { const H = Math.floor(h), M = Math.round((h - H) * 60); return M === 60 ? pad(H + 1) + ':00' : pad(H) + ':' + pad(M) }
const parseHM = (s) => { const m = String(s || '').match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] + +m[2] / 60 : null }
export const uid = () => Date.now() + Math.floor(Math.random() * 1e6)
export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/* ---------- colores ---------- */
// [sólido claro, fondo claro, texto claro, sólido oscuro, fondo oscuro, texto oscuro, hex guardado]
export const HUES = {
  blue: ['#3d6ae0', '#dbe5ff', '#163a86', '#9fb8ff', '#1f2f52', '#d9e4ff', '#3b82f6'],
  orange: ['#c46a00', '#ffe2bf', '#6e3b00', '#ffb46a', '#45300f', '#ffe2bf', '#f97316'],
  purple: ['#9a4fc0', '#f2d9ff', '#57217d', '#dcabff', '#38224b', '#f2d9ff', '#a855f7'],
  green: ['#24905a', '#cdefdc', '#0c5533', '#80d6a6', '#14382a', '#cdefdc', '#10b981'],
  pink: ['#c2185b', '#ffd9e4', '#6b0f33', '#ff9ec0', '#47182a', '#ffd9e4', '#f43f5e'],
  teal: ['#00838f', '#c8f0f2', '#004d54', '#78d4da', '#11383c', '#c8f0f2', '#06b6d4'],
  red: ['#d14343', '#ffdcd8', '#7a1c1c', '#ff9b92', '#47201e', '#ffdcd8', '#ef4444'],
  yellow: ['#a87900', '#fff0c2', '#5c4200', '#efc54a', '#3b3115', '#fff0c2', '#eab308'],
}
export const HUE_KEYS = Object.keys(HUES)
const hexToHue = (hex) => {
  const m = String(hex || '').match(/^#?([0-9a-f]{6})$/i)
  if (!m) return 'blue'
  const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn
  if (d < 0.08) return 'blue'
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (h * 60 + 360) % 360
  if (h < 15 || h >= 345) return 'red'
  if (h < 40) return 'orange'
  if (h < 65) return 'yellow'
  if (h < 170) return 'green'
  if (h < 200) return 'teal'
  if (h < 255) return 'blue'
  if (h < 300) return 'purple'
  return 'pink'
}
// identificador seguro para variables CSS (los ids antiguos tienen espacios o &)
export const rk = (id) => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0; return 'k' + (h >>> 0).toString(36) }

/* ---------- roles ---------- */
const ROLE_NAMES = { University: 'Universidad', Projects: 'Proyectos', Personal: 'Personal', 'Health & Gym': 'Salud y gym' }
const ROLE_SHORT = { University: 'Uni', Projects: 'Proyectos', Personal: 'Personal', 'Health & Gym': 'Gym' }
const ROLE_KW = {
  University: 'examen, clase, redes, práctica, repasar, estudiar, apuntes, tfg, tutoría, universidad',
  Projects: 'proyecto, portfolio, web, equipo, reunión, trabajo',
  Personal: 'leer, comprar, cena, médico, correo, cita',
  'Health & Gym': 'gym, gimnasio, pádel, padel, correr, piernas, espalda, entrenar, deporte',
}
const DEFAULT_OLD_ROLES = [
  { id: 'University', name: 'University', color: '#3b82f6' }, { id: 'Projects', name: 'Projects', color: '#f97316' },
  { id: 'Personal', name: 'Personal', color: '#a855f7' }, { id: 'Health & Gym', name: 'Health & Gym', color: '#10b981' },
]
const roleFromOld = (r) => ({
  id: String(r.id), n: r.label || ROLE_NAMES[r.name] || r.name || String(r.id), s: r.short || ROLE_SHORT[r.id] || String(r.label || r.name || r.id).slice(0, 12),
  h: HUES[r.hue] ? r.hue : hexToHue(r.color), kw: r.keywords ?? ROLE_KW[r.id] ?? norm(r.name || ''), _src: r,
})
const roleToOld = (r) => ({ ...(r._src || {}), id: r.id, name: r._src?.name || r.n, label: r.n, short: r.s, color: HUES[r.h]?.[6] || '#3b82f6', hue: r.h, keywords: r.kw })

/* ---------- calendarios ---------- */
const calFromOld = (c) => ({
  id: String(c.id), n: c.name || 'Calendario', h: HUES[c.hue] ? c.hue : hexToHue(c.color),
  ty: c.hubType || (c.syncUrl ? 'sub' : c.joinedCode ? 'shared' : 'own'), url: c.syncUrl || '', code: /^HUB-CAL-/.test(c.shareCode || '') ? c.shareCode : c.joinedCode || '', // los códigos con otro formato nunca llegaron a la nube
  edit: !!c.canEdit, skip: Array.isArray(c.skipCats) ? c.skipCats : [], synced: c.hubSynced || 0, role: c.oneRole || '', _src: c,
})
const calToOld = (c) => ({ ...(c._src || {}), id: c.id, name: c.n, color: HUES[c.h]?.[6] || '#3b82f6', hue: c.h, hubType: c.ty, syncUrl: c.ty === 'sub' ? c.url : '', shareCode: c.ty === 'own' ? c.code : c._src?.shareCode || '', joinedCode: c.ty === 'shared' ? c.code : '', canEdit: !!c.edit, skipCats: c.skip || [], hubSynced: c.synced || 0, oneRole: c.role || '' })

/* ---------- tareas y eventos ---------- */
const parseDur = (t) => {
  if (typeof t.duration === 'number' && t.duration > 0) return t.duration / 60
  const est = String(t.est || ''), h = est.match(/(\d+(?:[.,]\d+)?)\s*h/), m = est.match(/(\d+)\s*m/)
  const v = (h ? parseFloat(h[1].replace(',', '.')) : 0) + (m ? +m[1] / 60 : 0)
  return v > 0 ? v : null
}
const REP_IN = { daily: 'd', weekly: 'w', monthly: 'm', yearly: 'y' }, REP_OUT = { d: 'daily', w: 'weekly', m: 'monthly', y: 'yearly' }
export const fromOld = (t, fallbackRole) => {
  const s = t.isAllDay ? null : parseHM(t.time), end = parseHM(t.endTime), dur = parseDur(t)
  const ty = t.kind === 'task' ? 'task' : t.kind === 'event' ? 'ev' : (t.isExternalSync || t.isAllDay || t.endTime || t.type === 'event') ? 'ev' : 'task'
  const desc = t.notes ?? (t.description && !/^Programado para/i.test(t.description) ? t.description : '')
  const x = {
    id: t.id, day: String(t.date || '').slice(0, 10) || K(new Date()), t: t.title || 'Sin título', sub: t.location || '', r: String(t.context || t.roleId || fallbackRole || ''),
    ty, cal: String(t.calendarId || 'cal-default'), done: !!t.completed || t.status === 'done', prog: t.status === 'in_progress' ? 1 : 0, _src: t,
  }
  if (s != null && Number.isFinite(s) && s >= 0 && s < 24) {
    x.s = s
    const fallbackEnd = Math.min(24, s + (dur || 1))
    x.e = end != null && Number.isFinite(end) && end > s ? Math.min(24, end) : fallbackEnd
  } else x.dur = dur || 0.5
  if (desc) x.notes = desc
  if (t.link || t.url) x.link = t.link || t.url
  if (t.priority === 'high' || t.important) x.imp = true
  if (t.alarmBefore) x.alarm = t.alarmBefore
  if (REP_IN[t.recurrence]) x.rep = REP_IN[t.recurrence]
  if (x.rep && t.hubSer) { x.ser = t.hubSer; if (t.hubUntil) x.until = t.hubUntil; if (t.hubDays?.length) x.wd = t.hubDays }
  if (t.order != null) x.o = t.order
  if (t.hubIcon) x.ico = t.hubIcon
  if (t.hubArea) x.area = t.hubArea
  if (t.hubExam) x.exam = t.hubExam
  return x
}
export const toOld = (x) => {
  const dur = x.s != null ? x.e - x.s : x.dur || 0.5, mins = Math.max(5, Math.round(dur * 60))
  const o = { ...(x._src || {}) }
  Object.assign(o, {
    id: x.id, title: x.t, date: x.day, time: x.s != null ? fmt(x.s) : '', endTime: x.s != null ? fmt(x.e) : '', duration: mins,
    est: mins >= 60 && mins % 60 === 0 ? `${mins / 60}h` : mins > 60 ? `${Math.floor(mins / 60)}h${mins % 60}m` : `${mins}m`,
    isAllDay: x.ty === 'ev' && x.s == null, kind: x.ty === 'task' ? 'task' : 'event', context: x.r, calendarId: x.cal,
    completed: !!x.done, status: x.done ? 'done' : x.prog ? 'in_progress' : 'todo', description: x.notes || '', notes: x.notes || '',
    location: x.sub || '', link: x.link || '', priority: x.imp ? 'high' : 'normal', alarmBefore: x.alarm || '', alarmEnabled: !!x.alarm && x.alarm !== 'No',
    recurrence: REP_OUT[x.rep] || 'none', order: x.o ?? null, effort: o.effort || 'Medium', icon: o.icon || 'task_alt', hubIcon: x.ico || '', hubArea: x.area || '', hubExam: x.exam || '',
    hubSer: (x.rep && x.ser) || '', hubUntil: (x.ser && x.until) || '', hubDays: (x.ser && x.wd) || [],
  })
  return o
}

/* ---------- preferencias ---------- */
export const DEFAULT_PREFS = () => ({
  hidden: [], navOff: [], areas: [], theme: 'light', accent: 'tinta', look: 2, font: 'Lexend',
  notif: { before: true, mins: '10 min', sound: false, brief: true, late: true }, wa: { brief: true, chat: true, ia: false },
  exams: [], chat: [], mem: [], rout: [], rules: [], duet: { h: 8, every: 4, pause: '', last: 0, said: [] }, hubAt: 0,
  topics: [], interest: {}, rated: {}, saved: [], read: [], hiddenNews: [], coachHub: false,
})
const PREF_KEYS = Object.keys(DEFAULT_PREFS())
// look 2 (dic 2026): el violeta dejó de ser el color por defecto; quien lo tenía sin elegirlo pasa a tinta
const migrateLook = (p) => (p && p.look !== 2 ? { ...p, accent: !p.accent || p.accent === 'violeta' ? 'tinta' : p.accent, look: 2 } : p)
const prefsKey = (user) => `hub_prefs_${isGuestUser(user) ? 'guest' : user.uid}`
const readRoles = () => { try { const r = JSON.parse(localStorage.getItem('app_shared_roles') || 'null'); if (Array.isArray(r) && r.length) return r } catch (e) {} return DEFAULT_OLD_ROLES }

export function loadState(user) {
  const roles = readRoles().map(roleFromOld)
  const first = roles[0]?.id
  const cals = getUserCalendars(user).map(calFromOld)
  let prefs = {}
  try { prefs = migrateLook(JSON.parse(localStorage.getItem(prefsKey(user)) || '{}')) } catch (e) {}
  const base = {
    items: getUserTasks(user).filter((t) => t && t.id != null).map((t) => fromOld(t, first)),
    roles, cals,
    ...DEFAULT_PREFS(), ...prefs,
  }
  const calIds = new Set(cals.map((c) => String(c.id)))
  base.hidden = Array.isArray(base.hidden) ? [...new Set(base.hidden.map(String))].filter((id) => calIds.has(id)) : []
  track(base, user)
  if (!isGuestUser(user)) saveLocal(base, user) // quita de la cuenta lo repetido por versiones anteriores
  return base
}
const canonTasks = (list) => JSON.stringify((list || []).filter((t) => t && t.id != null).map((t) => toOld(fromOld(t))))

/* ---------- guardar y sincronizar ---------- */
// `flat` es la foto de lo último guardado aquí y `meta` la hora de cada cambio: con eso se fusiona con la nube (ver merge.js)
let flat = new Map(), meta = {}, who = null, timer = null, busy = false, version = 0, onRemote = null, onState = null, live = false, refused = 0, relisten = null, woke = 0, unsent = false, sentAt = 0
const metaKey = (user) => `hub_meta_${isGuestUser(user) ? 'guest' : user.uid}`
const prefsOf = (S) => Object.fromEntries(PREF_KEYS.map((k) => [k, S[k]]))
const flatOf = (S) => flatten({ tasks: S.items.map(toOld), calendars: S.cals.map(calToOld), roles: S.roles.map(roleToOld), prefs: prefsOf(S) })
const parseMeta = (v) => { try { return (typeof v === 'string' ? JSON.parse(v) : v) || {} } catch (e) { return {} } }
const saveMeta = () => put(metaKey(who), JSON.stringify(meta))
function track(S, user) { who = user; flat = flatOf(S); meta = parseMeta(localStorage.getItem(metaKey(user))) }
// ¿queda algo de aquí sin subir? y hora de la última vez que la nube confirmó que está todo
export const syncInfo = () => ({ unsent, at: sentAt })
export function resetSync() { unsent = false; sentAt = 0; clearTimeout(timer); timer = null; live = false; version++ }

let noRoom = false
function saveLocal(S, user) {
  const was = noRoom
  noRoom = false
  // cada cosa por su lado: que una no quepa no impide guardar las demás
  for (const save of [() => saveUserTasks(S.items.map(toOld), user), () => saveUserCalendars(S.cals.map(calToOld), user), () => saveUserRoles(S.roles.map(roleToOld), user), () => put(prefsKey(user), JSON.stringify(prefsOf(S))), saveMeta]) try { save() } catch (e) { noRoom = true }
  if (noRoom !== was) onState?.(noRoom ? 'disk' : 'ok')
}
export function persist(S, user) {
  const next = flatOf(S)
  meta = stamp(flat, next, meta)
  flat = next
  version++
  saveLocal(S, user)
  if (isGuestUser(user)) return
  unsent = true
  S.cals.filter((c) => c.ty !== 'sub' && c.code).forEach((c) => { clearTimeout(sharedT[c.code]); sharedT[c.code] = setTimeout(() => { publishShared(S, c); const a = areaOfCal(S.areas, c); if (a) shareFiles(c.code, [...(a.notes || []), ...(a.notes || []).flatMap((n) => n.items || [])].flatMap((n) => n.files || []), user) }, 900) })
  schedule()
}
const schedule = (ms = 700) => { if (!live) return; clearTimeout(timer); timer = setTimeout(push, ms) }
// la nube, en el mismo formato que lo de aquí
function cloudFlat(d) {
  const fb = [...flat].find(([k]) => k.startsWith('r:'))?.[1].id
  const roles = d.roles?.length ? d.roles : d.categories || []
  return flatten({ tasks: (d.tasks || []).filter((t) => t && t.id != null).map((t) => toOld(fromOld(t, fb))), calendars: (d.calendars || []).map((c) => calToOld(calFromOld(c))), roles: roles.map((r) => roleToOld(roleFromOld(r))), prefs: migrateLook(d.hubPrefs) || {} })
}
// Firestore rechaza a veces una petición suelta: se insiste, y solo se pide volver a entrar si no deja de pasar
const refuse = () => { if (++refused > 3) onState?.('login') }
const limit = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('timeout')), ms) })]).finally(() => clearTimeout(t)) }
// Lo de la nube; si una versión anterior de la app ha escrito también a su manera, se junta con lo comprimido
function cloudOf(d) {
  const f = cloudFlat(d), m = parseMeta(d.meta)
  if (!d.legacy) return [f, m]
  const r = merge(f, m, cloudFlat(d.legacy), parseMeta(d.legacy.meta))
  return [r.flat, r.meta]
}
async function push() {
  timer = null
  if (!live || busy) { if (busy) schedule(); return }
  busy = true
  const v = version
  let r = null
  try {
    // con límite: un envío cortado al suspender el móvil no debe bloquear los siguientes (si llega tarde, se fusiona igual)
    await limit(updateCloudAccount(who, (d) => {
      r = merge(flat, meta, ...cloudOf(d))
      if (!r.toRemote) return null
      const o = unflatten(r.flat)
      return { tasks: o.tasks, calendars: o.calendars, roles: o.roles, hubPrefs: o.prefs, meta: JSON.stringify(r.meta) }
    }), 20000)
    busy = false
    refused = 0
    if (v === version) { unsent = false; sentAt = Date.now(); receive(r.flat, r.meta, false) }
    else schedule()
    relisten?.()
    onState?.(noRoom ? 'disk' : 'ok')
  } catch (e) {
    busy = false
    if (e?.code === 'permission-denied') { refuse(); return schedule(10000) }
    if (e?.code === 'invalid-argument') return onState?.('full')
    schedule(e?.message === 'timeout' ? 1000 : 30000)
  }
}
function receive(rf, rm, echo = true) {
  if (!live) return
  const r = merge(flat, meta, rf, rm)
  meta = r.meta
  if (r.toLocal) { const o = unflatten(r.flat); flat = flatOf(onRemote({ tasks: o.tasks, calendars: o.calendars, roles: o.roles, prefs: o.prefs, live: true })); version++ }
  try { saveMeta() } catch (e) {}
  if (r.toRemote && echo) schedule()
}
// al volver la red, al volver a la app o tras suspender el equipo
export function resync() {
  if (!live || Date.now() - woke < 10000) return
  woke = Date.now()
  busy = false // lo que se quedara a medias al suspender no se espera: se envía otra vez (la fusión evita duplicados)
  reconnectCloud().then(() => { relisten?.(); schedule(0) })
}
// foto de todo por piezas y vuelta atrás de unos cambios concretos: lo que se haya tocado después no se deshace
export const photo = flatOf
export const diff = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => !/^l:(chat|mem|rout)/.test(k) && stable(a.get(k)) !== stable(b.get(k))).map((k) => [k, a.get(k), b.get(k)])
export function revert(S, changes) {
  const cur = flatOf(S)
  let n = 0
  for (const [k, was, now] of changes) if (stable(cur.get(k)) === stable(now)) { if (was === undefined) cur.delete(k); else cur.set(k, was); n++ }
  if (n) applyRemote(S, { ...unflatten(cur), live: true })
  return n
}
export function flushSync() { if (timer) { clearTimeout(timer); push() } }

// Cambios que llegan de otros dispositivos. onPatch aplica el cambio y devuelve el estado; onSync avisa: 'ok', 'login' o 'full'
export function watchCloud(user, onPatch, onSync) {
  if (isGuestUser(user)) return () => {}
  let stop = () => {}, alive = true, retry = null, fails = 0
  onState = onSync
  onRemote = (patch) => { const S = onPatch(patch); saveLocal(S, user); return S }
  hasCloudSession(user).then((ok) => {
    if (!alive) return
    if (!ok) return onSync('login')
    live = true
    // un error apaga la escucha para siempre: hay que abrir otra
    const listen = () => {
      clearTimeout(retry); retry = null; stop()
      stop = watchCloudAccount(user, (d) => { if (fails) { fails = refused = 0; schedule() } receive(...cloudOf(d)) }, (e) => {
        if (e?.code === 'permission-denied') refuse()
        retry = setTimeout(listen, Math.min(60000, 2000 * 2 ** fails++))
      })
    }
    relisten = () => { if (retry) listen() }
    listen()
    schedule()
  })
  return () => { alive = false; live = false; clearTimeout(retry); stop(); onRemote = onState = relisten = null; refused = 0 }
}

/* ---------- calendarios compartidos: todos los que tienen el código pueden editar ---------- */
const sharedT = {}
const sharedFlat = (S, c) => new Map(S.items.filter((x) => String(x.cal) === c.id).map((x) => ['t:' + x.id, { ...toOld(x), calendarId: c.code }]))
const remoteFlat = (d) => new Map((d?.events || []).filter((t) => t && t.id != null).map((t) => ['t:' + t.id, { ...toOld(fromOld(t)), calendarId: d.shareCode }]))
function sharedMerge(S, c, d) {
  const a = areaOfCal(S.areas, c), lf = new Map([...sharedFlat(S, c), ...notesFlat(a, a?.notes)]), rf = new Map([...remoteFlat(d), ...notesFlat(a, readNotes(d))]), lm = {}, rm = parseMeta(d?.meta)
  for (const k of [...lf.keys(), ...rf.keys()]) if (meta[k]) lm[k] = meta[k]
  return merge(lf, lm, rf, a ? rm : splitMeta(rm)[0])
}
export const publishShared = (S, c) => updateCloudDoc(c.code, (d) => {
  if (!S.cals.some((z) => z.code === c.code)) return null
  const r = sharedMerge(S, c, d)
  const a = areaOfCal(S.areas, c)
  if (d && !r.toRemote && !(a && !d.area)) return null
  const { hubSynced, ...cal } = calToOld(c)
  return { shareCode: c.code, calendar: d?.calendar || cal, events: [...r.flat].filter(([k]) => k.startsWith('t:')).map(([, v]) => v), ...(a ? { area: { id: a.id, n: a.n }, notes: JSON.stringify(flatNotes(r.flat)) } : {}), meta: JSON.stringify(a ? r.meta : { ...splitMeta(parseMeta(d?.meta))[1], ...r.meta }), updatedAt: Date.now() }
}).catch(() => {})
// devuelve true si ha cambiado algo aquí
export function receiveShared(S, c, d) {
  const r = sharedMerge(S, c, d)
  if (!r.toLocal) return false
  const fb = S.roles[0]?.id
  S.items = S.items.filter((x) => String(x.cal) !== c.id).concat([...r.flat].filter(([k]) => k.startsWith('t:')).map(([, t]) => ({ ...fromOld({ ...t, calendarId: c.id }, fb), cal: c.id })))
  const a = areaOfCal(S.areas, c)
  if (a) a.notes = takeNotes(a.notes, flatNotes(r.flat))
  flat = flatOf(S) // lo recibido conserva su hora: no es un cambio de aquí
  Object.assign(meta, r.meta)
  return true
}

/* ---------- copia de seguridad (formato antiguo, legible por cualquier versión) ---------- */
export const exportData = (S) => ({ app: 'StudentHub', version: 1, exportedAt: new Date().toISOString(), tasks: S.items.map(toOld), calendars: S.cals.map(calToOld), roles: S.roles.map(roleToOld), prefs: Object.fromEntries(PREF_KEYS.map((k) => [k, S[k]])) })
export function importData(S, d) {
  if (!d || d.app !== 'StudentHub' || !Array.isArray(d.tasks) || !Array.isArray(d.calendars) || !d.calendars.length || !Array.isArray(d.roles) || !d.roles.length) throw new Error('not-a-backup')
  applyRemote(S, { tasks: d.tasks, calendars: d.calendars, roles: d.roles, prefs: d.prefs && typeof d.prefs === 'object' ? d.prefs : undefined })
}

// Convierte un parche remoto al modelo de la interfaz
export function applyRemote(S, patch) {
  if (patch.roles) S.roles = patch.roles.map(roleFromOld)
  const had = new Map(S.cals.map((c) => [c.id, c.synced]))
  if (patch.calendars) S.cals = patch.calendars.map(calFromOld).map((c) => ({ ...c, synced: c.synced || had.get(c.id) || 0 }))
  const subs = new Set(S.cals.filter((c) => c.ty === 'sub').map((c) => c.id)), kept = patch.live ? S.items.filter((x) => subs.has(String(x.cal))) : []
  if (patch.tasks) S.items = patch.tasks.filter((t) => t && t.id != null).map((t) => fromOld(t, S.roles[0]?.id)).concat(kept)
  if (patch.prefs) PREF_KEYS.forEach((k) => { if (patch.prefs[k] !== undefined) S[k] = patch.prefs[k] })
  const calIds = new Set(S.cals.map((c) => String(c.id)))
  S.hidden = Array.isArray(S.hidden) ? [...new Set(S.hidden.map(String))].filter((id) => calIds.has(id)) : []
}

export { calToOld, calFromOld }

/* ---------- copias automáticas en este dispositivo ---------- */
// Se guardan antes de cualquier cosa que sustituya tus datos (abrir la app, cambios de otro dispositivo, restaurar).
// Sin los eventos de calendarios suscritos: se vuelven a descargar solos y ocupan mucho.
const bkKey = (user) => `hub_autobackups_${isGuestUser(user) ? 'guest' : user.uid}`
export const listBackups = (user) => { try { const l = JSON.parse(localStorage.getItem(bkKey(user)) || '[]'); return Array.isArray(l) ? l : [] } catch (e) { return [] } }
export function autoBackup(S, user, why) {
  const subs = new Set(S.cals.filter((c) => c.ty === 'sub').map((c) => c.id))
  const own = S.items.filter((x) => !subs.has(String(x.cal)))
  if (!own.length) return
  const data = { ...exportData(S), tasks: own.map(toOld) }, sig = rk(canonTasks(data.tasks))
  let l = listBackups(user)
  if (l[0]?.sig === sig) return
  l = [{ at: Date.now(), why, n: own.length, sig, data }, ...l].slice(0, 8)
  while (l.length > 1 && JSON.stringify(l).length > 8e5) l.pop() // que las copias no dejen sin sitio a tus datos
  // si no cabe, se van quitando las más antiguas (la nueva siempre se queda)
  while (l.length) { try { localStorage.setItem(bkKey(user), JSON.stringify(l)); return } catch (e) { if (l.length === 1) return; l.pop() } }
}
