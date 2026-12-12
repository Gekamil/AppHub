// A qué asignatura pertenece un texto. `n` es norm(): minúsculas y sin tildes.
const ALIAS = { mates: 'matemat', filo: 'filosof', bio: 'biolog', quimi: 'quimic', tecno: 'tecnolog', lite: 'literatur', progra: 'programac', estadis: 'estadistic', socis: 'social', natus: 'natural', infor: 'informatic', fyq: 'fisica y quimica', econo: 'econom' }
const words = (t) => t.split(/[^a-z0-9ñ]+/).filter(Boolean)
const STOP = new Set(['del', 'las', 'los', 'por', 'con', 'para', 'una', 'the'])
export const kwOf = (a, n) => String(a.kw || '').split(',').map((w) => n(w).trim()).filter((w) => w.length > 2)
const nick = (name, t) => Object.entries(ALIAS).some(([k, v]) => name.includes(v) && words(t).includes(k))
// ¿el texto nombra esta área? Por su nombre, una abreviatura corriente («mates») o sus palabras clave
export const names = (a, t, n) => { const m = n(a.n).trim(); return (m.length > 2 && t.includes(m)) || nick(m, t) }
export const fits = (a, t, n) => names(a, t, n) || kwOf(a, n).some((w) => t.includes(w))
// el área que alguien quiere decir con un nombre: «mates», «Redes» (Redes de computadores), «mate»…
export function findArea(A, v, n) {
  const t = n(v || '').trim()
  if (!t) return null
  const has = (big, small) => ` ${words(big).join(' ')} `.includes(` ${words(small).join(' ')} `), one = (f) => { const l = A.filter(f); return l.length === 1 ? l[0] : null }
  const pre = (p, q) => q.length > 2 && !STOP.has(q) && p.length > q.length && p.startsWith(q)
  return A.find((a) => a.id === v || n(a.n).trim() === t) || A.find((a) => kwOf(a, n).includes(t))
    || one((a) => nick(n(a.n), t) || nick(t, n(a.n))) || one((a) => has(n(a.n), t)) || one((a) => n(a.n).trim().length > 2 && has(t, n(a.n)))
    || (words(t).length === 1 ? one((a) => words(n(a.n)).some((p) => pre(p, t) || pre(t, p) && p.length > 3)) : null)
}
