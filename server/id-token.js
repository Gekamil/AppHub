// Comprueba un token de Firebase Auth con las claves públicas de Google, sin dependencias.
import crypto from 'node:crypto'
const PROJECT = 'apphub-662ff'
let keys = { at: 0, map: {} }
export async function verifyIdToken(token) {
  try {
    const [h, p, sig] = String(token || '').split('.')
    const head = JSON.parse(Buffer.from(h, 'base64url')), c = JSON.parse(Buffer.from(p, 'base64url')), now = Date.now() / 1000
    if (head.alg !== 'RS256' || c.aud !== PROJECT || c.iss !== `https://securetoken.google.com/${PROJECT}` || !c.sub || !(c.exp > now) || !(c.iat < now + 60)) return null
    if (Date.now() - keys.at > 36e5) keys = { at: Date.now(), map: await (await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com')).json() }
    const key = keys.map[head.kid]
    return key && crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), key, Buffer.from(sig, 'base64url')) ? c : null
  } catch (e) { return null }
}
