// Un área compartida viaja en el documento de su calendario: los eventos como siempre y los apuntes con la clave n:área/apunte.
// Sin interfaz ni nube: se prueba con node --test.
import { stable } from './merge.js'

// x enlaza con una tarea del calendario de cada persona: no significa nada para la otra
const strip = (n) => JSON.parse(JSON.stringify({ ...n, ...(n.items ? { items: n.items.map(({ x, ...t }) => t) } : {}) }))
const key = (area, n) => `n:${area.id}/${n.id}`
export const areaOfCal = (areas, c) => (areas || []).find((a) => a.shared && String(a.cal) === String(c.id))
export const readNotes = (d) => { try { const v = JSON.parse(d?.notes || '[]'); return Array.isArray(v) ? v.filter((n) => n?.id != null) : [] } catch (e) { return [] } }
export const notesFlat = (area, notes) => (area ? (notes || []).map((n) => [key(area, n), strip(n)]) : [])
export const flatNotes = (flat) => [...flat].filter(([k]) => k.startsWith('n:')).map(([, v]) => v)
// separa las marcas de los apuntes: quien tiene el calendario sin el área no debe borrarlos
export const splitMeta = (m) => [Object.fromEntries(Object.entries(m).filter(([k]) => !k.startsWith('n:'))), Object.fromEntries(Object.entries(m).filter(([k]) => k.startsWith('n:')))]
// lo que no cambia conserva su objeto, y lo que cambia conserva sus enlaces de aquí
export function takeNotes(old, next) {
  const by = new Map((old || []).map((n) => [String(n.id), n]))
  return next.map((n) => {
    const o = by.get(String(n.id))
    if (!o) return n
    if (stable(strip(o)) === stable(n)) return o
    const x = new Map((o.items || []).filter((t) => t.x).map((t) => [String(t.id), t.x]))
    return n.items ? { ...n, items: n.items.map((t) => (x.has(String(t.id)) ? { ...t, x: x.get(String(t.id)) } : t)) } : n
  })
}
