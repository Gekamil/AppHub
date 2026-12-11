// Capa de datos de la nueva interfaz.
// Guarda en el mismo formato que la app anterior (tareas, calendarios y roles de la cuenta),
// así siguen funcionando la sincronización con Render/Firestore, el bot de WhatsApp y la IA.
import {
  getUserTasks, saveUserTasks, getUserCalendars, saveUserCalendars,
  syncStateToCloud, loadUserDataFromCloud, subscribeToUserCloudData,
  isGuestUser,
} from '../services/firebase'
import { publishSharedCalendarUpdate } from '../services/sharedCalendarService'

/* ---------- fechas ---------- */
export const pad = (n) => String(n).padStart(2, '0')
export const K = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const FK = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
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
  ty: c.hubType || (c.syncUrl ? 'sub' : c.joinedCode ? 'shared' : 'own'), url: c.syncUrl || '', code: c.shareCode || c.joinedCode || '',
  edit: !!c.canEdit, skip: Array.isArray(c.skipCats) ? c.skipCats : [], synced: c.hubSynced || 0, _src: c,
})
const calToOld = (c) => ({ ...(c._src || {}), id: c.id, name: c.n, color: HUES[c.h]?.[6] || '#3b82f6', hue: c.h, hubType: c.ty, syncUrl: c.ty === 'sub' ? c.url : '', shareCode: c.ty === 'own' ? c.code : c._src?.shareCode || '', joinedCode: c.ty === 'shared' ? c.code : '', canEdit: !!c.edit, skipCats: c.skip || [], hubSynced: c.synced || 0 })

/* ---------- tareas y eventos ---------- */
const parseDur = (t) => {
  if (typeof t.duration === 'number' && t.duration > 0) return t.duration / 60
  const est = String(t.est || ''), h = est.match(/(\d+(?:[.,]\d+)?)\s*h/), m = est.match(/(\d+)\s*m/)
  const v = (h ? parseFloat(h[1].replace(',', '.')) : 0) + (m ? +m[1] / 60 : 0)
  return v > 0 ? v : null
}
const REP_IN = { daily: 'd', weekly: 'w', monthly: 'm' }, REP_OUT = { d: 'daily', w: 'weekly', m: 'monthly' }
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
  if (t.order != null) x.o = t.order
  if (t.hubIcon) x.ico = t.hubIcon
  if (t.hubArea) x.area = t.hubArea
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
    recurrence: REP_OUT[x.rep] || 'none', order: x.o ?? null, effort: o.effort || 'Medium', icon: o.icon || 'task_alt', hubIcon: x.ico || '', hubArea: x.area || '',
  })
  return o
}

/* ---------- preferencias ---------- */
export const DEFAULT_PREFS = () => ({
  hidden: [], navOff: [], areas: [], theme: 'light', accent: 'tinta', look: 2, font: 'Lexend',
  notif: { before: true, mins: '10 min', sound: false, brief: true, late: true }, wa: { brief: true, chat: true, ia: false },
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
  lastSent = {
    tasks: canonTasks(base.items.map(toOld)),
    cals: JSON.stringify(base.cals.map(calToOld)),
    roles: JSON.stringify(base.roles.map(roleToOld)),
    prefs: JSON.stringify(Object.fromEntries(PREF_KEYS.map((k) => [k, base[k]]))),
  }
  return base
}
const canonTasks = (list) => JSON.stringify((list || []).filter((t) => t && t.id != null).map((t) => toOld(fromOld(t))))

/* ---------- guardar y sincronizar ---------- */
let lastSent = { tasks: '', cals: '', roles: '', prefs: '' }, timer = null, pending = null, localDirty = false, suppressUntil = 0
export function resetSync() {
  clearTimeout(timer)
  timer = null
  pending = null
  localDirty = false
  suppressUntil = 0
  lastSent = { tasks: '', cals: '', roles: '', prefs: '' }
}
export function persist(S, user) {
  const tasks = S.items.map(toOld), cals = S.cals.map(calToOld), roles = S.roles.map(roleToOld)
  const prefs = Object.fromEntries(PREF_KEYS.map((k) => [k, S[k]]))
  saveUserTasks(tasks, user)
  saveUserCalendars(cals, user)
  try {
    localStorage.setItem('app_shared_roles', JSON.stringify(roles))
    localStorage.setItem(prefsKey(user), JSON.stringify(prefs))
    if (!isGuestUser(user)) localStorage.setItem('app_global_tasks', JSON.stringify(tasks))
  } catch (e) {}
  if (isGuestUser(user)) return
  localDirty = true
  suppressUntil = Date.now() + 3500
  clearTimeout(timer)
  pending = () => {
    suppressUntil = Date.now() + 3500
    const j = { tasks: canonTasks(tasks), cals: JSON.stringify(cals), roles: JSON.stringify(roles), prefs: JSON.stringify(prefs) }
    const patch = {}
    if (j.tasks !== lastSent.tasks) patch.tasks = tasks
    if (j.cals !== lastSent.cals) patch.calendars = cals
    if (j.roles !== lastSent.roles) patch.roles = roles
    if (j.prefs !== lastSent.prefs) patch.hubPrefs = prefs
    if (Object.keys(patch).length) syncStateToCloud(patch)
    // calendarios compartidos (propios o a los que te uniste): publicar sus eventos para los demás
    S.cals.filter((c) => (c.ty === 'own' || c.ty === 'shared') && c.code).forEach((c) => {
      publishSharedCalendarUpdate(c.code, calToOld(c), tasks.filter((t) => String(t.calendarId) === c.id)).catch(() => {})
    })
    lastSent = j
  }
  timer = setTimeout(flushSync, 700)
}
// envía ya lo pendiente (al cerrar la pestaña o pasar la app a segundo plano no se pierde nada)
// tras estar sin conexión: olvida lo ya enviado y vuelve a subirlo todo
export function resync(S, user) {
  lastSent = { tasks: '', cals: '', roles: '', prefs: '' }
  persist(S, user)
}
export function flushSync() {
  clearTimeout(timer)
  const f = pending
  pending = null
  if (f) f()
}

/* ---------- copia de seguridad (formato antiguo, legible por cualquier versión) ---------- */
export const exportData = (S) => ({ app: 'StudentHub', version: 1, exportedAt: new Date().toISOString(), tasks: S.items.map(toOld), calendars: S.cals.map(calToOld), roles: S.roles.map(roleToOld), prefs: Object.fromEntries(PREF_KEYS.map((k) => [k, S[k]])) })
export function importData(S, d) {
  if (!d || d.app !== 'StudentHub' || !Array.isArray(d.tasks) || !Array.isArray(d.calendars) || !d.calendars.length || !Array.isArray(d.roles) || !d.roles.length) throw new Error('not-a-backup')
  applyRemote(S, { tasks: d.tasks, calendars: d.calendars, roles: d.roles, prefs: d.prefs && typeof d.prefs === 'object' ? d.prefs : undefined })
}

// Cambios que llegan de otro dispositivo (o del bot de WhatsApp)
export function watchCloud(user, onRemote) {
  if (isGuestUser(user)) return () => {}
  let alive = true, initialDone = false
  const apply = (data, isInitial = false) => {
    if (!alive || !data) return
    if ((isInitial && localDirty) || pending !== null || Date.now() < suppressUntil) return
    const patch = {}
    if (Array.isArray(data.tasks)) { const j = canonTasks(data.tasks); if (j !== lastSent.tasks) { lastSent.tasks = j; patch.tasks = data.tasks } }
    if (Array.isArray(data.calendars) && data.calendars.length) { const j = JSON.stringify(data.calendars.map(calFromOld).map(calToOld)); if (j !== lastSent.cals) { lastSent.cals = j; patch.calendars = data.calendars } }
    const roles = data.roles || data.categories
    if (Array.isArray(roles) && roles.length) { const j = JSON.stringify(roles.map(roleFromOld).map(roleToOld)); if (j !== lastSent.roles) { lastSent.roles = j; patch.roles = roles } }
    if (data.hubPrefs && typeof data.hubPrefs === 'object') {
      const j = JSON.stringify(data.hubPrefs)
      if (j !== lastSent.prefs) {
        lastSent.prefs = j
        patch.prefs = migrateLook(data.hubPrefs)
        try { localStorage.setItem(prefsKey(user), j) } catch (e) {}
      }
    }
    if (Object.keys(patch).length) onRemote(patch)
  }
  loadUserDataFromCloud().then((d) => { apply(d, !initialDone); initialDone = true }).catch(() => { initialDone = true })
  const unsub = subscribeToUserCloudData(user, (d) => apply(d, false))
  return () => { alive = false; try { typeof unsub === 'function' && unsub() } catch (e) {} }
}

// Convierte un parche remoto al modelo de la interfaz
export function applyRemote(S, patch) {
  if (patch.roles) S.roles = patch.roles.map(roleFromOld)
  if (patch.calendars) S.cals = patch.calendars.map(calFromOld)
  if (patch.tasks) S.items = patch.tasks.filter((t) => t && t.id != null).map((t) => fromOld(t, S.roles[0]?.id))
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
  // si no cabe, se van quitando las más antiguas (la nueva siempre se queda)
  while (l.length) { try { localStorage.setItem(bkKey(user), JSON.stringify(l)); return } catch (e) { if (l.length === 1) return; l.pop() } }
}
