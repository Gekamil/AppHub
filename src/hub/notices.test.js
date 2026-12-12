process.env.TZ = 'Europe/Madrid'
import test from 'node:test'
import assert from 'node:assert/strict'
const { planNotices } = await import('./notices.js')
const { cleanPlan, split, okEndpoint } = await import('../../api/push-run.js')
const now = new Date(2026, 11, 12, 11, 0)
const items = [
  { id: 1, t: 'Clase', ty: 'ev', day: '2026-12-12', s: 12, e: 13, alarm: '1 h' }, { id: 2, t: 'Cena', ty: 'ev', day: '2026-12-12', s: 21, e: 22, alarm: '30 min', sub: 'Casa' },
  { id: 3, t: 'Sin aviso', ty: 'ev', day: '2026-12-13', s: 10, e: 11, alarm: 'No' }, { id: 4, t: 'Leer', ty: 'task', day: '2026-12-11' },
]
const plan = (notif) => planNotices({ items, onDay: (k) => items.filter((x) => x.day === k), notif, now })
test('aviso con su antelación; lo pasado y lo silenciado no', () => {
  const p = plan({ before: true, mins: '10 min' })
  assert.deepEqual(p.map((x) => [new Date(x.at).getHours(), new Date(x.at).getMinutes(), x.t]), [[20, 30, 'Cena en 30 minutos']])
  assert.equal(p[0].b, 'A las 21:00, Casa')
})
test('resumen de las 08:00 y atrasadas a las 20:00', () => {
  const p = plan({ brief: true, late: true })
  assert.deepEqual(p.map((x) => [new Date(x.at).getDate(), new Date(x.at).getHours(), x.t]), [[12, 20, 'Te queda 1 tarea'], [13, 8, 'Hoy tienes 1 cosa'], [13, 20, 'Te queda 1 tarea'], [14, 20, 'Te queda 1 tarea']])
  assert.equal(plan({}).length, 0)
})
test('el servidor limpia el plan, manda lo inmediato y despierta antes de lo siguiente', () => {
  const t = +now, l = cleanPlan([{ at: t + 6e4, t: 'a' }, { at: t - 1, t: 'x' }, { at: 'mal' }, { at: t + 36e5, t: 'b', g: 'q'.repeat(500) }], t), s = split(l, t)
  assert.deepEqual([s.soon.length, s.later.length, s.wake], [1, 1, new Date(t + 36e5 - 17 * 6e4).toISOString().slice(0, 16)])
  assert.ok(JSON.stringify(cleanPlan(Array.from({ length: 900 }, (_, i) => ({ at: t + 1e6 + i, t: 'ñ'.repeat(90), b: 'x'.repeat(120) })), t)).length < 15000)
  assert.ok(okEndpoint('https://fcm.googleapis.com/fcm/send/x') && !okEndpoint('https://fcm.googleapis.com.malo.com/x') && !okEndpoint('http://127.0.0.1/x'))
})
