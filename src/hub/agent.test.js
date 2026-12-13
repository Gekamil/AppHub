process.env.TZ = 'Europe/Madrid'
import test from 'node:test'
import assert from 'node:assert/strict'
import { findArea, fits } from './areas.js'
import { makeTools, runAgent, DEFS, saidDays, toNote, checkIns, brief, claims } from './agent.js'

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const fmt = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`
let n = 0
const ctx = (items = []) => {
  const S = { items, roles: [{ id: 'u', n: 'Universidad' }, { id: 'p', n: 'Personal' }], areas: [{ id: 'a1', n: 'Redes', notes: [{ id: 'n1', t: 'Tema 1', b: 'capas', items: [], links: [], conn: [] }] }], mem: [], rout: [] }
  return {
    S, TK: '2026-12-12', now: () => 12, norm, fmt, uid: () => ++n, fresh() {}, clean: (x) => x, calFor: () => 'c1', guessRole: () => 'p', alone: (x) => delete x.rep, shared: (x) => x.cal === 'sh',
    seriesOf: (x) => (x.ser ? S.items.filter((y) => y.ser === x.ser) : [x]), endBefore: (l, d) => l.forEach((y) => (y.until = d)), onDay: (k) => S.items.filter((x) => x.day === k), notes: () => S.areas.flatMap((a) => (a.notes || []).map((z) => [a, z])), addTask: () => {},
  }
}
const ev = (id, day, s, t, o) => ({ id, day, s, e: s + 1, t, ty: 'ev', r: 'p', cal: 'c1', ...o })

test('crear valida fechas, no duplica y avisa si coincide', () => {
  const c = ctx([ev(1, '2026-12-14', 18.5, 'Dentista')]), T = makeTools(c)
  const r = T.run('crear', { elementos: [{ titulo: 'gimnasio', dia: '2026-12-14', hora: '19:00', rol: 'universidad' }, { titulo: 'x', dia: '2026-02-31' }, { titulo: 'Dentista', dia: '2026-12-14', hora: '18:30' }] })
  assert.equal(c.S.items.length, 2); assert.match(r.o, /coincide con "Dentista"/); assert.match(r.o, /ya existía/); assert.match(r.o, /día no válido/)
  assert.deepEqual([c.S.items[1].t, c.S.items[1].r, c.S.items[1].s, c.S.items[1].ty], ['Gimnasio', 'u', 19, 'ev'])
})
test('editar mueve, quita la hora y saca la copia de su serie', () => {
  const c = ctx([ev(1, '2026-12-14', 10, 'Clase', { rep: 'w', ser: 's1' }), ev(2, '2026-12-21', 10, 'Clase', { rep: 'w', ser: 's1' })]), T = makeTools(c)
  T.run('editar', { ids: ['#1'], dia: '2026-12-15', hora: '12:30' }); assert.deepEqual([c.S.items[0].day, c.S.items[0].s, c.S.items[0].e, c.S.items[0].rep], ['2026-12-15', 12.5, 13.5, undefined]); assert.equal(c.S.items[1].rep, 'w')
  T.run('editar', { ids: ['2'], hecho: true }); assert.equal(c.S.items[1].rep, 'w'); assert.equal(c.S.items[1].done, true)
})
test('pide permiso para borrar, para lo compartido, para cambios grandes y para reescribir', () => {
  const many = Array.from({ length: 12 }, (_, i) => ev(i + 1, '2026-12-14', 10, 'A' + i)), c = ctx([...many, ev(50, '2026-12-14', 9, 'Grupo', { cal: 'sh' })]), T = makeTools(c), ids = many.map((x) => x.id)
  assert.equal(T.needs('borrar', { ids: [1] }).rule, 'borrar'); assert.equal(T.needs('editar', { ids: [50], dia: '2026-12-15' }).rule, 'compartido'); assert.equal(T.needs('editar', { ids }).rule, 'muchos'); assert.equal(T.needs('editar', { ids: [1] }), null)
  assert.equal(T.needs('escribir_apunte', { id: 'n1', reemplazar: true, texto: 'x' }).rule, 'reescribir'); assert.equal(T.needs('escribir_apunte', { id: 'n1', texto: 'x' }), null)
  T.run('escribir_apunte', { id: 'n1', texto: '## Más\n- uno' }); assert.equal(c.S.areas[0].notes[0].b, 'capas\n\n# Más\n• uno')
})
test('bucle: usa herramientas, le llega el resultado y aguanta argumentos rotos', async () => {
  const seen = [], replies = [{ tool_calls: [{ id: '1', function: { name: 'ver_dias', arguments: '{"desde":"2026-12-14"}' } }, { id: '2', function: { name: 'crear', arguments: '{roto' } }] }, { content: '<think>a ver</think>Listo' }]
  const out = await runAgent({ ask: async (b) => { seen.push(b); return replies.shift() }, run: async (nm, a) => nm + a.desde, messages: [{ role: 'user', content: 'hola' }] })
  assert.equal(out, 'Listo'); assert.equal(seen[1].messages[2].content, 'ver_dias2026-12-14'); assert.match(seen[1].messages[3].content, /no válidos/)
  let k = 0; const end = await runAgent({ ask: async (b) => (b.tools ? { tool_calls: [{ id: 'x', function: { name: 'huecos', arguments: '{}' } }] } : { content: 'fin ' + k }), run: () => ++k, messages: [], max: 4 }); assert.equal(end, 'fin 3')
})
test('las herramientas se describen sin pasarse de tamaño', () => { assert.ok(JSON.stringify(DEFS).length < 11400); assert.equal(toNote('### T\n* a'), '# T\n• a') })
test('avisa de lo que coincide, del examen sin plan y de lo atrasado; el resumen lo cuenta', () => {
  const c = { ...ctx([ev(1, '2026-12-12', 16, 'Clase', { e: 18 }), ev(2, '2026-12-12', 17, 'Dentista'), ev(3, '2026-12-15', 10, 'Examen de redes'), { id: 4, day: '2026-12-10', t: 'Leer', ty: 'task' }]), free: () => ['de 12:00 a 16:00'], exPlan: () => [] }
  c.exams = () => c.S.items.filter((x) => /^Examen/.test(x.t))
  assert.deepEqual(checkIns(c).map((z) => z.k), ['cl1-2-2026-12-12', 'ex3', 'lt2026-12-12'])
  assert.match(checkIns(c)[2].t, /una tarea atrasada.*¿La paso/)
  const b = brief(c); assert.match(b.t, /2 cosas con hora\.[\s\S]*de 12:00 a 16:00[\s\S]*en 3 días y no hay repasos[\s\S]*una tarea atrasada/); assert.deepEqual(b.ids, [1, 2])
  c.S.items = []; assert.match(brief(c).t, /nada pendiente/); assert.deepEqual(checkIns(c), [])
})
test('no deja decir que algo está hecho si no se ha hecho', async () => {
  for (const s of ['Hecho: he quitado todas las marcas y te he llevado a la página 2', 'He subrayado la frase', 'Hecho: he apuntado la entrega', 'Listo: gimnasio creado el lunes', 'Te he creado el plan', 'He guardado los archivos', 'Ya está apuntado', 'Evento creado: “Repaso” el martes. Tarea creada: “Entregar”', 'Vale.\n- Tarea añadida para el jueves', 'Área creada', '[Hecho: x]', '[Pediste permiso: x. Respuesta: no]']) assert.ok(claims(s), s)
  for (const s of ['Mañana tienes dos cosas', '¿Quieres que lo apunte?', 'No hay nada apuntado el martes', 'El martes lo tienes libre', 'Tienes tres tareas apuntadas', 'Tareas programadas: leer y correr', 'Listo, aquí tienes tu semana']) assert.ok(!claims(s), s)
  const lie = { content: 'Hecho: he apuntado la entrega' }, call = { tool_calls: [{ id: '1', function: { name: 'crear', arguments: '{"elementos":[]}' } }] }
  let q = [lie, call, { content: 'Hecho.' }], n = 0
  assert.equal(await runAgent({ ask: async () => q.shift(), run: () => ++n, messages: [] }), 'Hecho.'); assert.equal(n, 1)
  const gone = { content: 'No encuentro ninguna tarea de ensayo' }; q = [gone, call, gone]; n = 0; assert.equal(await runAgent({ ask: async () => q.shift(), run: () => ++n, messages: [] }), gone.content); assert.equal(n, 1)
  q = [null, { content: 'vale' }]; const sizes = []; assert.equal(await runAgent({ ask: async (b) => { sizes.push(b.messages.reduce((t, m) => t + m.content.length, 0)); const r = q.shift(); if (!r) throw new Error('grande'); return r }, run: () => {}, messages: [{ role: 'system', content: 's'.repeat(3000) }, { role: 'user', content: 'x'.repeat(40000) }] }), 'vale'); assert.ok(sizes[0] <= 16100 && sizes[1] <= 8100, sizes.join())
  q = [lie, lie]; assert.match(await runAgent({ ask: async () => q.shift(), run: () => {}, messages: [] }), /no se ha cambiado nada/)
})
test('varios archivos: cada uno es un elemento propio de su asignatura y no se repite', () => {
  const c = ctx(), T = makeTools(c); c.files = () => [{ id: 'f1', n: 'Tema 1.pdf', s: 10 }, { id: 'f2', n: 'Tema 2.pdf', s: 20 }]
  const r = T.run('guardar_archivo', { area: 'redes', escribir_apuntes: true }), N = () => c.S.areas[0].notes
  assert.deepEqual([N().length, r.todo.length, N().filter((x) => x.doc).map((x) => x.t).sort()], [3, 2, ['Tema 1', 'Tema 2']]); assert.equal(N().find((x) => x.id === 'n1').files, undefined)
  c.files = () => [{ id: 'f9', n: 'Tema 1.pdf', s: 10 }]; assert.match(T.run('guardar_archivo', { area: 'redes' }).o, /no se ha duplicado/); assert.equal(N().length, 3)
  const d = N().find((x) => x.doc); assert.match(T.run('escribir_apunte', { id: d.id, texto: 'x' }).o, /es un archivo/); assert.equal(d.b, '')
  T.run('guardar_archivo', { area: 'Biología', apunte: 'Todo junto' }); assert.deepEqual([c.S.areas[1].n, c.S.areas[1].notes.length, c.S.areas[1].notes[0].doc], ['Biología', 1, undefined])
})
test('sobre los apuntes no contesta de memoria', async () => {
  const R = [{ content: 'De memoria (p. 2)' }, { content: 'Con apuntes (p. 7)' }], saw = []
  const opt = { ask: async (b) => { saw.push(b.messages.at(-1).content); return R.shift() }, run: async () => '', messages: [{ role: 'user', content: 'q' }] }
  assert.equal(await runAgent({ ...opt, ground: async () => 'Fragmento p. 7' }), 'Con apuntes (p. 7)'); assert.match(saw[1], /Fragmento p\. 7/)
  R.push({ content: 'Mañana nada' }); assert.equal(await runAgent({ ...opt, ground: async () => null }), 'Mañana nada')
})
test('el día es el que ha dicho el usuario: si no cuadra, se devuelve una vez sin crear nada', () => {
  for (const [t, d] of [['el lunes a las seis', [1]], ['el miércoles y el sábado', [3, 6]], ['mañana por la mañana', [0]], ['pasado mañana', [1]], ['esta tarde', [6]], ['a las 8 de la mañana', []], ['los martes', [2]]]) assert.deepEqual([...saidDays(norm(t), '2026-12-12')].sort(), d, t)
  const c = ctx(), T = makeTools(c); c.asked = () => ({ id: 'm1', t: 'añade un repaso el lunes' })
  const r = T.run('crear', { elementos: [{ titulo: 'Repaso', dia: '2026-12-16' }] }); assert.match(r.o, /^Espera.*miércoles.*lunes 2026-12-14/); assert.equal(c.S.items.length, 0)
  T.run('crear', { elementos: [{ titulo: 'Repaso', dia: '2026-12-14' }] }); assert.equal(c.S.items[0].day, '2026-12-14')
  c.asked = () => ({ id: 'm2', t: 'pásalo al jueves' }); assert.match(T.run('editar', { ids: [c.S.items[0].id], dia: '2026-12-18' }).o, /^Espera/); assert.equal(c.S.items[0].day, '2026-12-14')
  T.run('editar', { ids: [c.S.items[0].id], dia: '2026-12-18' }); assert.equal(c.S.items[0].day, '2026-12-18')
})
test('buscar no se atasca con «del» ni con plurales', () => {
  const c = ctx([ev(1, '2026-12-17', 9, 'Entregar ensayo')]), T = makeTools(c)
  c.search = (q) => ({ items: c.S.items.filter((x) => q.split(' ').every((w) => norm(x.t).includes(w))), notes: [], grades: [], areas: [] })
  for (const q of ['entrega del ensayo', 'los ensayos', 'mi ensayo de filosofía']) assert.match(T.run('buscar', { texto: q }).o, /Entregar ensayo/, q)
  assert.match(T.run('buscar', { texto: 'dentista' }).o, /Nada/)
})
test('ni repasos tras el examen, ni rutinas dobles, ni tablas', () => {
  const c = ctx([ev(1, '2026-12-18', 10, 'Examen'), { id: 2, day: '2026-12-16', t: 'Repaso', ty: 'task', exam: '1' }]), T = makeTools(c)
  assert.match(T.run('editar', { ids: ['2'], dia: '2026-12-18' }).o, /No cambiado/); assert.equal(c.S.items[1].day, '2026-12-16')
  T.run('editar', { ids: ['2'], dia: '2026-12-17' }); assert.equal(c.S.items[1].day, '2026-12-17')
  T.run('rutina', { instruccion: 'prepara la semana', hora: '19:00', dias_semana: [0] }); T.run('rutina', { instruccion: 'Prepara la semana y avisa', hora: '19:00', dias_semana: [0] }); T.run('rutina', { instruccion: 'resumen de noticias', hora: '19:00', dias_semana: [0] })
  assert.deepEqual(c.S.rout.map((r) => r.t), ['Prepara la semana y avisa', 'resumen de noticias'])
  assert.equal(toNote('| Día | Hora |\n|---|:--|\n| Lunes | 17 |'), '• Día, Hora\n• Lunes, 17')
})
test('cada cosa a su asignatura: reconoce las que existen y crea las que faltan', () => {
  const A = [{ id: 'm', n: 'Matemáticas', kw: 'álgebra' }, { id: 'r', n: 'Redes de computadores' }, { id: 'h', n: 'Historia' }]
  for (const [v, id] of [['mates', 'm'], ['Mates', 'm'], ['mate', 'm'], ['MATEMATICAS', 'm'], ['algebra', 'm'], ['Matemáticas II', 'm'], ['redes', 'r'], ['Química', undefined], ['Prehistoria', undefined], ['', undefined]]) assert.equal(findArea(A, v, norm)?.id, id, v)
  assert.ok(fits(A[0], norm('Repaso de mates'), norm)); assert.ok(!fits(A[0], norm('Comprar tomates'), norm))
  const c = ctx(); c.S.areas = [{ id: 'm', n: 'Matemáticas' }]; const T = makeTools(c), by = (t) => c.S.areas.find((a) => a.id === c.S.items.find((x) => x.t === t).area)?.n
  T.run('crear', { elementos: [{ titulo: 'Repaso de mates', dia: '2026-12-14', hora: '17:00', area: 'mates' }, { titulo: 'Entregar redacción', dia: '2026-12-15', area: 'Lengua' }, { titulo: 'Deberes mates', dia: '2026-12-15', area: 'Lengua' }, { titulo: 'Dentista', dia: '2026-12-16', area: 'Personal' }] })
  assert.deepEqual(['Repaso de mates', 'Entregar redacción', 'Deberes mates', 'Dentista'].map(by), ['Matemáticas', 'Lengua', 'Matemáticas', undefined]); assert.equal(c.S.areas.length, 2)
  c.asked = () => ({ id: 'q', t: 'añade el lunes yoga y deberes de mates y de física' }); T.run('crear', { elementos: [{ titulo: 'Yoga', dia: '2026-12-14', hora: '08:00 - 09:00', area: 'Salud', nota: null, duracion_min: '90' }, { titulo: 'Problemas', dia: '2026-12-14', area: 'Física' }, { titulo: 'Leer', dia: '2026-12-14', area: 'Deberes' }] })
  assert.deepEqual([by('Yoga'), by('Problemas'), c.S.areas.length], [undefined, 'Física', 3]); assert.deepEqual([c.S.items.at(-3).s, c.S.items.at(-3).e], [8, 9.5]); c.asked = undefined
  c.setArea = (x, id) => { x.area = id || '-' }
  T.run('editar', { ids: [c.S.items[0].id], area: 'lengua' }); assert.equal(by('Repaso de mates'), 'Lengua')
  T.run('editar', { ids: [c.S.items[0].id], area: 'ninguna' }); assert.equal(c.S.items[0].area, '-')
  assert.equal(T.needs('editar_area', { area: 'lengua', eliminar: true }).rule, 'areas'); assert.equal(T.needs('editar_area', { area: 'lengua', nombre: 'x' }), null)
})
