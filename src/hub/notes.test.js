process.env.TZ = 'Europe/Madrid'
import test from 'node:test'
import assert from 'node:assert/strict'
import { toHtml, toText, plain } from './rich.js'
import { planStudy } from './study.js'
// árbol mínimo a partir del HTML que genera toHtml
function dom(html) {
  const root = { nodeName: 'ROOT', childNodes: [] }, st = [root], un = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
  for (const [, end, tag, text] of html.matchAll(/<(\/?)(\w+)>|([^<]+)/g)) {
    if (text) st.at(-1).childNodes.push({ nodeType: 3, nodeName: '#text', nodeValue: un(text), childNodes: [] })
    else if (end) st.pop()
    else { const n = { nodeName: tag.toUpperCase(), childNodes: [] }; st.at(-1).childNodes.push(n); if (tag !== 'br') st.push(n) }
  }
  return root
}
test('el texto con formato se guarda y vuelve igual', () => {
  for (const s of ['hola', 'uno\n\ndos', '# Tema 1\n**Clave** y *matiz*\n• a\n• b **c**\nfin', '2*3*4 = 24 y a < b & c', '==ojo== con `x_y_z`', '  con sangría\n- guion'])
    assert.equal(toText(dom(toHtml(s))), s)
  assert.equal(toHtml('<img onerror=1>'), '<div>&lt;img onerror=1&gt;</div>')
  assert.equal(plain('# T\n**a** ==b== *c*'), 'T\na b c')
})
test('lo que escribe el navegador: primera línea suelta y marcas con espacios', () =>
  assert.equal(toText(dom('hola<div><b>una </b>dos</div><div><br></div><div>fin</div>')), 'hola\n**una** dos\n\nfin'))
test('plan de repaso: reparte temas, acaba con un repaso general y esquiva lo ocupado', () => {
  const p = planStudy({ day: '2026-12-18', topics: ['Tema 1', 'Tema 2'], name: 'Redes', dur: 1, today: '2026-12-12', busy: (k) => (k === '2026-12-14' ? [[16, 18.1]] : k === '2026-12-15' ? [[16, 21]] : []) })
  assert.deepEqual(p.map((x) => [x.day.slice(8), x.t, x.s]), [['13', 'Repasar Tema 1', 10], ['14', 'Repasar Tema 2', 18.25], ['15', 'Repasar Tema 1', undefined], ['16', 'Repasar Tema 2', 17], ['17', 'Repaso general: Redes', 17]])
  assert.deepEqual(planStudy({ day: '2026-12-18', name: 'R', freq: 'a', today: '2026-12-12', busy: () => [] }).map((x) => x.day.slice(8)), ['13', '15', '17'])
  assert.equal(planStudy({ day: '2026-12-13', name: 'R', today: '2026-12-12', busy: () => [] }).length, 0)
})
