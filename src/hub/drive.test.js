import test from 'node:test'
import assert from 'node:assert/strict'
process.env.GOOGLE_CLIENT_ID = 'cid'; process.env.GOOGLE_CLIENT_SECRET = 'sec'
const { makeHandler, seal, unseal } = await import('../../api/drive.js')
const h = makeHandler(async (t) => (t ? { sub: t } : null))
const call = async (method, { q = {}, who = '', body } = {}) => {
  const out = { head: {} }, res = { setHeader: (k, v) => { out.head[k] = v }, status: (s) => { out.s = s; return res }, json: (j) => { out.j = j; return res }, end: () => res }
  await h({ method, query: q, headers: { authorization: 'Bearer ' + who }, body }, res)
  return out
}
const google = (j, ok = true) => { globalThis.fetch = async () => ({ ok, json: async () => j }) }
const SCOPE = 'https://www.googleapis.com/auth/drive.file'

test('conectar: ida, vuelta y acceso; el permiso va cifrado', async () => {
  const a = await call('POST', { who: 'ana', body: { op: 'start', from: 'https://freestudentapphub.onrender.com' } })
  const state = new URL(a.j.url).searchParams.get('state')
  google({ refresh_token: 'r3fr3sh', scope: SCOPE })
  const b = await call('GET', { q: { state, code: 'c' } }), [site, key] = b.head.Location.split('/#drive=')
  assert.equal(b.s, 302); assert.equal(site, 'https://freestudentapphub.onrender.com')
  assert.ok(!Buffer.from(key, 'base64url').toString('latin1').includes('r3fr3sh'))
  google({ access_token: 'at', expires_in: 3599 })
  assert.deepEqual((await call('POST', { who: 'ana', body: { op: 'token', key } })).j, { t: 'at', s: 3599 })
  assert.equal((await call('POST', { who: 'otro', body: { op: 'token', key } })).s, 410) // el de otra persona no vale
  assert.equal((await call('POST', { body: { op: 'token', key } })).s, 401)
})
test('no se fía de destinos ajenos, estados falsos o caducados ni de un permiso a medias', async () => {
  const a = await call('POST', { who: 'ana', body: { op: 'start', from: 'https://malo.example' } })
  const state = new URL(a.j.url).searchParams.get('state')
  assert.equal(unseal(state).from, 'https://studenthub-design.vercel.app')
  const no = async (q) => assert.match((await call('GET', { q })).head.Location, /^https:\/\/studenthub-design\.vercel\.app\/#drive=no$/)
  google({ refresh_token: 'r', scope: 'otro' }); await no({ state, code: 'c' })
  google({ refresh_token: 'r', scope: SCOPE })
  await no({ state: 'falso', code: 'c' }); await no({ state, error: 'access_denied' })
  await no({ state: seal({ k: 'go', u: 'ana', at: Date.now() - 1e6, from: 'https://studenthub-design.vercel.app' }), code: 'c' })
  assert.equal((await call('POST', { who: 'ana', body: { op: 'token', key: state } })).s, 410) // un estado no sirve de llave
})
test('un fallo pasajero de Google no obliga a conectar otra vez; un permiso retirado sí', async () => {
  const key = seal({ k: 'key', u: 'ana', r: 'r' }), t = () => call('POST', { who: 'ana', body: { op: 'token', key } })
  google({ error: 'internal_failure' }, false); assert.equal((await t()).s, 502)
  google({ error: 'invalid_grant' }, false); assert.equal((await t()).s, 410)
})
test('sin configurar, la app sigue como antes', async () => {
  const id = process.env.GOOGLE_CLIENT_ID; delete process.env.GOOGLE_CLIENT_ID
  assert.deepEqual((await call('GET')).j, { on: false }); process.env.GOOGLE_CLIENT_ID = id
})
