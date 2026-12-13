// Un documento de Firestore admite 1 MB. Los datos de la cuenta van comprimidos en un solo campo `z` (ocupan unas 10 veces menos).
// shortcut: todo en un documento, hasta 1 MB ya comprimido; si algún día no cabe, repartirlo en varios como las fotos
export const BIG = ['tasks', 'calendars', 'roles', 'categories', 'hubPrefs', 'meta']
const through = (data, t) => new Response(new Blob([data]).stream().pipeThrough(t))
const pick = (d) => Object.fromEntries(BIG.filter((k) => d[k] !== undefined).map((k) => [k, d[k]]))

export async function pack(d) {
  const z = new Uint8Array(await through(JSON.stringify(pick(d)), new CompressionStream('gzip')).arrayBuffer())
  if (z.length > 1e6) throw Object.assign(new Error('too-big'), { code: 'invalid-argument' })
  return z
}
// `legacy`: lo que una versión anterior haya dejado sin comprimir al lado; se fusiona, nunca se ignora
export async function unpack(d) {
  if (!d?.z) return d
  const { z, ...rest } = d, old = pick(rest)
  for (const k of BIG) delete rest[k]
  const all = JSON.parse(await through(z.toUint8Array ? z.toUint8Array() : z, new DecompressionStream('gzip')).text())
  return { ...rest, ...all, ...(Object.keys(old).length ? { legacy: old } : {}) }
}

// Guarda en este dispositivo. Si no cabe, quita primero lo que se puede volver a conseguir y las copias automáticas más antiguas
export function put(key, value) {
  const ls = localStorage, full = () => { try { ls.setItem(key, value); return false } catch (e) { return e } }
  let err = full()
  for (const k of ['studenthub_cached_daily_news', 'apphub_welcome_emails', 'app_whatsapp_logs']) { if (!err) return; if (ls.getItem(k) !== null) { ls.removeItem(k); err = full() } }
  for (const k of Object.keys(ls).filter((z) => z.startsWith('hub_autobackups_') && z !== key)) {
    let l = []
    try { l = JSON.parse(ls.getItem(k)) || [] } catch (e) {}
    while (err && l.length) { l.pop(); if (l.length) ls.setItem(k, JSON.stringify(l)); else ls.removeItem(k); err = full() }
  }
  if (err) throw err
}
