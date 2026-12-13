import test from 'node:test'
import assert from 'node:assert/strict'
import { pack, unpack, put } from './pack.js'

test('comprime, recupera igual y separa lo que dejó una versión anterior', async () => {
  const tasks = Array.from({ length: 4000 }, (_, i) => ({ id: i, title: 'Tarea ñ ' + i, description: 'Programado para repasar redes y bases de datos', date: '2026-12-13', calendarId: 'cal-default', status: 'todo' }))
  const d = { tasks, calendars: [{ id: 'c' }], roles: [], hubPrefs: { areas: [] }, meta: '{"t:1":5}' }
  const z = await pack({ ...d, otro: 1 })
  assert.ok(JSON.stringify(d).length > 6e5 && z.length < 1e5, String(z.length))
  assert.deepEqual(await unpack({ email: 'a', z }), { email: 'a', ...d })
  assert.deepEqual((await unpack({ z, tasks: [{ id: 'x' }] })).legacy, { tasks: [{ id: 'x' }] })
  assert.deepEqual(await unpack({ tasks: [1] }), { tasks: [1] })
})

test('si no cabe, se quitan copias antiguas y nunca los datos', () => {
  const m = new Map(), size = () => [...m].reduce((s, [k, v]) => s + k.length + v.length, 0)
  globalThis.localStorage = new Proxy({ getItem: (k) => m.get(k) ?? null, removeItem: (k) => void m.delete(k), setItem: (k, v) => { const old = m.get(k); m.set(k, v); if (size() > 3000) { old === undefined ? m.delete(k) : m.set(k, old); throw new Error('quota') } } }, { ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) })
  put('datos', 'a'.repeat(1000)); put('hub_autobackups_u', JSON.stringify(['n'.repeat(600), 'v'.repeat(600)]))
  put('mas', 'b'.repeat(1000))
  assert.deepEqual(JSON.parse(m.get('hub_autobackups_u')), ['n'.repeat(600)])
  assert.equal(m.get('datos').length, 1000)
  assert.throws(() => put('mas', 'b'.repeat(5000))); assert.equal(m.get('mas').length, 1000); assert.equal(m.get('datos').length, 1000)
})
