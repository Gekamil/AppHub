// 2 · Lista: todo es una lista tranquila, como Things / Todoist. Las cosas se abren en su sitio.
import { TK, addD, FK, DAYS, ic, esc, fmt, durL, cap, MONTHS } from './core.js'

const pie = (pct, col, s = 18) => { const r = s / 2 - 1.5, a = (pct / 100) * Math.PI * 2, x = s / 2 + r * Math.sin(a), y = s / 2 - r * Math.cos(a)
  return `<svg class="pie" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="${col}" stroke-width="1.5"/>${pct >= 100 ? `<circle cx="${s / 2}" cy="${s / 2}" r="${r - 2.5}" fill="${col}"/>` : pct > 0 ? `<path d="M${s / 2} ${s / 2}V${s / 2 - r + 2.5}A${r - 2.5} ${r - 2.5} 0 ${a > Math.PI ? 1 : 0} 1 ${s / 2 + (r - 2.5) * Math.sin(a)} ${s / 2 - (r - 2.5) * Math.cos(a)}Z" fill="${col}"/>` : ''}</svg>` }

function row(c, st, x, showDay) {
  const k = c.col(x), open = st.open === x.id, a = c.D.areas.find((z) => c.areaItems(z).includes(x)), r = c.roleOf(x), cal = c.calOf(x)
  const lead = x.ty === 'task' ? `<button class="cb" data-a="tog" data-id="${x.id}" style="--k:${k.s}" aria-label="Hecha">${ic('check', 12)}</button>` : `<span class="evi" style="--k:${k.s};--kb:${k.bg}"></span>`
  const when = x.s != null ? fmt(x.s) : x.ty === 'ev' ? 'Todo el día' : ''
  return `<div class="r2${open ? ' open' : ''}${x.done ? ' done' : ''}" style="--k:${k.s};--kb:${k.bg};--kt:${k.tx}">${lead}<button class="r2-t" data-a="open" data-id="${x.id}"><span>${esc(x.t)}</span>${a && !open && a.id !== st.area ? `<em>${esc(a.n)}</em>` : ''}</button><span class="r2-w">${showDay ? c.dayLabel(x.day) + (when ? ', ' : '') : ''}${when}</span>
   ${open ? `<div class="r2-x"><p>${c.longDate(x.day)}, ${c.range(x)}${x.ty === 'task' && x.s == null ? `, unos ${durL(x.dur || 0.5)}` : ''}</p>${x.notes ? `<p class="nt">${esc(x.notes)}</p>` : '<p class="nt ph">Sin notas</p>'}<div class="tags">${r ? `<span>${ic('tag', 14)}${esc(r.n)}</span>` : ''}${a ? `<span>${ic('grid', 14)}${esc(a.n)}</span>` : ''}${cal ? `<span>${ic('cal', 14)}${esc(cal.n)}</span>` : ''}${x.sub ? `<span>${ic('pin', 14)}${esc(x.sub)}</span>` : ''}</div></div>` : ''}</div>`
}
const block = (title, rows) => rows ? `<section class="sec"><h3>${title}</h3>${rows}</section>` : ''

function hoy(c, st, mob) {
  const k = st.sel, xs = c.items(k), timed = xs.filter((x) => x.s != null)
  const part = (a, b) => timed.filter((x) => x.s >= a && x.s < b).map((x) => row(c, st, x)).join('')
  const pend = xs.filter((x) => x.ty === 'task' && !x.done).length
  return `<header class="h2"><span class="h-ic">${ic(k === TK ? 'sun' : 'cal', mob ? 26 : 30)}</span><div><h1>${c.dayLabel(k)}</h1><p>${k === TK ? c.longDate(k) + '. ' : ''}${pend ? (pend === 1 ? 'Te queda 1 tarea' : `Te quedan ${pend} tareas`) : 'Sin tareas pendientes'}</p></div>
    <span class="h-nav"><button data-a="nav" data-v="-1" aria-label="Día anterior">${ic('left', 18)}</button>${k !== TK ? '<button class="txt" data-a="nav" data-v="0">Hoy</button>' : ''}<button data-a="nav" data-v="1" aria-label="Día siguiente">${ic('right', 18)}</button></span></header>
   ${mob ? '' : `<form class="add2" data-add><span>${ic('plus', 16)}</span><input placeholder="Nueva tarea para ${c.dayLabel(k).toLowerCase()}" autocomplete="off"></form>`}
   ${block('Todo el día', c.allDay(k).map((x) => row(c, st, x)).join(''))}${block('Por la mañana', part(0, 14))}${block('Por la tarde', part(14, 20))}${block('Por la noche', part(20, 24))}${block('Cuando puedas', c.tasks(k).map((x) => row(c, st, x)).join(''))}
   ${xs.length ? '' : '<p class="calm">Nada para este día. Disfrútalo.</p>'}`
}

function proximo(c, st, mob) {
  const mode = st.mode[2]
  const head = `<header class="h2"><span class="h-ic">${ic('cal', mob ? 26 : 30)}</span><div><h1>Próximo</h1><p>${mode === 'mes' ? c.monthTitle(st.sel) : 'Las dos próximas semanas, día a día'}</p></div><span class="h-nav"><button data-a="nav" data-v="-1" aria-label="Anterior">${ic('left', 18)}</button><button class="txt" data-a="nav" data-v="0">Hoy</button><button data-a="nav" data-v="1" aria-label="Siguiente">${ic('right', 18)}</button></span></header>
   <div class="seg2">${[['lista', 'Lista'], ['mes', 'Mes']].map(([v, l]) => `<button class="${mode === v ? 'on' : ''}" data-a="mode" data-v="${v}">${l}</button>`).join('')}</div>`
  if (mode === 'mes') {
    const m = FK(st.sel).getMonth()
    return head + `<div class="mon2">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<small>${d}</small>`).join('')}${c.monthGrid(st.sel).map((k) => { const n = c.items(k).length; return `<button class="${FK(k).getMonth() !== m ? 'out' : ''}${k === TK ? ' td' : ''}" data-a="day" data-v="${k}" data-mode="lista"><b>${FK(k).getDate()}</b>${n ? `<span>${n}</span>` : ''}</button>` }).join('')}</div>`
  }
  let out = '', emptyRun = []
  const flush = () => { if (emptyRun.length) { out += `<p class="free">${emptyRun.length === 1 ? c.dayLabel(emptyRun[0]) : `${c.dayLabel(emptyRun[0])} a ${c.dayLabel(emptyRun.at(-1)).toLowerCase()}`}, libre</p>`; emptyRun = [] } }
  for (let i = 0; i < 14; i++) {
    const k = addD(st.sel, i), xs = c.items(k); if (!xs.length) { emptyRun.push(k); continue }
    flush(); const d = FK(k)
    out += `<section class="day2"><h2><b>${d.getDate()}</b><span>${k === TK ? 'Hoy' : k === addD(TK, 1) ? 'Mañana' : DAYS[d.getDay()]}</span>${d.getDate() === 1 || i === 0 ? `<em>${cap(MONTHS[d.getMonth()])}</em>` : ''}</h2>${xs.map((x) => row(c, st, x)).join('')}</section>`
  }
  flush()
  return head + out
}

function areas(c, st) {
  const A = c.D.areas
  if (st.area) {
    const a = A.find((z) => z.id === st.area); if (!a) return ''
    const s = c.areaStats(a), k = c.rcol(c.areaRole(a)), pend = s.ts.filter((x) => !x.done), done = s.ts.filter((x) => x.done), evs = s.xs.filter((x) => x.ty === 'ev' && x.day >= TK).sort((p, q) => p.day.localeCompare(q.day)).slice(0, 6)
    return `<button class="back2" data-a="areas">${ic('left', 16)} Áreas</button><header class="h2"><span class="h-ic">${pie(s.pct, k.s, 30)}</span><div><h1>${esc(a.n)}</h1><p>${s.done} de ${s.ts.length} tareas hechas${s.next ? `. Lo siguiente: ${esc(s.next.t)}, ${c.dayLabel(s.next.day).toLowerCase()}` : ''}</p></div></header>
     <form class="add2" data-add><span>${ic('plus', 16)}</span><input placeholder="Nueva tarea en ${esc(a.n)}" autocomplete="off"></form>
     ${block('Por hacer', pend.map((x) => row(c, st, x, true)).join('')) || '<p class="calm">Nada pendiente aquí.</p>'}${block('En el calendario', evs.map((x) => row(c, st, x, true)).join(''))}${block('Hecho', done.map((x) => row(c, st, x, true)).join(''))}`
  }
  return `<header class="h2"><span class="h-ic">${ic('grid', 28)}</span><div><h1>Áreas</h1><p>${c.D.areasDemo ? 'Aún no tienes áreas: aquí van tus roles como ejemplo' : 'Tus asignaturas y proyectos'}</p></div></header>
   <div class="alist">${A.map((a) => { const s = c.areaStats(a), k = c.rcol(c.areaRole(a)), p = s.ts.length - s.done; return `<button class="ar2" data-a="area" data-id="${a.id}">${pie(s.pct, k.s, 22)}<span class="ar2-n">${esc(a.n)}<small>${s.next ? `${c.dayLabel(s.next.day)}: ${esc(s.next.t)}` : 'Nada próximo'}</small></span><span class="ar2-c">${p || ''}</span></button>` }).join('')}</div>`
}

function render(c, st, mob) {
  const tab = st.tab === 'cal' ? proximo(c, st, mob) : st.tab === 'areas' ? areas(c, st) : hoy(c, st, mob)
  const T = [['hoy', 'Hoy', 'sun'], ['cal', 'Próximo', 'cal'], ['areas', 'Áreas', 'grid']]
  if (mob) return `<div class="m2"><div class="m2-sc" data-k="l2">${tab}</div><div class="dock"><nav>${T.map(([t, l, i]) => `<button class="${st.tab === t ? 'on' : ''}" data-a="tab" data-v="${t}">${ic(i, 18)}<span>${l}</span></button>`).join('')}</nav><button class="plus" data-a="new" aria-label="Nueva tarea">${ic('plus', 24)}</button></div>${c.newSheet()}</div>`
  return `<div class="a2"><nav class="sb2"><div class="brand"><img src="/logo.png" alt="">StudentHub</div>
    ${T.map(([t, l, i]) => `<button class="nv${st.tab === t && !st.area ? ' on' : ''}" data-a="tab" data-v="${t}"><span class="ni ni-${t}">${ic(i, 18)}</span>${l}<small>${t === 'hoy' ? c.items(TK).filter((x) => !x.done).length || '' : ''}</small></button>`).join('')}
    <h4>Áreas</h4>${c.D.areas.map((a) => { const s = c.areaStats(a); return `<button class="nv${st.area === a.id ? ' on' : ''}" data-a="area" data-id="${a.id}">${pie(s.pct, c.rcol(c.areaRole(a)).s, 16)}${esc(a.n)}</button>` }).join('')}</nav>
    <main class="mn2" data-k="l2"><div class="col">${tab}</div></main>${c.newSheet()}</div>`
}

const css = `
.d2{--mut:#8b8b93;--line:#efeff2;font-size:15px;color:#1c1c1e}
.d2 .a2{display:grid;grid-template-columns:250px 1fr;height:100%}
.d2 .sb2{background:#f6f6f8;padding:18px 12px;display:flex;flex-direction:column;gap:2px;overflow:auto}
.d2 .brand{display:flex;align-items:center;gap:10px;font-weight:600;font-size:15px;padding:0 8px 18px}.d2 .brand img{width:26px;height:26px;border-radius:7px}
.d2 .nv{display:flex;align-items:center;gap:10px;padding:7px 10px;border-radius:8px;text-align:left;font-size:14px}.d2 .nv:hover{background:#ececef}.d2 .nv.on{background:color-mix(in srgb,var(--acc) 11%,#fff)}
.d2 .nv small{margin-left:auto;color:var(--mut);font-size:12.5px}
.d2 .ni{display:grid;color:var(--mut)}.d2 .ni-hoy{color:#e0a100}.d2 .ni-cal{color:#d14343}.d2 .ni-areas{color:#3d6ae0}
.d2 h4{font-size:12px;font-weight:500;color:var(--mut);margin:22px 10px 6px}
.d2 .mn2{overflow:auto}.d2 .col{max-width:700px;margin:0 auto;padding:56px 48px 120px}
.d2 .h2{display:flex;align-items:flex-start;gap:14px;margin-bottom:22px}.d2 .h-ic{display:grid;margin-top:5px;color:#e0a100}.d2 h1{font-size:30px;font-weight:700;letter-spacing:-.01em;line-height:1.15}
.d2 .h2 p{color:var(--mut);font-size:14px;margin-top:3px}
.d2 .h-nav{margin-left:auto;display:flex;gap:2px}.d2 .h-nav button{height:32px;min-width:32px;display:grid;place-items:center;border-radius:8px;color:var(--mut)}.d2 .h-nav button:hover{background:#f2f2f4;color:#1c1c1e}.d2 .h-nav .txt{padding:0 10px;font-size:13px}
.d2 .add2{display:flex;align-items:center;gap:12px;padding:9px 4px;color:var(--mut);border-radius:10px;margin-bottom:8px}.d2 .add2:focus-within{background:#f7f7f9}.d2 .add2 input{flex:1;border:0;outline:0;background:none;font-size:15px}
.d2 .sec{margin-top:22px}.d2 .sec h3{font-size:13px;font-weight:600;color:#3a3a3f;padding:0 4px 6px;border-bottom:1px solid var(--line);margin-bottom:4px}
.d2 .r2{display:grid;grid-template-columns:22px 1fr auto;align-items:center;column-gap:12px;padding:7px 4px;border-radius:10px;transition:background .15s}
.d2 .r2:hover{background:#f7f7f9}.d2 .r2.open{background:#fff;box-shadow:0 6px 24px rgba(0,0,0,.08),0 0 0 1px #eeeef1;padding:12px 14px;margin:8px -10px}
.d2 .cb{width:20px;height:20px;border-radius:50%;border:1.7px solid var(--k);color:transparent;display:grid;place-items:center;transition:.15s}.d2 .cb:hover{background:var(--kb)}
.d2 .done .cb{background:var(--k);color:#fff}.d2 .evi{width:12px;height:12px;border-radius:4px;background:var(--k);margin:auto}
.d2 .r2-t{text-align:left;display:flex;align-items:baseline;gap:10px;min-width:0}.d2 .r2-t span{overflow:hidden;text-overflow:ellipsis}.d2 .r2-t em{font-style:normal;font-size:12px;color:var(--kt);background:var(--kb);padding:1px 8px;border-radius:999px;white-space:nowrap}
.d2 .r2.open .r2-t{font-weight:600}.d2 .done .r2-t span{text-decoration:line-through;color:var(--mut)}
.d2 .r2-w{font-size:13px;color:var(--mut);font-variant-numeric:tabular-nums}
.d2 .r2-x{grid-column:2/4;display:flex;flex-direction:column;gap:8px;padding-top:8px;font-size:14px;color:#55555c}.d2 .nt{color:#3a3a3f}.d2 .nt.ph{color:#b3b3ba}
.d2 .tags{display:flex;flex-wrap:wrap;gap:6px}.d2 .tags span{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;background:#f3f3f5;border-radius:999px;padding:4px 10px}
.d2 .calm{color:var(--mut);padding:40px 4px;text-align:center}
.d2 .seg2{display:inline-flex;background:#f2f2f4;border-radius:9px;padding:3px;margin-bottom:6px}.d2 .seg2 button{padding:5px 14px;border-radius:7px;font-size:13px;color:#55555c}.d2 .seg2 .on{background:#fff;color:#1c1c1e;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.d2 .day2{margin-top:26px}.d2 .day2 h2{display:flex;align-items:baseline;gap:10px;padding:0 4px 8px;border-bottom:1px solid var(--line);margin-bottom:4px}.d2 .day2 h2 b{font-size:26px;font-weight:700}.d2 .day2 h2 span{font-weight:600;font-size:15px}.d2 .day2 h2 em{margin-left:auto;font-style:normal;color:var(--mut);font-size:13px;font-weight:400}
.d2 .free{color:#b0b0b8;font-size:13.5px;padding:16px 4px 0}
.d2 .mon2{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-top:14px}.d2 .mon2 small{text-align:center;color:var(--mut);font-size:12px;padding:4px}
.d2 .mon2 button{aspect-ratio:1;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;background:#f7f7f9}.d2 .mon2 button:hover{background:#efeff2}.d2 .mon2 .out{background:none;color:#c2c2c8}
.d2 .mon2 b{font-weight:500}.d2 .mon2 span{font-size:11px;color:#fff;background:var(--acc);border-radius:999px;min-width:18px;padding:0 5px}.d2 .mon2 .td b{color:var(--acc);font-weight:700}
.d2 .alist{display:flex;flex-direction:column}.d2 .ar2{display:flex;align-items:center;gap:14px;padding:14px 6px;border-bottom:1px solid var(--line);text-align:left}.d2 .ar2:hover{background:#fafafb}
.d2 .ar2-n{display:flex;flex-direction:column;gap:2px;font-weight:500;flex:1;min-width:0}.d2 .ar2-n small{font-weight:400;color:var(--mut);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.d2 .ar2-c{color:var(--mut);font-size:13px}
.d2 .back2{display:flex;align-items:center;gap:4px;color:var(--mut);font-size:13px;margin-bottom:14px}
.d2 .m2{height:100%;position:relative}.d2 .m2-sc{height:100%;overflow:auto;padding:28px 18px 130px}.d2 .m2 h1{font-size:28px}
.d2 .m2 .r2.open{margin:8px -6px}
.d2 .dock{position:absolute;left:14px;right:14px;bottom:calc(16px + env(safe-area-inset-bottom));display:flex;gap:10px;align-items:center;z-index:5}
.d2 .dock nav{flex:1;display:grid;grid-template-columns:repeat(3,1fr);background:rgba(255,255,255,.9);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-radius:999px;padding:5px;box-shadow:0 8px 28px rgba(0,0,0,.12),0 0 0 1px rgba(0,0,0,.04)}
.d2 .dock nav button{display:flex;align-items:center;justify-content:center;gap:6px;padding:9px 4px;border-radius:999px;font-size:13px;color:var(--mut)}.d2 .dock nav .on{background:#1c1c1e;color:#fff}
.d2 .plus{width:52px;height:52px;border-radius:50%;background:var(--acc);color:#fff;display:grid;place-items:center;box-shadow:0 8px 24px rgba(0,0,0,.2);flex:none}
`
export default { name: 'Lista', render, css }
