import { loadData, makeCtx, TK, addD, FK, K, esc, ic, durL, fmt } from './core.js'
import d1 from './d1.js'
import d2 from './d2.js'
import d3 from './d3.js'
import d4 from './d4.js'

const DESIGNS = [d1, d2, d3, d4]
const D = loadData(), c = makeCtx(D)
const q = new URLSearchParams(location.hash.slice(1))
const st = { d: Math.min(4, Math.max(1, +q.get('d') || 1)), tab: q.get('t') || 'hoy', sel: TK, mode: { 1: 'semana', 2: 'lista', 3: 'mes', 4: 'semana' }, area: null, open: null, adding: false, frame: q.get('f') || 'auto' }
document.documentElement.style.setProperty('--acc', D.accent)
DESIGNS.forEach((d, i) => { const s = document.createElement('style'); s.textContent = d.css; s.dataset.d = i + 1; document.head.append(s) })

const bar = document.getElementById('bar'), stage = document.getElementById('stage')
const saved = {}
let sig = ''

/* ---------- piezas comunes que usan los cuatro diseños ---------- */
c.detail = () => {
  const x = st.open && D.items.find((i) => i.id === st.open); if (!x) return ''
  const k = c.col(x), r = c.roleOf(x), a = D.areas.find((a) => c.areaItems(a).includes(x)), cal = c.calOf(x)
  const row = (i, t) => `<div class="det-r">${ic(i, 18)}<span>${t}</span></div>`
  return `<div class="det-ov" data-a="close"></div><aside class="det" style="--k:${k.s};--kb:${k.bg};--kt:${k.tx}" role="dialog" aria-label="${esc(x.t)}">
   <div class="det-top"><span class="det-chip">${x.ty === 'task' ? 'Tarea' : 'Evento'}</span><button class="det-x" data-a="close" aria-label="Cerrar">${ic('x', 18)}</button></div>
   <h2 class="det-h">${x.ty === 'task' ? `<button class="det-ck${x.done ? ' on' : ''}" data-a="tog" data-id="${x.id}" aria-label="Hecha">${ic('check', 16)}</button>` : ''}<span class="${x.done ? 'is-done' : ''}">${esc(x.t)}</span></h2>
   ${row('clock', `${c.longDate(x.day)}, ${c.range(x)}${x.s == null && x.ty === 'task' ? ` (${durL(x.dur || 0.5)})` : ''}`)}
   ${r ? row('tag', esc(r.n)) : ''}${a ? row('grid', esc(a.n)) : ''}${cal ? row('cal', esc(cal.n)) : ''}${x.sub ? row('pin', esc(x.sub)) : ''}${x.notes ? row('note', esc(x.notes)) : ''}
  </aside>`
}
c.newSheet = () => !st.adding ? '' : `<div class="det-ov" data-a="close"></div><form class="det add" data-add><div class="det-top"><span class="det-chip">Nueva tarea</span><button type="button" class="det-x" data-a="close" aria-label="Cerrar">${ic('x', 18)}</button></div>
  <input name="t" placeholder="¿Qué tienes que hacer?" autocomplete="off" autofocus><p class="add-when">Para ${c.dayLabel(st.sel).toLowerCase()}${st.area ? ', en ' + esc(D.areas.find((a) => a.id === st.area)?.n || '') : ''}</p><button class="add-go">Añadir</button></form>`
c.overlays = () => c.detail() + c.newSheet()

/* ---------- pintar ---------- */
function paintBar(wide) {
  bar.innerHTML = `<span class="bar-t">Propuestas</span><div class="bar-d">${DESIGNS.map((d, i) => `<button class="${st.d === i + 1 ? 'on' : ''}" data-d="${i + 1}"><b>${i + 1}</b> ${d.name}</button>`).join('')}</div>
   <p class="bar-n">${D.isDemo ? 'Datos de ejemplo' : 'Tus datos de este dispositivo'}. Lo que cambies aquí no se guarda.</p>
   ${wide ? `<div class="bar-f"><button class="${st.frame !== 'movil' ? 'on' : ''}" data-f="auto">PC</button><button class="${st.frame === 'movil' ? 'on' : ''}" data-f="movil">Móvil</button></div>` : ''}`
}
function render() {
  const wide = innerWidth >= 760
  paintBar(wide)
  stage.className = 'stage' + (st.frame === 'movil' && wide ? ' phone' : '')
  let app = stage.firstElementChild
  if (!app) { app = document.createElement('div'); stage.append(app) }
  const mob = st.frame === 'movil' || !wide
  const s2 = `${st.d}|${st.tab}|${st.mode[st.d]}|${st.area}|${mob}`
  app.querySelectorAll('[data-k]').forEach((el) => (saved[el.dataset.k] = [el.scrollTop, el.scrollLeft]))
  app.className = `app d${st.d} ${mob ? 'mob' : 'desk'}`
  app.innerHTML = DESIGNS[st.d - 1].render(c, st, mob)
  app.querySelectorAll('[data-k]').forEach((el) => {
    if (s2 === sig && saved[el.dataset.k]) { [el.scrollTop, el.scrollLeft] = saved[el.dataset.k] }
    else { if (el.dataset.top) el.scrollTop = +el.dataset.top; if (el.dataset.left) el.scrollLeft = +el.dataset.left }
  })
  sig = s2
  app.querySelector('[data-add] input')?.focus()
  history.replaceState(null, '', `#d=${st.d}&t=${st.tab}${st.frame === 'movil' ? '&f=movil' : ''}`)
}

/* ---------- acciones ---------- */
const step = { dia: 1, semana: 7, lista: 14, mes: 0 }
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-d],[data-f],[data-a]'); if (!b) return
  if (b.dataset.d) { st.d = +b.dataset.d; st.open = null; st.adding = false; return render() }
  if (b.dataset.f) { st.frame = b.dataset.f; return render() }
  const a = b.dataset.a, v = b.dataset.v, id = b.dataset.id
  if (a === 'tab') { st.tab = v; st.area = null; st.open = null }
  else if (a === 'day') { st.sel = v; if (b.dataset.go) st.tab = b.dataset.go; if (b.dataset.mode) st.mode[st.d] = b.dataset.mode }
  else if (a === 'nav') {
    const m = st.tab === 'hoy' ? 'dia' : st.mode[st.d]
    if (v === '0') st.sel = TK
    else if (m === 'mes') { const d = FK(st.sel); st.sel = K(new Date(d.getFullYear(), d.getMonth() + +v, 1)) }
    else st.sel = addD(st.sel, +v * (step[m] || 7))
  }
  else if (a === 'mode') st.mode[st.d] = v
  else if (a === 'open') { st.open = st.open === id && st.d === 2 ? null : id; st.adding = false }
  else if (a === 'close') { st.open = null; st.adding = false }
  else if (a === 'tog') { const x = D.items.find((i) => i.id === id); if (x) x.done = !x.done }
  else if (a === 'area') { st.area = id; st.tab = 'areas' }
  else if (a === 'areas') st.area = null
  else if (a === 'new') { st.adding = true; st.open = null }
  else return
  render()
})
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-add]'); if (!f) return
  e.preventDefault()
  const t = f.querySelector('input').value.trim(); if (!t) return
  D.items.push({ id: 'n' + Date.now(), day: st.sel, t, ty: 'task', r: st.area ? (D.areas.find((a) => a.id === st.area)?.r || '') : '', cal: 'cal-default', done: false, notes: '', area: st.area || '', rep: '', sub: '', dur: 0.5 })
  st.adding = false; render()
})
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (st.open || st.adding)) { st.open = null; st.adding = false; render() } })
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(render, 120) })
setInterval(() => { if (!st.open && !st.adding && !document.activeElement?.matches('input')) render() }, 60000)
render()
export { fmt }
