// node --test src/hub/
import test from 'node:test'
import assert from 'node:assert/strict'
import { flatten, unflatten, stamp, merge, rescue } from './merge.js'

const st = (tasks, prefs = {}) => flatten({ tasks, calendars: [{ id: 'c1' }, { id: 's', syncUrl: 'https://x/y.ics' }], roles: [{ id: 'R' }], prefs })
const T = (id, title) => ({ id, title, calendarId: 'c1' })
const titles = (f) => unflatten(f).tasks.map((t) => t.title).sort()

test('dos dispositivos cambian cosas distintas: se conservan las dos', () => {
  const base = st([T(1, 'a'), T(2, 'b')]), A = st([T(1, 'a1'), T(2, 'b')]), B = st([T(1, 'a'), T(2, 'b2'), T(3, 'c')])
  const r = merge(A, stamp(base, A, {}, 100), B, stamp(base, B, {}, 200), 300)
  assert.deepEqual(titles(r.flat), ['a1', 'b2', 'c'])
  assert.ok(r.toLocal && r.toRemote)
})
test('un borrado se respeta, y una nube vacía sin marcas no borra nada', () => {
  const base = st([T(1, 'a'), T(2, 'b')]), m = stamp(new Map(), base, {}, 50), A = st([T(1, 'a')])
  assert.deepEqual(titles(merge(base, m, A, stamp(base, A, m, 100), 200).flat), ['a'])
  assert.deepEqual(titles(merge(base, m, st([]), m, 200).flat), ['a', 'b'])
  assert.deepEqual(titles(merge(base, {}, new Map(), {}, 200).flat), ['a', 'b'])
})
test('el último cambio de la misma tarea gana en los dos sentidos', () => {
  const base = st([T(1, 'a')]), A = st([T(1, 'x')]), B = st([T(1, 'y')]), ma = stamp(base, A, {}, 100), mb = stamp(base, B, {}, 200)
  assert.deepEqual(titles(merge(A, ma, B, mb, 300).flat), ['y'])
  assert.deepEqual(titles(merge(B, mb, A, ma, 300).flat), ['y'])
})
test('apuntes de un área editados en dos sitios', () => {
  const ar = (notes) => ({ areas: [{ id: 'm', n: 'Mates', notes }] })
  const base = st([], ar([{ id: 1, t: 'uno' }])), A = st([], ar([{ id: 1, t: 'uno!' }])), B = st([], ar([{ id: 1, t: 'uno' }, { id: 2, t: 'dos' }]))
  const r = unflatten(merge(A, stamp(base, A, {}, 100), B, stamp(base, B, {}, 200), 300).flat)
  assert.deepEqual(r.prefs.areas[0].notes.map((n) => n.t).sort(), ['dos', 'uno!'])
})
test('lo suscrito no se sube y el orden de campos no cuenta como cambio', () => {
  assert.ok(!st([{ id: 9, calendarId: 's' }]).has('t:9'))
  const a = new Map([['t:1', { a: 1, b: 2 }]]), b = new Map([['t:1', { b: 2, a: 1 }]]), r = merge(a, { 't:1': 5 }, b, { 't:1': 5 })
  assert.ok(!r.toLocal && !r.toRemote)
})

test('editar un apunte sobre el mismo objeto cuenta como cambio y la nube no lo pisa', () => {
  const note = { id: 'n1', b: 'viejo' }, prefs = { areas: [{ id: 'a1', n: 'Redes', notes: [note] }] }, m0 = { 'n:a1/n1': 100 }
  const before = flatten({ prefs }), cloud = flatten({ prefs: JSON.parse(JSON.stringify(prefs)) })
  note.b = 'nuevo'
  const next = flatten({ prefs })
  assert.equal(merge(next, stamp(before, next, m0, 200), cloud, m0).flat.get('n:a1/n1').b, 'nuevo')
})

test('lo apuntado a mano en un calendario suscrito pasa a uno propio; lo del enlace no se toca', () => {
  const T = 1.79e12, sub = { id: 's', ty: 'sub', synced: T }, it = (id, o = {}) => ({ id, cal: 's', ty: 'ev', ...o })
  const S = { cals: [sub, { id: 'p', ty: 'own' }], items: [it(T + 5e5), it(T + 9e6), it(T + 10, { alarm: '10 min' }), it(T + 9e6, { _src: { ics: true } }), it(T + 20, { ty: 'task' })] }
  assert.equal(rescue(S), 3)
  assert.deepEqual(S.items.map((x) => x.cal), ['s', 'p', 'p', 's', 'p'])
  assert.equal(rescue(S), 0)
  const solo = { cals: [sub], items: [it(T + 9e6)] }
  rescue(solo); assert.equal(solo.cals.find((c) => c.id === solo.items[0].cal).ty, 'own')
  assert.equal(rescue({ cals: [{ id: 's', ty: 'sub', synced: 0 }], items: [it(T)] }), 0)
})
