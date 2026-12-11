// Núcleo común de las 4 propuestas: lee tus datos de este navegador (solo lectura) y da utilidades de fechas, colores y acciones.
export const pad = (n) => String(n).padStart(2, '0')
export const K = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const FK = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
export const addD = (k, n) => { const d = FK(k); d.setDate(d.getDate() + n); return K(d) }
export const TK = K(new Date())
export const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
export const DSH = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
export const fmt = (h) => { const H = Math.floor(h), M = Math.round((h - H) * 60); return M === 60 ? pad(H + 1) + ':00' : pad(H) + ':' + pad(M) }
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
export const nowH = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60 }
export const durL = (h) => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h` }

// [color sólido, fondo suave, texto sobre el fondo]
const HUES = {
  blue: ['#3d6ae0', '#dfe8ff', '#163a86'], orange: ['#c46a00', '#ffe6c9', '#6e3b00'], purple: ['#9a4fc0', '#f3e0ff', '#57217d'],
  green: ['#24905a', '#d4f1e0', '#0c5533'], pink: ['#c2185b', '#ffdfe8', '#6b0f33'], teal: ['#00838f', '#cff1f3', '#004d54'],
  red: ['#d14343', '#ffe0dc', '#7a1c1c'], yellow: ['#a87900', '#fff1c7', '#5c4200'],
}
const hexToHue = (hex) => {
  const m = String(hex || '').match(/^#?([0-9a-f]{6})$/i); if (!m) return 'blue'
  const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 0.08) return 'blue'
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360
  return h < 15 || h >= 345 ? 'red' : h < 40 ? 'orange' : h < 65 ? 'yellow' : h < 170 ? 'green' : h < 200 ? 'teal' : h < 255 ? 'blue' : h < 300 ? 'purple' : 'pink'
}
const hue = (o) => (HUES[o?.hue] ? o.hue : hexToHue(o?.color))
const ROLE_NAMES = { University: 'Universidad', Projects: 'Proyectos', Personal: 'Personal', 'Health & Gym': 'Salud y gym' }
const ACCENTS = { tinta: '#18181b', violeta: '#5b45d6', azul: '#2f5bd3', verde: '#1f7a55', rosa: '#b0306a' }

/* ---------- datos ---------- */
const ls = (k) => { try { return JSON.parse(localStorage.getItem(k)) } catch (e) { return null } }
const parseHM = (s) => { const m = String(s || '').match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] + +m[2] / 60 : null }
function fromOld(t) {
  const s = t.isAllDay ? null : parseHM(t.time), end = parseHM(t.endTime)
  const ty = t.kind === 'task' ? 'task' : t.kind === 'event' ? 'ev' : (t.isExternalSync || t.isAllDay || t.endTime) ? 'ev' : 'task'
  const x = { id: String(t.id), day: String(t.date || '').slice(0, 10) || TK, t: t.title || 'Sin título', sub: t.location || '', r: String(t.context || t.roleId || ''), ty, cal: String(t.calendarId || 'cal-default'), done: !!t.completed || t.status === 'done', notes: t.notes ?? '', area: t.hubArea || '', rep: { daily: 'd', weekly: 'w', monthly: 'm' }[t.recurrence] || '' }
  const dur = typeof t.duration === 'number' && t.duration > 0 ? t.duration / 60 : 0.5
  if (s != null && s >= 0 && s < 24) { x.s = s; x.e = end != null && end > s ? Math.min(24, end) : Math.min(24, s + (dur || 1)) } else x.dur = dur
  return x
}
function demo() {
  const k = TK, T = (o) => ({ id: String(Math.random()), day: k, cal: 'cal-default', done: false, notes: '', area: '', rep: '', sub: '', ...o })
  return [
    T({ t: 'Programación Segura', ty: 'ev', r: 'University', s: 8.75, e: 10.75, sub: 'Laboratorio LCC' }),
    T({ t: 'Probabilidad y Estadística', ty: 'ev', r: 'University', s: 10.75, e: 12.75, sub: 'Aula 3.0.7' }),
    T({ t: 'Comer con Lucía', ty: 'ev', r: 'Personal', s: 14, e: 15 }),
    T({ t: 'Gimnasio', ty: 'ev', r: 'Health & Gym', s: 19, e: 20.5 }),
    T({ t: 'Repasar tema 4', ty: 'task', r: 'University', dur: 1 }),
    T({ t: 'Enviar portfolio', ty: 'task', r: 'Projects', dur: 0.5 }),
    T({ t: 'Comprar fruta', ty: 'task', r: 'Personal', dur: 0.25, done: true }),
    T({ day: addD(k, 1), t: 'Entrega práctica 3', ty: 'task', r: 'University', dur: 2 }),
    T({ day: addD(k, 2), t: 'Pádel', ty: 'ev', r: 'Health & Gym', s: 11, e: 12.5 }),
    T({ day: addD(k, 3), t: 'Reunión del equipo', ty: 'ev', r: 'Projects', s: 17, e: 18 }),
  ]
}
export function loadData() {
  const auth = localStorage.getItem('studenthub_is_authenticated') === 'true'
  const uid = auth ? ls('studenthub_active_user')?.uid : null
  const prefs = ls(`hub_prefs_${uid || 'guest'}`) || {}
  let raw = uid ? (ls(`studenthub_tasks_${uid}`) || ls('app_global_tasks')) : ls('studenthub_guest_tasks')
  const isDemo = !Array.isArray(raw) || !raw.length
  const rolesRaw = ls('app_shared_roles')
  const roles = (Array.isArray(rolesRaw) && rolesRaw.length ? rolesRaw : [{ id: 'University', name: 'University', color: '#3b82f6' }, { id: 'Projects', name: 'Projects', color: '#f97316' }, { id: 'Personal', name: 'Personal', color: '#a855f7' }, { id: 'Health & Gym', name: 'Health & Gym', color: '#10b981' }])
    .map((r) => ({ id: String(r.id), n: r.label || ROLE_NAMES[r.name] || r.name || String(r.id), h: hue(r), kw: String(r.keywords || '') }))
  const calsRaw = (uid ? ls(`studenthub_calendars_${uid}`) : ls('studenthub_guest_calendars')) || []
  const hidden = new Set((prefs.hidden || []).map(String))
  const cals = calsRaw.map((c) => ({ id: String(c.id), n: c.name || 'Calendario', h: hue(c), sub: !!c.syncUrl || c.hubType === 'sub' }))
  const items = isDemo ? demo() : raw.filter((t) => t && t.id != null).map(fromOld).filter((x) => !hidden.has(x.cal))
  let areas = Array.isArray(prefs.areas) && prefs.areas.length ? prefs.areas.map((a) => ({ id: String(a.id), n: a.n, kw: a.kw || '', r: String(a.r || '') })) : null
  const areasDemo = !areas
  if (!areas) areas = roles.map((r) => ({ id: 'r-' + r.id, n: r.n, kw: r.kw, r: r.id }))
  return { items, roles, cals, areas, isDemo, areasDemo, accent: ACCENTS[prefs.accent] || ACCENTS.tinta, user: uid ? (ls('studenthub_active_user')?.displayName || 'Tú') : 'Invitado' }
}

/* ---------- consultas ---------- */
export function makeCtx(D) {
  const roleOf = (x) => D.roles.find((r) => r.id === x.r)
  const calOf = (x) => D.cals.find((c) => c.id === x.cal)
  const col = (x) => { const h = roleOf(x)?.h || calOf(x)?.h || 'blue'; const [s, bg, tx] = HUES[h]; return { s, bg, tx, h } }
  const rcol = (r) => { const [s, bg, tx] = HUES[r?.h || 'blue']; return { s, bg, tx } }
  const onDay = (x, k) => {
    if (x.day === k) return true
    if (!x.rep || k < x.day) return false
    const a = FK(x.day), b = FK(k)
    return x.rep === 'd' || (x.rep === 'w' && a.getDay() === b.getDay()) || (x.rep === 'm' && a.getDate() === b.getDate())
  }
  const byWhen = (a, b) => (a.s ?? 99) - (b.s ?? 99) || (a.ty === 'ev' ? -1 : 1)
  const items = (k) => D.items.filter((x) => onDay(x, k)).sort(byWhen)
  const timed = (k) => items(k).filter((x) => x.s != null)
  const allDay = (k) => items(k).filter((x) => x.s == null && x.ty === 'ev')
  const tasks = (k) => items(k).filter((x) => x.s == null && x.ty === 'task')
  const busyH = (k) => timed(k).reduce((t, x) => t + (x.e - x.s), 0)
  const weekStart = (k) => { const d = FK(k); return addD(k, -((d.getDay() + 6) % 7)) }
  const monthGrid = (k) => { const d = FK(k); const first = K(new Date(d.getFullYear(), d.getMonth(), 1)); const s = weekStart(first); return Array.from({ length: 42 }, (_, i) => addD(s, i)) }
  const dayLabel = (k) => k === TK ? 'Hoy' : k === addD(TK, 1) ? 'Mañana' : k === addD(TK, -1) ? 'Ayer' : `${DAYS[FK(k).getDay()]} ${FK(k).getDate()}`
  const longDate = (k) => { const d = FK(k); return `${DAYS[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()]}` }
  const monthTitle = (k) => { const d = FK(k); return `${cap(MONTHS[d.getMonth()])} ${d.getFullYear()}` }
  const range = (x) => (x.s != null ? `${fmt(x.s)} a ${fmt(x.e)}` : x.ty === 'ev' ? 'Todo el día' : 'Sin hora')
  // reparte en columnas los que se solapan
  const pack = (list) => {
    const out = [], groups = []; let g = [], end = -1
    list.forEach((x) => { const e = Math.max(x.e, x.s + 0.4); if (x.s >= end && g.length) { groups.push(g); g = [] } g.push(x); end = Math.max(end, e) })
    if (g.length) groups.push(g)
    groups.forEach((gr) => { const cols = []; gr.forEach((x) => { let c = cols.findIndex((e) => e <= x.s); if (c < 0) { c = cols.length; cols.push(0) } cols[c] = Math.max(x.e, x.s + 0.4); out.push({ x, col: c }) }); out.filter((o) => gr.includes(o.x)).forEach((o) => (o.cols = cols.length)) })
    return out
  }
  const areaWords = (a) => [a.n, ...String(a.kw || '').split(',')].map((w) => norm(w).trim()).filter((w) => w.length > 2)
  const areaItems = (a) => { const ws = areaWords(a); return D.items.filter((x) => (x.area && x.area === a.id) || (a.id.startsWith('r-') && x.r === a.r) || ws.some((w) => norm(x.t + ' ' + x.notes).includes(w))) }
  const areaStats = (a) => { const xs = areaItems(a), ts = xs.filter((x) => x.ty === 'task'), done = ts.filter((x) => x.done).length; return { xs, ts, done, pct: ts.length ? Math.round((done / ts.length) * 100) : 0, next: xs.filter((x) => !x.done && x.day >= TK).sort((a, b) => a.day.localeCompare(b.day) || byWhen(a, b))[0] } }
  const areaRole = (a) => D.roles.find((r) => r.id === a.r)
  const upcoming = (from, n) => D.items.filter((x) => x.day > from && !x.done).sort((a, b) => a.day.localeCompare(b.day) || byWhen(a, b)).slice(0, n)
  return { D, roleOf, calOf, col, rcol, items, timed, allDay, tasks, busyH, weekStart, monthGrid, dayLabel, longDate, monthTitle, range, pack, areaItems, areaStats, areaRole, upcoming }
}

/* ---------- iconos ---------- */
const P = {
  plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', x: 'M6 6l12 12M18 6L6 18',
  sun: 'M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  cal: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 3v4M16 3v4',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  pin: 'M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10zM12 9a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', note: 'M5 5h14M5 10h14M5 15h9',
  lanes: 'M4 6h10M4 12h16M4 18h7', list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', tag: 'M4 4h7l9 9-7 7-9-9zM8 8h.01',
}
export const ic = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`
