import test from 'node:test'
import assert from 'node:assert/strict'
import { linesOf, pagesOf, sections, chunks, rank, spread, readQuiz, covers, honest, docIn, strange, findQuote, quoteIn, proof, joinRects, pageRange, rangeName, numbersOf, pageNo, pagesAt, accents } from './docs.js'

const it = (str, h, y, hasEOL = true) => ({ str, transform: [h, 0, 0, h, 0, y], hasEOL })
const page = (t, n, ...body) => linesOf([it('Biología 2º', 8, 800), it(t, 18, 760), ...body.map((b, i) => it(b, 11, 700 - i * 14)), it('Página ' + n, 8, 20)])

test('saca los apartados por el tamaño de letra y quita cabeceras y pies', () => {
  assert.deepEqual(linesOf([it('Hola ', 11, 100, false), it('mundo', 11, 100, false), it('otra', 11, 80)]).map((l) => l.s), ['Hola mundo', 'otra'])
  const P = pagesOf([page('La célula', 1, 'La célula es la unidad básica de los seres vivos.', '1.2 Orgánulos celulares', 'Los orgánulos son partes de la célula.'), page('La mitosis', 2, 'La mitosis divide el núcleo en dos iguales.'), page('La meiosis', 3, 'La meiosis produce cuatro células haploides.'), page('La meiosis', 4, 'Ocurre en las gónadas de los animales.')])
  assert.equal(P[1], '# La mitosis\nLa mitosis divide el núcleo en dos iguales.')
  assert.deepEqual(sections(P), [{ t: 'La célula', p: 1 }, { t: '1.2 Orgánulos celulares', p: 1 }, { t: 'La mitosis', p: 2 }, { t: 'La meiosis', p: 3 }])
  const C = chunks({ n: 'Tema 1', ref: ['a', 'n'], pages: P })
  assert.deepEqual([rank(C, '¿dónde ocurre la meiosis?')[0].p, rank(C, 'orgánulo')[0].t.includes('1.2 Orgánulos'), rank(C, 'volcanes').length], [4, true, 0])
})
test('las citas inventadas se quitan y las buenas se quedan', () => {
  const P = new Set([7])
  assert.equal(honest('El trust fusiona empresas.\n\n*(Tema 3, p. 2)*', P), 'El trust fusiona empresas.')
  assert.equal(honest('Lo pactan (Tema 3, p. 7) y ya (son dos).', P), 'Lo pactan (Tema 3, p. 7) y ya (son dos).')
  const c = { n: 'Tema 3', s: '3.6 Monopolios', t: 'El cártel pacta precios, el trust fusiona empresas y el holding controla acciones.' }
  assert.equal(covers(c, '¿qué diferencia hay entre trust y holding?') > 0.6, true); assert.equal(covers(c, 'qué tengo mañana por la tarde') < 0.3, true)
})
test('detecta los nombres que no estaban en el original', () => assert.deepEqual(strange('# Siderurgia\n- **1709**: **Abram Darwin** usó coque y Henry Cort la locomotORA', 'Abraham Darby empleó coque; Henry Cort; la locomotora'), ['Darwin']))
test('encuentra la frase que hay que marcar aunque esté partida en líneas', () => {
  const I = ['La célula es la uni-', 'dad básica', ' ', 'de los seres vivos. Otra cosa.'].map((str) => ({ str }))
  assert.deepEqual(quoteIn(I, '«La unidad basica de los seres vivos»').map((r) => [r.i, r.a > 0, r.b < 1]), [[0, true, false], [1, false, false], [3, false, true]])
  assert.deepEqual([findQuote('El trust fusiona empresas enteras', 'trust fusiona empresas rivales'), findQuote('El trust', 'la mitosis divide')], [[3, 25], null])
})
test('encuentra la frase que respalda la respuesta y no se inventa ninguna', () => {
  const P = ['# Vapor\nJames Watt patentó en 1769 el condensador separado,\nque redujo el consumo de carbón. El ferrocarril llegó después a toda Inglaterra.', 'El cártel pacta precios entre empresas independientes. El trust fusiona empresas enteras.']
  assert.equal(proof(P, 'por qué fue importante Watt', 'Añadió un condensador separado a la máquina de vapor y redujo el consumo de carbón.').q, 'James Watt patentó en 1769 el condensador separado, que redujo el consumo de carbón.')
  assert.equal(proof(P, 'qué es un trust', 'Un trust fusiona empresas enteras en una sola.').p, 2)
  assert.equal(proof(P, 'gracias', '¡De nada! ¿Seguimos con otra cosa?'), null)
})
test('une los trozos seleccionados de una misma línea y no mezcla líneas', () => {
  assert.deepEqual(joinRects([[10, 5, 20, 2], [30.5, 5.1, 10, 2], [10, 8, 30, 2]]), [[10, 5, 30.5, 2.1], [10, 8, 30, 2]])
})
test('sabe de qué documento hablas', () => {
  const N = ['Tema 3 Revolución Industrial', 'Tema 13 La Guerra Fría', 'Guerra Civil escaneado']
  assert.deepEqual(['Resumen Tema 3', 'resumen del tema 13', 'resume la guerra civil', 'resumen del tema 5', 'Plan de estudio semanal', 'Lista de la compra'].map((t) => docIn(t, N)), [0, 1, 2, null, null, null])
})
test('un texto largo se trocea sin perder nada y el test lo recorre entero', () => {
  const C = chunks({ n: 'x', pages: Array.from({ length: 40 }, (_, i) => `# Parte ${i}\n` + `frase número ${i} con contenido suficiente. `.repeat(30)) })
  assert.ok(C.every((c) => c.t.length <= 901)); assert.ok(C.reduce((s, c) => s + c.t.length, 0) > 40 * 1200)
  const G = spread(C, 3), ps = G.flat().map((c) => c.p); assert.equal(G.length, 3); assert.ok(Math.min(...ps) < 3 && Math.max(...ps) > 35)
  assert.ok(G.every((g) => g.reduce((s, c) => s + c.t.length, 0) <= 5400)); assert.equal(spread(C.slice(0, 1), 3).length >= 1, true)
})
test('del test solo pasan las preguntas bien hechas y que están en los apuntes', () => {
  const F = [{ n: 'Tema 5', ref: ['a', 'n'], p: 3, s: '', t: 'La meiosis produce cuatro células haploides a partir de una diploide.' }], k = 'produce cuatro células haploides'
  const ok = { q: '¿Cuántas células produce la meiosis?', o: ['Cuatro', 'Dos', 'Una', 'Ocho'], c: 0, x: 'Son cuatro.', f: 1, k }
  const r = readQuiz('```json\n' + JSON.stringify({ p: [ok, ok, { ...ok, q: 'b', c: 7 }, { ...ok, q: 'c', o: ['Dos', 'dos', 'a', 'b'] }, { ...ok, q: 'd', k: 'los volcanes expulsan lava ardiente' }, { ...ok, q: 'e', o: ['x'] }, { ...ok, q: '¿Cuántas células hay según el fragmento 1?' }] }) + '\n```', 'test', F)
  const why = (x) => readQuiz(JSON.stringify({ p: [{ ...ok, x }] }), 'test', F)[0].x
  assert.deepEqual(['El fragmento detalla que son cuatro.', 'Duración en fragmento 2', 'Son cuatro, según el fragmento 1.', 'El fragmento de Okazaki es corto.'].map(why), ['El texto detalla que son cuatro.', 'Duración', 'Son cuatro.', 'El fragmento de Okazaki es corto.'])
  assert.equal(r.length, 1); assert.equal(r[0].o[r[0].c], 'Cuatro'); assert.deepEqual(r[0].s, ['a', 'n', 3, 'Tema 5'])
  assert.equal(readQuiz('{"p":[{"q":"Meiosis","r":"División en cuatro","f":9,"k":"' + k + '"}]}', 'tarjetas', F)[0].r, 'División en cuatro'); assert.deepEqual(readQuiz('no sé', 'vf', F), [])
})
test('entiende qué páginas se piden', () => {
  for (const q of ['hazme un test de la página 120 a la página 180', 'test de las páginas 120-180', 'preguntas de la pág. 120 hasta la 180', 'un test de la 120 a la 180 páginas', 'hazme 10 preguntas de págs 120 a 180', 'desde la 120 hasta la 180, páginas del pdf', 'test entre las páginas 120 y 180']) assert.deepEqual(pageRange({}, q), [120, 180], q)
  for (const q of ['hazme un test de 10 a 20 preguntas', 'un test del tema 3', 'resume esta página', 'haz de 10 a 20 preguntas de esta página', 'estudiar de 10 a 12', 'mira las páginas 3 y 8']) assert.equal(pageRange({}, q), null, q)
  assert.deepEqual(pageRange({ desde_pagina: 9, hasta_pagina: 4 }, 'páginas 1 a 2'), [4, 9]); assert.deepEqual(pageRange({ desde_pagina: 300 }), [300, Infinity]); assert.deepEqual(pageRange({ hasta_pagina: 12 }), [1, 12])
  assert.equal(rangeName([3, 3]), 'p. 3')
})
test('manda el número impreso en la hoja cuando no es la posición en el PDF', () => {
  const pg = (n) => [{ s: 'Cabecera', h: 10 }, { s: 'texto', h: 10 }, { s: 'más texto 12,5', h: 10 }, ...(n ? [{ s: String(n), h: 10 }] : [])], book = [...Array(12)].map(() => pg()).concat([...Array(60)].map((_, i) => pg(i % 7 === 3 ? 0 : i + 1))), N = numbersOf(book)
  assert.deepEqual(N, [[1, 12]]); assert.equal(pageNo(N, 42), 30); assert.equal(pageNo(N, 3), '3 del PDF'); assert.deepEqual(pagesAt(N, [30, 40], 72), [42, 52]); assert.deepEqual(pagesAt(N, [50, 90], 72), [62, 72])
  assert.deepEqual(numbersOf([...Array(40)].map((_, i) => pg(i + 1))), []); assert.deepEqual(numbersOf([...Array(40)].map(() => pg())), [])
  assert.deepEqual(numbersOf([...Array(60)].map((_, i) => pg(i % 30 + 1))), [])
  const follow = numbersOf([...Array(33)].map((_, i) => pg(i + 117))); assert.deepEqual(pagesAt(follow, [120, 125], 33), [4, 9]); assert.deepEqual(pagesAt(follow, [5, 10], 33), [5, 10])
  assert.deepEqual(pagesAt([], [390, 460], 400), [390, 400]); assert.equal(pagesAt([], [500, 520], 400)[0], 500); assert.deepEqual(pagesAt(undefined, [3, Infinity], 9), [3, 9])
})
test('junta las tildes sueltas de los PDF de LaTeX', () => assert.equal(accents('´Indice de estad´ıstica, a˜no y n´umero 4’5'), 'Índice de estadística, año y número 4’5'))
