// Descarga un calendario .ics/webcal para la app (el navegador no puede por CORS).
// Solo devuelve calendarios: comprueba que la dirección sea pública y que la respuesta sea un VCALENDAR.
import dns from 'node:dns/promises'
import net from 'node:net'

const MAX = 8 * 1024 * 1024
const privateIp = (ip) => {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase()
    if (v.startsWith('::ffff:')) return privateIp(v.slice(7))
    return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80')
  }
  const [a, b] = ip.split('.').map(Number)
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
}

export async function check(raw) {
  let u
  try { u = new URL(String(raw || '').trim().replace(/^webcal:/i, 'https:')) } catch { return null }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null
  const addrs = await dns.lookup(u.hostname, { all: true }).catch(() => [])
  if (!addrs.length || addrs.some((x) => privateIp(x.address))) return null
  return u
}

export default async function handler(req, res) {
  const u = await check(req.query?.url)
  if (!u) return res.status(400).json({ error: 'Enlace no válido' })
  try {
    // shortcut: las redirecciones no se vuelven a comprobar; si alguna vez se abre a usuarios desconocidos, seguirlas a mano
    const r = await fetch(u, { headers: { 'User-Agent': 'StudentHub-Calendar/1.0', Accept: 'text/calendar,*/*' }, signal: AbortSignal.timeout(15000) })
    if (!r.ok) return res.status(502).json({ error: 'HTTP ' + r.status })
    const len = Number(r.headers.get('content-length') || 0)
    if (len > MAX) return res.status(413).json({ error: 'Demasiado grande' })
    const txt = await r.text()
    if (txt.length > MAX || !/BEGIN:VCALENDAR/.test(txt)) return res.status(422).json({ error: 'No es un calendario' })
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
    res.setHeader('Cache-Control', 's-maxage=300')
    return res.status(200).send(txt)
  } catch (e) {
    return res.status(504).json({ error: 'No se pudo descargar' })
  }
}
