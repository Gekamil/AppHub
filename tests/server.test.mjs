// El servidor de Render no da cuentas a nadie y WhatsApp está cerrado sin la sesión del dueño
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
process.env.WA_OWNER_EMAIL = 'dueno@t.es'
const { handleBaileysApiRoute } = await import('../server/whatsapp-bridge.js')
const { verifyIdToken } = await import('../server/id-token.js')
const srv = http.createServer((q, r) => handleBaileysApiRoute(q, r) || r.writeHead(404).end()).listen(0)
const U = `http://127.0.0.1:${srv.address().port}`
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const claims = { aud: 'apphub-662ff', iss: 'https://securetoken.google.com/apphub-662ff', sub: 'x', email: 'dueno@t.es', email_verified: true, iat: 1, exp: 9e9 }

test('las rutas de cuentas ya no existen', async () => {
  for (const p of ['/api/user/data?email=a@b.c', '/api/user/sync', '/api/auth/register', '/api/auth/login', '/api/auth/delete', '/api/shared-calendars/get', '/api/proxy-ics?url=http://127.0.0.1'])
    assert.equal((await fetch(U + p, { method: 'POST', body: '{}' })).status, 410, p)
})
test('WhatsApp rechaza a cualquiera sin la sesión del dueño', async () => {
  for (const t of ['', 'x', `${b64({ alg: 'none' })}.${b64(claims)}.`, `${b64({ alg: 'RS256', kid: 'no' })}.${b64(claims)}.AAAA`])
    assert.equal((await fetch(U + '/api/baileys/status', { headers: { Authorization: 'Bearer ' + t } })).status, 403)
  assert.equal(await verifyIdToken(''), null)
})
test('el resto sigue respondiendo', async () => assert.equal((await fetch(U + '/api/ping')).status, 200))
