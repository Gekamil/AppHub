import test from 'node:test'
import assert from 'node:assert/strict'
import { fitDay, WAKE, REST } from './study.js'
import { clock, splitAsk, addAsk } from './dates.js'

test('reparte con descansos, sin pisar nada y sin tocar la noche', () => {
  assert.deepEqual(fitDay([], [0.5, 0.5, 0.5, 0.5], 0.5), [9, 11.5, 15, 17.5]) // a medianoche, con el día libre
  const busy = [[10, 13], [17, 18]], durs = Array(5).fill(1), at = fitDay(busy, durs), all = [...at.map((s) => [s, s + 1]), ...busy].sort((a, b) => a[0] - b[0])
  assert.ok(at.every((s) => s >= WAKE && s + 1 <= REST)); for (let i = 1; i < all.length; i++) assert.ok(all[i][0] - all[i - 1][1] >= 0.25, JSON.stringify(all))
  assert.deepEqual(fitDay([], [1, 1], 20), [20, null]); assert.deepEqual(fitDay([], [0.5], 23.9), [null])
})
test('separa una lista escrita a mano', () => {
  assert.deepEqual(splitAsk('gimnasio a las 9, dentista a las 11:30, comer con mi madre a las 14 y estudiar redes a las 17'), ['gimnasio a las 9', 'dentista a las 11:30', 'comer con mi madre a las 14', 'estudiar redes a las 17'])
  assert.deepEqual(splitAsk('a las 9 y media yoga, a las 5 de la tarde clase y a las 8 de la noche cena'), ['a las 9:30 yoga', 'a las 17 clase', 'a las 20 cena'])
  assert.deepEqual(splitAsk('comprar pan y leche a las 9'), ['comprar pan y leche a las 9'])
  assert.deepEqual(splitAsk('comprar pan, llamar a Ana y estudiar'), ['comprar pan', 'llamar a Ana', 'estudiar'])
  assert.deepEqual(splitAsk('- gym a las 9\n- leer'), ['gym a las 9', 'leer'])
  assert.equal(clock('a las 8 de la mañana'), 'a las 8'); assert.equal(clock('a las 6 menos cuarto'), 'a las 5:45'); assert.equal(clock('a las 12 de la noche'), 'a las 12 de la noche')
})
test('entiende la orden sin IA, con y sin acentos', () => {
  const l = (q) => splitAsk(addAsk(q).t)
  assert.deepEqual(l('añádeme 4 cosas para mañana: correr a las 8 de la mañana, reunión a las 12 y media, merienda con Ana a las 6 de la tarde y cine a las 21:30'), ['para mañana  correr a las 8', 'reunión a las 12:30', 'merienda con Ana a las 18', 'cine a las 21:30'])
  for (const q of ['anademe una tarea llamar a Ana', 'Apúntame llamar a Ana', 'puedes añadir llamar a Ana', 'recuérdame llamar a Ana']) assert.deepEqual(l(q), ['llamar a Ana'], q)
  for (const q of ['qué tengo mañana', 'crea un apunte de redes', 'créame un plan de repaso']) assert.equal(addAsk(q), null, q); assert.ok(addAsk('pon el tema oscuro').weak); assert.ok(!addAsk('crea x').weak)
})
