// Avisos con la app cerrada. Cada dispositivo manda lo que le toca en los próximos días y queda en un único
// programador de Vercel (un sitio fijo por dispositivo: mandar otro plan sustituye al anterior).
import crypto from 'node:crypto'
import { verifyIdToken } from '../server/id-token.js'
import { Schedules } from '@vercel/schedules'
import { arrange, cleanPlan, okEndpoint } from './push-run.js'

const id = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 32)

export default async function handler(req, res) {
  if (req.method === 'GET') return res.status(200).json({ key: process.env.VAPID_PUBLIC_KEY || '' })
  if (req.method !== 'POST') return res.status(405).end()
  const who = await verifyIdToken((req.headers.authorization || '').replace(/^Bearer /, ''))
  if (!who) return res.status(401).json({ error: 'Inicia sesión' })
  const { sub, plan, sound } = req.body || {}
  if (!okEndpoint(sub?.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return res.status(400).json({ error: 'Dispositivo no válido' })
  const namespace = 'u' + id(who.sub), name = 'd' + id(sub.endpoint), dev = { sub: { endpoint: sub.endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } }, sound: !!sound }
  try {
    const { data } = await Schedules.list({ namespace, limit: 100 })
    if (!data.some((s) => s.name === name) && data.length >= 10) { const old = [...data].sort((a, b) => a.updatedAt - b.updatedAt)[0]; await Schedules.delete({ namespace, name: old.name }).catch(() => {}) }
    await arrange({ namespace, name, dev, plan: cleanPlan(plan) })
    return res.status(200).json({ ok: true })
  } catch (e) {
    console.error('[avisos]', e.code || e.name, e.message)
    return res.status(503).json({ error: 'No se pudieron programar los avisos' })
  }
}
