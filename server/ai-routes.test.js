import test from 'node:test'
import assert from 'node:assert/strict'
import { aiRoutes } from './ai-routes.js'

const hosts = (r) => r.map((x) => new URL(x.url).host.split('.').at(-2))
const env = { GROQ_API_KEY: 'a', CEREBRAS_API_KEY: 'b', OPENROUTER_API_KEY: 'c' }

test('solo con Groq todo sigue como antes', () => {
  assert.equal(aiRoutes({}, false, { GROQ_API_KEY: 'a' }).length, 5)
  assert.equal(aiRoutes({}, true, { GROQ_API_KEY: 'a' }).length, 3)
})
test('los demás entran tras los modelos buenos de Groq, cada uno con su clave', () => {
  const r = aiRoutes({}, true, env)
  assert.deepEqual(hosts(r), ['groq', 'groq', 'groq', 'cerebras', 'openrouter'])
  assert.deepEqual(r.map((x) => x.key), ['a', 'a', 'a', 'b', 'c'])
  assert.equal(r.at(-1).extra.provider.data_collection, 'deny')
})
test('las fotos no van a un modelo que solo lee texto', () => {
  assert.ok(!hosts(aiRoutes({ messages: [{ role: 'user', content: [{ type: 'image_url' }] }] }, true, env)).includes('cerebras'))
})
