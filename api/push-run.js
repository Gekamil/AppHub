// Despierta poco antes de cada aviso (el programador gratuito llega hasta 15 min tarde), lo deja en la cola
// para su minuto exacto y se vuelve a programar con lo que queda.
import { sendNotification } from 'web-push'
import { Schedules } from '@vercel/schedules'
import { send, handleCallback } from '@vercel/queue'

const TOPIC = 'avisos', EARLY = 17 * 6e4, SOON = 19 * 6e4
const HOSTS = /^(fcm\.googleapis\.com|[\w.-]+\.push\.services\.mozilla\.com|updates\.push\.services\.mozilla\.com|[\w.-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/
export const okEndpoint = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && HOSTS.test(x.hostname) } catch { return false } }
const str = (v, n) => String(v ?? '').slice(0, n)
// lo que llega del navegador: solo lo futuro, ordenado y sin pasar de 16 KB
export function cleanPlan(plan, now = Date.now()) {
  const l = (Array.isArray(plan) ? plan : []).filter((p) => Number.isFinite(p?.at) && p.at > now && p.at < now + 15 * 864e5).slice(0, 200)
    .map((p) => ({ at: Math.round(p.at), t: str(p.t, 90), b: str(p.b, 120), g: str(p.g, 60) })).sort((a, b) => a.at - b.at)
  let size = 0
  return l.filter((p) => (size += Buffer.byteLength(JSON.stringify(p)) + 1) < 13000)
}
export function split(plan, now = Date.now()) {
  const soon = plan.filter((p) => p.at <= now + SOON), later = plan.filter((p) => p.at > now + SOON)
  return { soon, later, wake: later.length ? new Date(Math.max(now + 12e4, later[0].at - EARLY)).toISOString().slice(0, 16) : null }
}
export async function arrange({ namespace, name, dev, plan }) {
  const { soon, later, wake } = split(plan)
  await Schedules.delete({ namespace, name }).catch((e) => { if (e.code !== 'not_found') throw e })
  if (wake) await Schedules.create({ namespace, name, target: { topic: TOPIC }, expression: { type: 'single', at: wake }, payload: { namespace, name, dev, plan: later } })
  // la misma clave dos veces solo se entrega una: cambiar otra cosa no repite el aviso
  for (const p of soon) await send(TOPIC, { push: p, dev }, { delaySeconds: Math.max(0, Math.round((p.at - Date.now()) / 1000)), retentionSeconds: 86400, idempotencyKey: `${name}-${p.g}-${p.at}`.replace(/[^\w-]/g, '_') })
}

export const POST = handleCallback(async (m) => {
  if (m.payload) { const { plan, ...r } = m.payload; return arrange({ ...r, plan: plan.filter((p) => p.at > Date.now() - 6e5) }) }
  const { push: p, dev } = m
  if (!p || !okEndpoint(dev?.sub?.endpoint) || Date.now() - p.at > 18e5) return // más de media hora tarde ya no sirve
  const vapidDetails = { subject: 'https://studenthub-design.vercel.app', publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY }
  try { await sendNotification(dev.sub, JSON.stringify({ t: p.t, b: p.b, g: p.g, s: dev.sound }), { TTL: 1800, urgency: 'high', vapidDetails }) }
  catch (e) { if (![400, 403, 404, 410, 413].includes(e.statusCode)) throw e } // el dispositivo ya no existe: no insistir
}, { retry: (e, meta) => (meta.deliveryCount > 5 ? { acknowledge: true } : { afterSeconds: 20 * meta.deliveryCount }) })
