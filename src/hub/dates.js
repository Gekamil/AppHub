// Fechas, repeticiones y lectura de calendarios .ics. Sin estado ni interfaz: se prueba con node --test.
export const pad = (n) => String(n).padStart(2, '0')
export const K = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const FK = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
export const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export const monday = (d) => addD(d, -((d.getDay() + 6) % 7))

/* ---------- repeticiones ----------
   Una serie son copias con el mismo `ser`. Si no tiene fin se crean copias hasta HORIZON días y topUp añade las que faltan al abrir.
   El id de cada copia sale de la serie y el día, así dos dispositivos que la alargan a la vez crean la misma. */
const HORIZON = { d: 120, w: 200, m: 730, y: 1830 }
const MAX = 800
const monthAt = (b, n) => { const x = new Date(b.getFullYear(), b.getMonth() + n, b.getDate()); return x.getDate() === b.getDate() ? x : null } // los meses sin ese día se saltan
export const horizonOf = (rep, from) => K(addD(FK(from), HORIZON[rep]))
export function repDays(base, { rep, wd, until }, today, after = '') {
  const b = FK(base), end = until || horizonOf(rep, today > base ? today : base), out = []
  const days = rep === 'w' && wd?.length ? wd : [b.getDay()]
  for (let i = 0; i < 5000 && out.length < MAX; i++) {
    const d = rep === 'd' || rep === 'w' ? addD(b, i) : monthAt(b, rep === 'm' ? i : i * 12)
    if (!d) continue
    if (K(d) > end) break
    if (K(d) > after && (rep !== 'w' || days.includes(d.getDay()))) out.push(K(d))
  }
  return out
}
export const copyId = (ser, day) => `${ser}_${day}`
// copias que faltan en las series sin fin
export function topUp(items, today) {
  const last = new Map(), first = new Map(), add = []
  for (const x of items) if (x.ser && x.rep && !x.until) {
    if (!(last.get(x.ser)?.day >= x.day)) last.set(x.ser, x)
    if (!(first.get(x.ser)?.day <= x.day)) first.set(x.ser, x)
  }
  for (const [ser, x] of last) {
    const { done, prog, ...base } = x
    for (const day of repDays(first.get(ser).day, x, today, x.day)) add.push({ ...base, id: copyId(ser, day), day })
  }
  return add
}

/* ---------- .ics ---------- */
const DAY = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 }
// nombres de zona de Outlook
const WIN = { 'Romance Standard Time': 'Europe/Madrid', 'W. Europe Standard Time': 'Europe/Berlin', 'Central Europe Standard Time': 'Europe/Budapest', 'Central European Standard Time': 'Europe/Warsaw', 'GMT Standard Time': 'Europe/London', 'Greenwich Standard Time': 'Atlantic/Reykjavik', 'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver', 'Pacific Standard Time': 'America/Los_Angeles', 'SA Pacific Standard Time': 'America/Bogota', 'Argentina Standard Time': 'America/Argentina/Buenos_Aires', UTC: 'UTC' }
const zones = new Map()
function zone(tz) {
  if (!tz) return null
  const name = WIN[tz] || tz
  if (!zones.has(name)) { let f = null; try { f = new Intl.DateTimeFormat('en-US', { timeZone: name, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }) } catch (e) {} zones.set(name, f) }
  return zones.get(name)
}
const shown = (f, t) => { const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) }
// hora de pared (fecha UTC con los números del reloj de esa zona) → instante real
function instant(wall, f) {
  if (!f) return new Date(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate(), wall.getUTCHours(), wall.getUTCMinutes())
  let t = +wall
  for (let i = 0; i < 2; i++) t += +wall - shown(f, t)
  return new Date(t)
}
function parseDate(v, tz) {
  const m = String(v).match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(?:\d{2})?(Z)?)?/)
  return m && { wall: new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0))), timed: !!m[4], f: m[4] ? zone(m[6] ? 'UTC' : tz) : null }
}
const at = (p) => instant(p.wall, p.f)
const durMs = (v) => { const m = String(v).match(/^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/); return m ? ((+m[1] || 0) * 7 + (+m[2] || 0)) * 864e5 + (+m[3] || 0) * 36e5 + (+m[4] || 0) * 6e4 : null }
const text = (v) => v.replace(/\\([nN,;\\])/g, (_, c) => (/n/i.test(c) ? '\n' : c)).trim()
const W = (n) => n * 864e5
const wallKey = (w) => w.toISOString().slice(0, 10)

// fechas (hora de pared) en que cae una regla, desde su inicio hasta `max`
function* occurrences(start, rule, max) {
  const r = Object.fromEntries(rule.split(';').map((p) => p.split('=')).filter((z) => z.length === 2))
  const step = Math.max(1, parseInt(r.INTERVAL, 10) || 1), by = (r.BYDAY || '').split(',').filter(Boolean).map((x) => ({ n: parseInt(x, 10) || 0, d: DAY[x.slice(-2)] }))
  const y = start.getUTCFullYear(), mo = start.getUTCMonth(), dd = start.getUTCDate(), hm = start - Date.UTC(y, mo, dd)
  const months = r.BYMONTH ? r.BYMONTH.split(',').map((x) => x - 1) : null
  const inMonth = (Y, M) => {
    const len = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate(), all = Array.from({ length: len }, (_, i) => i + 1), dow = (d) => new Date(Date.UTC(Y, M, d)).getUTCDay()
    let l = [dd]
    if (r.BYMONTHDAY) l = r.BYMONTHDAY.split(',').map((x) => (+x < 0 ? len + 1 + +x : +x))
    else if (by.length) l = by.flatMap((b) => { const c = all.filter((d) => dow(d) === b.d); return b.n ? [c.at(b.n > 0 ? b.n - 1 : b.n)] : c })
    l = l.filter((d) => d >= 1 && d <= len).sort((a, b) => a - b)
    if (r.BYSETPOS) l = r.BYSETPOS.split(',').map((p) => l.at(p > 0 ? p - 1 : +p)).filter(Boolean)
    return l.map((d) => Date.UTC(Y, M, d) + hm)
  }
  let left = r.COUNT ? parseInt(r.COUNT, 10) : Infinity
  for (let i = 0; i < 20000; i += step) {
    let l = [], from
    if (r.FREQ === 'DAILY') { from = +start + W(i); if (!by.length || by.some((b) => b.d === new Date(from).getUTCDay())) l = [from] }
    else if (r.FREQ === 'WEEKLY') { from = +start - W((start.getUTCDay() + 6) % 7) + W(i * 7); l = by.length ? [0, 1, 2, 3, 4, 5, 6].filter((o) => by.some((b) => b.d === (o + 1) % 7)).map((o) => from + W(o)) : [+start + W(i * 7)] }
    else if (r.FREQ === 'MONTHLY') { from = Date.UTC(y, mo + i, 1); const m = new Date(from); if (!months || months.includes(m.getUTCMonth())) l = inMonth(m.getUTCFullYear(), m.getUTCMonth()) }
    else if (r.FREQ === 'YEARLY') { from = Date.UTC(y + i, 0, 1); l = (months || [mo]).flatMap((m) => inMonth(y + i, m)) }
    else { yield start; return }
    if (from > max) return
    for (const t of l) if (t >= +start) { if (left-- <= 0 || t > max) return; yield new Date(t) }
  }
}

export function parseICS(src, now = new Date()) {
  const evs = []
  let ev = null, inner = 0
  for (const ln of src.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (ln === 'BEGIN:VEVENT') { ev = { ex: [] }; inner = 0; continue }
    if (!ev) continue
    if (ln === 'END:VEVENT') { if (ev.a) evs.push(ev); ev = null; continue }
    if (ln.startsWith('BEGIN:')) inner++ // avisos dentro del evento: su texto no es el del evento
    if (ln.startsWith('END:')) { inner--; continue }
    const m = !inner && ln.match(/^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^:;]*))*):(.*)$/)
    if (!m) continue
    const [, k, par, v] = m, tz = par.match(/;TZID=("?)([^";]+)\1/)?.[2]
    if (k === 'SUMMARY') ev.t = text(v).replace(/\n/g, ' ')
    else if (k === 'LOCATION') ev.loc = text(v).replace(/\n/g, ' ')
    else if (k === 'DTSTART') ev.a = parseDate(v, tz)
    else if (k === 'DTEND') ev.b = parseDate(v, tz)
    else if (k === 'DURATION') ev.dur = durMs(v)
    else if (k === 'URL') ev.url = v
    else if (k === 'UID') ev.uid = v
    else if (k === 'RECURRENCE-ID') ev.rid = parseDate(v, tz)
    else if (k === 'STATUS') ev.off = v === 'CANCELLED'
    else if (k === 'DESCRIPTION') ev.desc = text(v)
    else if (k === 'CATEGORIES' && !ev.cat) ev.cat = text(v.includes('>') ? v.split('>').pop() : v.split(/(?<!\\),/)[0])
    else if (k === 'RRULE') ev.rule = v
    else if (k === 'EXDATE') ev.ex.push(...v.split(',').map((z) => parseDate(z, tz)).filter(Boolean))
  }
  const key = (p) => (p.timed ? +at(p) : wallKey(p.wall)), moved = new Map()
  evs.filter((e) => e.rid && e.uid).forEach((e) => moved.set(e.uid, (moved.get(e.uid) || new Set()).add(key(e.rid))))
  const res = [], lo = +now - W(180), hi = +now + W(365)
  for (const e of evs) {
    if (e.off) continue
    const { a, b } = e, dur = b ? (a.timed ? at(b) - at(a) : b.wall - a.wall) : e.dur ?? (a.timed ? 36e5 : W(1))
    const gone = new Set([...e.ex.map(key), ...(!e.rid && moved.get(e.uid) || [])])
    const put = (day, s, end) => {
      const it = { day, t: e.t || 'Evento', sub: e.loc || '', ty: 'ev' }
      if (s != null) { it.s = s; it.e = Math.min(24, Math.max(s + 0.25, end)) }
      if (e.url) it.link = e.url
      if (e.cat) it.cat = e.cat
      if (e.desc) it.notes = e.desc
      res.push(it)
    }
    const make = (wall) => {
      const st = instant(wall, a.f)
      if (gone.has(a.timed ? +st : wallKey(wall)) || gone.has(wallKey(wall))) return
      if (!a.timed) { for (let i = 0; i < Math.min(92, Math.max(1, Math.round(dur / W(1)))); i++) put(wallKey(new Date(+wall + W(i)))); return }
      const en = new Date(+st + Math.max(0, dur)), h = (d) => d.getHours() + d.getMinutes() / 60
      const last = h(en) === 0 && en > st ? K(new Date(+en - 1)) : K(en)
      for (let d = FK(K(st)), i = 0; K(d) <= last && i < 92; d = addD(d, 1), i++) { // varios días: un trozo en cada uno
        const k = K(d), s = k === K(st) ? h(st) : 0, e2 = k === K(en) ? h(en) : 24
        s === 0 && e2 === 24 && i ? put(k) : put(k, s, e2)
      }
    }
    if (!e.rule) { make(a.wall); continue }
    const u = e.rule.match(/UNTIL=([\dTZ]+)/), until = u && parseDate(u[1]), end = until ? (until.timed ? +at(until) : +until.wall + W(1) - 1) : Infinity
    for (const w of occurrences(a.wall, e.rule, hi)) { const t = until && !until.timed ? +w : +instant(w, a.f); if (t > end) break; if (t + dur >= lo) make(w) }
  }
  return res
}

/* ---------- lo que se escribe a mano ---------- */
// «a las 5 y media de la tarde» → «a las 17:30»
export const clock = (v) => String(v)
  .replace(/(\ba las? \d{1,2})\s+y\s+(media|cuarto)\b/gi, (_, h, m) => `${h}:${/media/i.test(m) ? 30 : 15}`)
  .replace(/\b(a las? )(\d{1,2})\s+menos\s+cuarto\b/gi, (_, a, h) => `${a}${(+h + 23) % 24}:45`)
  .replace(/\b(\d{1,2})([:.]\d{2})?\s*h?\s+de la (tarde|noche|mañana|manana)\b/gi, (x, h, m, p) => (+h > 12 ? `${h}${m || ''}` : /^m/i.test(p) ? `${h}${m || ''}` : +h === 12 ? (/noche/i.test(p) ? x : `12${m || ''}`) : `${+h + 12}${m || ''}`))
const HAS = /\ba las? \d|\b\d{1,2}[:.]\d{2}\b|\b\d{1,2}\s*h\b/i
// «gimnasio a las 9, dentista a las 11 y cenar a las 21» → una frase por cosa. Una coma o una «y» solo separan si lo de
// antes ya tiene su hora («pan y leche a las 9» es una sola), o si es una lista sin horas
export function splitAsk(q) {
  const t = clock(q).replace(/:(?!\d)/g, ' '), timed = HAS.test(t), out = []
  for (const line of t.split(/\s*[\n;•]+\s*/)) {
    const commas = /,/.test(line)
    let cur = ''
    for (const p of line.split(/(\s*,\s*(?:y\s+)?|\s+y\s+(?:luego\s+|después\s+|también\s+)?)/i)) {
      if (/^\s*(,|y\s)/i.test(p) && cur) { if (timed ? HAS.test(cur) : commas) { out.push(cur); cur = '' } else cur += p } else cur += p
    }
    out.push(cur)
  }
  return out.map((x) => x.replace(/^[\s-]+/, '').trim()).filter(Boolean)
}
// «añádeme 4 cosas para mañana: …» → lo que hay que apuntar, sin la orden. null si no pide apuntar nada; weak si el verbo
// también sirve para otras cosas («pon el tema oscuro»)
export function addAsk(q) {
  const m = String(q).match(/^\s*(?:(?:hola|oye|hub|por favor|puedes|quiero|necesito|me)[\s,]+)*(cr[eé]a|a[ñn][aá]d|ap[uú]nt|p[oó]n|ag[eé]nda|recu[eé]rda|nuev[ao]|an[oó]ta|agr[eé]ga|m[eé]te)[a-záéíóú]*\s+/i)
  if (!m) return null
  const t = q.slice(m[0].length)
    .replace(/^(?:(?:estas?|estos?|las|los)\s+)?(?:\d+|dos|tres|cuatro|cinco|seis|varias|unas)\s+(?:cosas|tareas|eventos)\s*/i, '')
    .replace(/^(?:una?\s+|el\s+|la\s+)?(?:nueva\s+|nuevo\s+)?(?:(?:tarea|evento|recordatorio|cita)\b\s*(?:llamad[ao]\s+|que se llame\s+)?)?:?\s*/i, '')
  if (/^(?:unos?\s+|unas\s+)?(apuntes?|res[uú]men|esquema|test|preguntas|tarjetas|plan|[aá]rea|asignatura|rutina|rol|calendario|nota)\b/i.test(t)) return null // eso solo lo sabe hacer la IA
  return { t, weak: /^[pm]/i.test(m[1]) }
}
