import test from 'node:test'
import assert from 'node:assert/strict'
import { areaOfCal, notesFlat, flatNotes, readNotes, splitMeta, takeNotes } from './shared.js'
import { merge } from './merge.js'

const area = { id: 'a1', cal: 'c1', shared: true }
test('el apunte de uno llega al otro, sin los enlaces privados', () => {
  const r = merge(new Map(), {}, new Map(notesFlat(area, [{ id: 'n1', t: 'Viaje', items: [{ id: 1, t: 'Hotel', x: 99 }] }])), { 'n:a1/n1': 5 })
  assert.equal(r.toLocal, true)
  assert.deepEqual(flatNotes(r.flat), [{ id: 'n1', t: 'Viaje', items: [{ id: 1, t: 'Hotel' }] }])
})
test('al recibir cambios se conservan los enlaces de aquí', () => {
  const old = [{ id: 'n1', t: 'Viaje', items: [{ id: 1, t: 'Hotel', x: 99 }] }]
  assert.equal(takeNotes(old, [{ id: 'n1', t: 'Viaje', items: [{ id: 1, t: 'Hotel' }] }])[0], old[0])
  assert.equal(takeNotes(old, [{ id: 'n1', t: 'Viaje a Roma', items: [{ id: 1, t: 'Hotel' }] }])[0].items[0].x, 99)
})
test('sin el área, los apuntes del otro no se tocan', () => {
  const [rest, notes] = splitMeta({ 't:1': 3, 'n:a1/n1': 5 })
  assert.deepEqual([rest, notes], [{ 't:1': 3 }, { 'n:a1/n1': 5 }])
  assert.deepEqual(notesFlat(undefined, [{ id: 'n1' }]), [])
  assert.equal(areaOfCal([{ ...area, shared: false }], { id: 'c1' }), undefined)
})
test('un documento estropeado no rompe nada', () => assert.deepEqual(readNotes({ notes: '{mal' }), []))
