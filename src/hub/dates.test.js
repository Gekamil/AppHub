process.env.TZ = 'Europe/Madrid'
import test from 'node:test'
import assert from 'node:assert/strict'
const { repDays, topUp, parseICS, copyId } = await import('./dates.js')
const now = new Date(2026, 11, 12)
const ics = (...l) => parseICS(['BEGIN:VCALENDAR', ...l.flatMap((e) => ['BEGIN:VEVENT', ...e.split('\n'), 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n'), now)
const days = (r) => r.map((x) => x.day)

test('lunes y miércoles hasta una fecha', () => assert.deepEqual(repDays('2026-12-14', { rep: 'w', wd: [1, 3], until: '2026-12-28' }, '2026-12-12'), ['2026-12-14', '2026-12-16', '2026-12-21', '2026-12-23', '2026-12-28']))
test('el día 31 se salta los meses cortos y el 29 de febrero los años normales', () => {
  assert.deepEqual(repDays('2027-01-31', { rep: 'm', until: '2027-06-30' }, '2026-12-12'), ['2027-01-31', '2027-03-31', '2027-05-31'])
  assert.deepEqual(repDays('2028-02-29', { rep: 'y', until: '2034-01-01' }, '2026-12-12'), ['2028-02-29', '2032-02-29'])
})
test('una serie sin fin se alarga sola, sin repetir copias ni heredar lo hecho', () => {
  const it = repDays('2026-01-05', { rep: 'w' }, '2026-01-05').map((day) => ({ id: copyId('s', day), ser: 's', rep: 'w', day, t: 'Clase', done: true }))
  const add = topUp(it, '2026-12-12')
  assert.ok(add.length > 10 && add.every((x) => !x.done && new Date(x.day).getDay() === 1 && x.day > it.at(-1).day))
  assert.equal(topUp([...it, ...add], '2026-12-12').length, 0)
  assert.equal(topUp(it.map((x) => ({ ...x, until: '2026-07-01' })), '2026-12-12').length, 0)
})
test('evento de varios días, de día entero y con hora', () => {
  assert.deepEqual(days(ics('SUMMARY:Viaje\nDTSTART;VALUE=DATE:20261220\nDTEND;VALUE=DATE:20261223')), ['2026-12-20', '2026-12-21', '2026-12-22'])
  const r = ics('SUMMARY:Finde\nDTSTART:20261218T180000\nDTEND:20261220T140000')
  assert.deepEqual(r.map((x) => [x.day, x.s, x.e]), [['2026-12-18', 18, 24], ['2026-12-19', undefined, undefined], ['2026-12-20', 0, 14]])
  assert.deepEqual(ics('DTSTART:20261218T220000\nDTEND:20261219T000000').map((x) => [x.day, x.s, x.e]), [['2026-12-18', 22, 24]])
})
test('cumpleaños: sale cada año', () => assert.deepEqual(days(ics('SUMMARY:Cumple\nDTSTART;VALUE=DATE:19990301\nRRULE:FREQ=YEARLY')), ['2027-03-01']))
test('la hora respeta la zona, también al cambiar de horario', () => {
  assert.equal(ics('DTSTART;TZID=America/New_York:20261215T090000\nDTEND;TZID=America/New_York:20261215T100000')[0].s, 15)
  assert.equal(ics('DTSTART;TZID="Romance Standard Time":20261215T090000')[0].s, 9)
  assert.equal(ics('DTSTART:20261215T080000Z')[0].s, 9)
  assert.ok(ics('DTSTART;TZID=Europe/London:20260901T090000\nRRULE:FREQ=WEEKLY').every((x) => x.s === 10))
})
test('serie antigua, excepciones, cambios sueltos y anulados', () => {
  const r = ics('UID:a\nSUMMARY:Clase\nDTSTART;TZID=Europe/Madrid:20220103T100000\nDURATION:PT2H\nRRULE:FREQ=WEEKLY;BYDAY=MO\nEXDATE;TZID=Europe/Madrid:20261214T100000',
    'UID:a\nSUMMARY:Clase movida\nRECURRENCE-ID;TZID=Europe/Madrid:20261221T100000\nDTSTART;TZID=Europe/Madrid:20261222T120000',
    'UID:a\nSTATUS:CANCELLED\nRECURRENCE-ID;TZID=Europe/Madrid:20261228T100000\nDTSTART;TZID=Europe/Madrid:20261228T100000')
  const d = days(r)
  assert.ok(d.includes('2026-12-07') && d.includes('2027-01-04'))
  assert.ok(!d.includes('2026-12-14') && !d.includes('2026-12-21') && !d.includes('2026-12-28'))
  assert.equal(r.find((x) => x.day === '2026-12-22').t, 'Clase movida'); assert.equal(r[0].e, 12)
})
test('primer lunes, último viernes, día 31 y número de veces', () => {
  assert.deepEqual(days(ics('DTSTART:20261207T100000\nRRULE:FREQ=MONTHLY;BYDAY=1MO;COUNT=3')), ['2026-12-07', '2027-01-04', '2027-02-01'])
  assert.deepEqual(days(ics('DTSTART:20261225T100000\nRRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=2')), ['2026-12-25', '2027-01-29'])
  assert.deepEqual(days(ics('DTSTART;VALUE=DATE:20261231\nRRULE:FREQ=MONTHLY;UNTIL=20270331')), ['2026-12-31', '2027-01-31', '2027-03-31'])
})
test('el aviso no pisa la descripción', () => assert.equal(ics('DESCRIPTION:Aula 3\\, planta 2\nDTSTART:20261215T090000\nBEGIN:VALARM\nDESCRIPTION:Recordatorio\nEND:VALARM')[0].notes, 'Aula 3, planta 2'))
