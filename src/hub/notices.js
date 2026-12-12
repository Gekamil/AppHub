// Qué avisos tocan en los próximos días, a partir de la agenda. Sin estado: lo usan el navegador y la app de Android.
import { K, FK, addD } from './dates.js'
const hm = (h) => { const m = Math.round(h * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
export const leadOf = (a) => { const n = parseInt(a, 10) || 10; return /h/.test(a) ? n * 60 : n }
const names = (l) => l.slice(0, 3).map((x) => (x.s != null ? `${hm(x.s)} ${x.t}` : x.t)).join(', ') + (l.length > 3 ? ` y ${l.length - 3} más` : '')

// items de todos los días (onDay da los de uno, con sus repeticiones); devuelve [{at, t, b, g}] en orden
export function planNotices({ items, onDay, notif, briefH = 8, extra = [], now = new Date(), days = 10, max = 60 }) {
  const out = [], t0 = +now, today = FK(K(now)), add = (at, t, b, g) => { if (at > t0) out.push({ at, t, b, g }) }
  for (let i = 0; i < days; i++) {
    const d = addD(today, i), k = K(d), list = onDay(k), time = (h) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, Math.round(h * 60)).getTime()
    if (notif.before) for (const x of list) {
      if (x.s == null || x.done || x.alarm === 'No') continue
      const lead = leadOf(x.alarm || notif.mins)
      add(time(x.s) - lead * 6e4, `${x.t} en ${lead === 60 ? '1 hora' : lead + ' minutos'}`, `A las ${hm(x.s)}${x.sub ? ', ' + x.sub : ''}`, `e${x.id}-${k}`)
    }
    const open = list.filter((x) => !x.done).sort((a, b) => (a.s ?? 30) - (b.s ?? 30))
    if (notif.brief && open.length) add(time(briefH), open.length === 1 ? 'Hoy tienes 1 cosa' : `Hoy tienes ${open.length} cosas`, names(open), 'b' + k)
    if (notif.late && i < 3) {
      const late = items.filter((x) => x.ty === 'task' && !x.done && x.day <= k)
      if (late.length) add(time(20), late.length === 1 ? 'Te queda 1 tarea' : `Te quedan ${late.length} tareas`, names(late.map((x) => ({ t: x.t }))), 'l' + k)
    }
  }
  for (const x of extra) add(x.at, x.t, x.b, x.g)
  return out.sort((a, b) => a.at - b.at).slice(0, max)
}
