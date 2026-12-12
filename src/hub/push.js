// Entrega de avisos. Android: los programa el propio móvil. Navegador con cuenta: los manda el servidor aunque la app esté cerrada.
// Sin cuenta (o si el navegador no puede): solo con la app abierta, desde tickNotices.
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { idToken } from '../services/firebase'

const native = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('LocalNotifications')
const canPush = !Capacitor.isNativePlatform() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol === 'https:'
const KEY = 'hub_push' // { uid, sig } de lo último que guardó el servidor
let timer = null, plan = [], sound = false, remote = false
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch (e) { return {} } }
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

// granted, denied, default o none (no existe aquí)
let state = native ? 'default' : 'Notification' in window ? Notification.permission : 'none'
export const permission = () => state
if (native) LocalNotifications.checkPermissions().then((p) => { state = p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'default' }).catch(() => {})
export async function askPermission() {
  if (native) { const p = await LocalNotifications.requestPermissions(); return (state = p.display === 'granted' ? 'granted' : 'denied') }
  if (state === 'none') return state
  return (state = await Notification.requestPermission())
}
// en Android hace falta el service worker: allí new Notification falla
export async function show(t, b, tag, loud = sound) {
  if (native) { await channels(); return LocalNotifications.schedule({ notifications: [{ id: hash(tag), title: t, body: b, channelId: loud ? 'alarma' : 'avisos' }] }) }
  const o = { body: b, icon: '/logo.png', badge: '/logo.png', tag, silent: !loud, requireInteraction: loud }
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => null)
  if (reg?.active) return reg.showNotification(t, o)
  new Notification(t, o)
}
const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) || 1 }
let made = null
const channels = () => (made ||= Promise.all([
  LocalNotifications.createChannel({ id: 'avisos', name: 'Avisos', importance: 3, vibration: true }),
  LocalNotifications.createChannel({ id: 'alarma', name: 'Avisos con sonido', importance: 5, vibration: true }),
]).catch(() => { made = null }))

let last = ''
async function toNative(list) {
  const sig = JSON.stringify([sound, list])
  if (sig === last) return
  last = sig
  await channels()
  const old = await LocalNotifications.getPending()
  if (old.notifications.length) await LocalNotifications.cancel({ notifications: old.notifications.map((n) => ({ id: n.id })) })
  if (list.length) await LocalNotifications.schedule({ notifications: list.map((p) => ({ id: hash(p.g), title: p.t, body: p.b, channelId: sound ? 'alarma' : 'avisos', schedule: { at: new Date(p.at), allowWhileIdle: true } })) })
}
async function toServer(list, uid) {
  const sig = JSON.stringify([uid, sound, list])
  if (read().sig === sig) return true
  const token = await idToken()
  if (!token) return false
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    const { key } = await (await fetch('/api/push')).json()
    if (!key) return false
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) })
  }
  const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ sub, sound, plan: list }) })
  if (r.ok) localStorage.setItem(KEY, JSON.stringify({ uid, sig }))
  return r.ok
}
// make() calcula el plan; se espera un poco para juntar varios cambios seguidos
export function planPush(make, { uid, guest, loud }, wait = 4000) {
  clearTimeout(timer)
  timer = setTimeout(async () => {
    plan = make(); sound = loud
    if (state !== 'granted') return
    try { if (native) { await toNative(plan); remote = true } else remote = !guest && canPush && (await toServer(plan, uid)) } catch (e) { remote = false }
  }, wait)
}
const done = new Set()
export function tickNotices(now = Date.now()) {
  if (remote || state !== 'granted') return
  for (const p of plan) if (p.at <= now && p.at > now - 9e4 && !done.has(p.g + p.at)) { done.add(p.g + p.at); show(p.t, p.b, p.g).catch(() => {}) }
}
// al salir de la cuenta este dispositivo deja de recibir sus avisos
export async function stopPush() {
  clearTimeout(timer); plan = []; remote = false
  try {
    if (native) return await toNative([])
    localStorage.removeItem(KEY)
    await (await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription())?.unsubscribe()
  } catch (e) {}
}
export const withAppClosed = (guest) => native || (canPush && !guest)
