// Conexión con el Google Drive de cada persona. El servidor no guarda nada: el permiso que da Google vuelve cifrado
// (solo se abre aquí) y cada cuenta guarda el suyo. Con él se piden accesos de una hora para subir y abrir archivos.
import crypto from 'node:crypto'
import { verifyIdToken } from '../server/id-token.js'

const HOME = 'https://studenthub-design.vercel.app', BACK = HOME + '/api/drive'
const SITES = [HOME, 'https://freestudentapphub.onrender.com']
const SCOPE = 'https://www.googleapis.com/auth/drive.file' // solo lo que crea la propia app
const env = () => ({ id: process.env.GOOGLE_CLIENT_ID?.trim(), secret: process.env.GOOGLE_CLIENT_SECRET?.trim() })
const key = () => crypto.createHash('sha256').update('hub-drive:' + env().secret).digest()

export function seal(o) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(), iv), b = Buffer.concat([c.update(JSON.stringify(o)), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), b]).toString('base64url')
}
export function unseal(s) {
  try {
    const b = Buffer.from(String(s || ''), 'base64url'), d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12), { authTagLength: 16 })
    d.setAuthTag(b.subarray(12, 28))
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]))
  } catch (e) { return null }
}
const google = async (body) => {
  const { id, secret } = env(), r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: id, client_secret: secret, ...body }), signal: AbortSignal.timeout(15000) })
  return { ok: r.ok, ...(await r.json().catch(() => ({}))) }
}

export function makeHandler(verify) {
  return async (req, res) => {
    const { id, secret } = env(), q = req.query || {}
    res.setHeader('Cache-Control', 'no-store')
    // la app también se abre desde Render y desde las apps instaladas; lo que protege es la sesión, no el origen
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    if (req.method === 'OPTIONS') return res.status(204).end()
    if (!id || !secret) return res.status(req.method === 'GET' ? 200 : 503).json({ on: false })

    // Google devuelve aquí a la persona. Lo cifrado va tras la almohadilla, que no llega a ningún servidor
    if (req.method === 'GET' && q.state) {
      const st = unseal(q.state), ok = st?.k === 'go' && Date.now() - st.at < 9e5
      const end = (v) => { res.setHeader('Location', (ok ? st.from : HOME) + '/#drive=' + v); return res.status(302).end() }
      if (!ok || !q.code) return end('no')
      try {
        const g = await google({ grant_type: 'authorization_code', code: String(q.code), redirect_uri: BACK })
        if (!g.refresh_token || !String(g.scope).split(' ').includes(SCOPE)) { console.error('[drive] sin permiso:', g.error || 'incompleto'); return end('no') }
        return end(seal({ k: 'key', u: st.u, r: g.refresh_token }))
      } catch (e) { console.error('[drive]', e.name); return end('no') }
    }
    if (req.method === 'GET') return res.status(200).json({ on: true })
    if (req.method !== 'POST') return res.status(405).end()

    const who = await verify((req.headers.authorization || '').replace(/^Bearer /, '')), b = req.body || {}
    if (!who) return res.status(401).json({ error: 'sesion' })
    if (b.op === 'start') {
      const state = seal({ k: 'go', u: who.sub, at: Date.now(), from: SITES.includes(b.from) ? b.from : HOME })
      return res.status(200).json({ url: 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id, redirect_uri: BACK, response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent select_account', state }) })
    }
    const k = unseal(b.key)
    if (k?.k !== 'key' || k.u !== who.sub) return res.status(410).json({ error: 'conectar' })
    try {
      const g = await google({ grant_type: 'refresh_token', refresh_token: k.r })
      if (g.access_token) return res.status(200).json({ t: g.access_token, s: g.expires_in || 3600 })
      // solo si Google dice que el permiso ya no vale hay que volver a conectar; lo demás es pasajero
      return res.status(g.error === 'invalid_grant' ? 410 : 502).json({ error: g.error === 'invalid_grant' ? 'conectar' : 'google' })
    } catch (e) { return res.status(502).json({ error: 'google' }) }
  }
}
export default makeHandler(verifyIdToken)
