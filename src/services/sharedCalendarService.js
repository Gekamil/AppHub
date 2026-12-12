// Calendarios compartidos: un documento por código en Firestore. La fusión de cambios está en src/hub/store.js.
import { db } from './firebaseConfig'
import { doc, getDoc } from 'firebase/firestore'

// Generar código único y amigable tipo: HUB-CAL-8F42-9D17
export function generateShareCode() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ' // 32
  const r = [...crypto.getRandomValues(new Uint8Array(8))].map((n) => chars[n % 32]).join('')
  return `HUB-CAL-${r.slice(0, 4)}-${r.slice(4)}`
}

// Limpiar y normalizar códigos pegados por el usuario
export function normalizeShareCode(rawInput) {
  if (!rawInput) return ''
  let str = rawInput.trim()
  // Si pegó una URL completa tipo https://.../?connectCode=HUB-CAL-XXXX-YYYY
  const urlMatch = str.match(/[?&]connectCode=([a-zA-Z0-9_-]+)/i)
  if (urlMatch) {
    str = urlMatch[1]
  }
  return str.toUpperCase().trim()
}


export async function fetchSharedCalendar(shareCode) {
  const code = normalizeShareCode(shareCode)
  const snap = /^HUB-CAL-[A-Z0-9]+-[A-Z0-9]+$/.test(code) ? await getDoc(doc(db, 'shared_calendars', code)) : null
  if (!snap?.exists() || !snap.data().calendar) throw new Error(`No hay ningún calendario con el código "${code}". Comprueba que esté bien escrito.`)
  return snap.data()
}
