// Lo que el chat pide fuera de la app: la IA, la voz y leer los archivos adjuntos.
import { RENDER_BACKEND_URL } from '../services/baileysBridge'
import { fileURL } from './files'

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))
async function post(path, init, signal, ms) {
  const c = new AbortController(), stop = () => c.abort(), t = setTimeout(stop, ms)
  signal?.addEventListener('abort', stop)
  try { return await fetch(RENDER_BACKEND_URL + path, { method: 'POST', ...init, signal: c.signal }) } finally { clearTimeout(t); signal?.removeEventListener('abort', stop) }
}
// el servidor se duerme si nadie lo usa: se despierta al abrir el chat
export const wake = () => { fetch(RENDER_BACKEND_URL + '/api/ai/ping').catch(() => {}) }
// onWait avisa de que hay que esperar al cupo por minuto del servicio de IA
export async function ask(body, signal, onWait) {
  for (let i = 0; ; i++) {
    let why = 'red', ms = 2500 * (i + 1)
    try {
      const r = await post('/api/ai/chat', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, signal, 80000)
      if (r.ok) return await r.json()
      why = r.status === 429 ? 'muchos' : 'ia'
      const w = (await r.json().catch(() => ({}))).wait
      if (w > 90) throw new Error(why = 'muchos')
      if (w) { ms = (w + 1) * 1000; if (w > 3) onWait?.() }
    } catch (e) { if (signal?.aborted) throw new Error('stop') }
    if (i >= 4 || why === 'muchos' || !navigator.onLine) throw new Error(why)
    for (const end = Date.now() + ms; Date.now() < end && !signal?.aborted;) await wait(250)
    if (signal?.aborted) throw new Error('stop')
  }
}

// graba hasta que se llame a stop(); devuelve el texto
export async function record() {
  const st = await navigator.mediaDevices.getUserMedia({ audio: true }), type = ['audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) || ''
  const r = new MediaRecorder(st, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 }), parts = []
  r.ondataavailable = (e) => e.data.size && parts.push(e.data)
  const end = new Promise((ok) => { r.onstop = () => { st.getTracks().forEach((t) => t.stop()); ok(new Blob(parts, { type: (r.mimeType || type || 'audio/webm').split(';')[0] })) } })
  r.start()
  return {
    cancel: () => r.state !== 'inactive' && r.stop(),
    async stop() {
      if (r.state !== 'inactive') r.stop()
      const b = await end
      if (b.size < 1500) return ''
      const x = await post('/api/ai/voice', { headers: { 'Content-Type': b.type }, body: b }, null, 80000)
      if (!x.ok) throw new Error('voz')
      return (await x.json()).text || ''
    },
  }
}
// Dictado del propio navegador: va escribiendo mientras se habla. onText(texto) en cada cambio; onEnd(error) si termina solo
// (tras un silencio o por un fallo). Devuelve null donde no existe, y entonces se graba y se pasa a texto al final.
export function listen(onText, onEnd) {
  const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition
  if (!SR || navigator.standalone) return null // en un iPhone con la app instalada arranca pero no devuelve nada
  return new Promise((ok, no) => {
    const r = new SR()
    let done = '', now = '', heard = false, quiet = 0, err = '', off = null, dead = false
    const all = () => [done, now].join(' ').replace(/\s+/g, ' ').trim()
    r.lang = 'es-ES'; r.interimResults = true; r.continuous = !/Android/i.test(navigator.userAgent) // en Android, continuo repite palabras
    r.onstart = () => ok({
      cancel() { off = () => {}; r.abort() },
      stop: () => new Promise((fin) => { if (dead) return fin(all()); off = () => fin(all()); r.stop(); setTimeout(off, 2000) }),
    })
    r.onresult = (e) => { if (off && dead) return; heard = true; now = [...e.results].map((x) => x[0].transcript).join(' '); onText(all()) }
    r.onerror = (e) => { if (!/no-speech|aborted/.test(e.error)) err = e.error }
    r.onend = () => {
      done = all(); now = ''
      if (off) { dead = true; return off() }
      // se para solo en cada pausa: sigue escuchando, y acaba cuando hay un rato de silencio
      if (!err && (heard || (!done && !quiet++))) { heard = false; try { return r.start() } catch { /* sigue abajo */ } }
      dead = true; no(new Error(err || 'fin')); onEnd(err)
    }
    try { r.start() } catch (e) { no(e) }
  })
}
export const hush = () => window.speechSynthesis?.cancel()
export function say(text) {
  if (!window.speechSynthesis) return
  hush()
  const u = new SpeechSynthesisUtterance(text.slice(0, 600)); u.lang = 'es-ES'
  speechSynthesis.speak(u)
}

const MAX = 12000, read = new Map()
async function pdf(url) {
  const [lib, w] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')])
  lib.GlobalWorkerOptions.workerSrc = w.default
  const doc = await lib.getDocument({ url }).promise
  let out = ''
  for (let i = 1; i <= doc.numPages && out.length < MAX; i++) out += (await (await doc.getPage(i)).getTextContent()).items.map((t) => t.str + (t.hasEOL ? '\n' : '')).join('') + '\n'
  const n = doc.numPages
  doc.destroy?.()
  return out.trim() || `(PDF de ${n} páginas sin texto: son imágenes escaneadas)`
}
async function photo(url) {
  const bm = await createImageBitmap(await (await fetch(url)).blob()), k = Math.min(1, 1000 / Math.max(bm.width, bm.height)), c = document.createElement('canvas')
  c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k)
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.7)
}
// Adjuntos como texto para la IA. Las fotos se leen una sola vez y su descripción se guarda en la ficha (f.x):
// así las siguientes vueltas no reenvían la imagen, que solo entiende uno de los modelos.
export async function forAI(files, user, signal, onWait) {
  const out = []
  for (const f of files) {
    if (!read.has(f.id)) {
      let p = { type: 'text', text: `[Archivo "${f.n}": no se puede leer su contenido, solo guardarlo]` }
      try {
        const u = await fileURL(f, user), isPdf = /pdf/.test(f.t)
        if (/^image\/(?!svg)/.test(f.t) && (f.x || u)) {
          if (!f.x) {
            const r = await ask({ max_tokens: 1200, temperature: 0, messages: [{ role: 'user', content: [{ type: 'text', text: 'Copia literalmente todo el texto que aparezca en la imagen, respetando tablas y horarios. Después describe en una o dos frases lo que se ve. Solo eso.' }, { type: 'image_url', image_url: { url: await photo(u) } }] }] }, signal, onWait)
            f.x = String(r.content || '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim().slice(0, 3000)
          }
          p = { type: 'text', text: `[Foto "${f.n}", lo que se ve]\n${f.x}\n[Fin de la foto]` }
        }
        else if (u && (isPdf || /^text\/|json|csv/.test(f.t) || /\.(md|txt|csv|tex|py|js|java|c|cpp|html|css|sql)$/i.test(f.n))) {
          const t = isPdf ? await pdf(u) : await (await fetch(u)).text()
          p = { type: 'text', text: `[Archivo "${f.n}"${t.length > MAX ? ', solo el principio' : ''}]\n${t.slice(0, MAX)}\n[Fin del archivo]` }
        }
        read.set(f.id, p)
      } catch (e) { if (['stop', 'muchos', 'ia', 'red'].includes(e.message)) throw e; console.warn('[adjunto]', e) }
      out.push(p)
      continue
    }
    out.push(read.get(f.id))
  }
  return out
}
