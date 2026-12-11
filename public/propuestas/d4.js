// 4 · Carriles: un carril por rol a lo largo del día, para ver de un vistazo cómo repartes el tiempo.
import { TK, addD, FK, DSH, ic, esc, fmt, nowH, durL } from './core.js'

const span = (c, days) => { let a = 7, b = 23; days.forEach((k) => c.timed(k).forEach((x) => { a = Math.min(a, Math.floor(x.s)); b = Math.max(b, Math.ceil(x.e)) })); return [a, Math.min(24, Math.max(b, a + 8))] }
const pos = (h, [a, b]) => ((h - a) / (b - a)) * 100
const ticks = (R, step) => { const out = []; for (let h = R[0]; h <= R[1]; h += step) out.push(`<span style="left:${pos(h, R)}%">${String(h).padStart(2, '0')}</span>`); return `<div class="ticks">${out.join('')}</div>` }
const blk = (c, x, R, label = true) => { const k = c.col(x); return `<button class="bk${x.done ? ' done' : ''}" data-a="open" data-id="${x.id}" title="${esc(x.t)}, ${fmt(x.s)} a ${fmt(x.e)}" style="left:${pos(Math.max(x.s, R[0]), R)}%;width:max(6px,calc(${pos(Math.min(x.e, R[1]), R) - pos(Math.max(x.s, R[0]), R)}% - 2px));--k:${k.s};--kb:${k.bg};--kt:${k.tx}">${label ? `<b>${esc(x.t)}</b><span>${fmt(x.s)}</span>` : ''}</button>` }
const nowLine = (R) => { const n = nowH(); return n >= R[0] && n <= R[1] ? `<i class="nowv" style="left:${pos(n, R)}%"></i>` : '' }

function lanesOf(c, k) {
  const xs = c.timed(k), lanes = c.D.roles.map((r) => ({ r, xs: xs.filter((x) => x.r === r.id) }))
  const other = xs.filter((x) => !c.D.roles.some((r) => r.id === x.r)); if (other.length) lanes.push({ r: { id: '', n: 'Otros', h: 'blue' }, xs: other })
  return lanes
}
function summary(c, k) {
  const ts = c.items(k).filter((x) => x.ty === 'task'), dn = ts.filter((x) => x.done).length, h = c.busyH(k)
  return `${h ? `${durL(h)} ocupadas` : 'Sin nada con hora'}${ts.length ? `, ${dn} de ${ts.length} tareas hechas` : ''}.`
}
function table(c, st, xs, cols, mob) {
  if (!xs.length) return '<p class="empty4">Nada por aquí.</p>'
  if (mob) return `<div class="tbm">${xs.map((x) => { const k = c.col(x); return `<div class="tbm-r${x.done ? ' done' : ''}">${x.ty === 'task' ? `<button class="ck4" data-a="tog" data-id="${x.id}" style="--k:${k.s}" aria-label="Hecha">${ic('check', 12)}</button>` : `<span class="dot4" style="background:${k.s}"></span>`}<button data-a="open" data-id="${x.id}"><b>${esc(x.t)}</b><small>${cols.includes('day') ? c.dayLabel(x.day) + ', ' : ''}${c.range(x)}</small></button></div>` }).join('')}</div>`
  const H = { day: 'Día', role: 'Rol', area: 'Área', when: 'Cuándo', dur: 'Duración' }
  return `<table class="tb"><thead><tr><th></th><th>Tarea</th>${cols.map((k) => `<th>${H[k]}</th>`).join('')}</tr></thead><tbody>${xs.map((x) => { const k = c.col(x), r = c.roleOf(x), a = c.D.areas.find((z) => c.areaItems(z).includes(x))
    const cell = { day: c.dayLabel(x.day), role: r ? `<span class="rl"><i style="background:${k.s}"></i>${esc(r.n)}</span>` : '', area: a ? esc(a.n) : '<span class="mu">Ninguna</span>', when: c.range(x), dur: x.s != null ? durL(x.e - x.s) : durL(x.dur || 0.5) }
    return `<tr class="${x.done ? 'done' : ''}" data-a="open" data-id="${x.id}"><td>${x.ty === 'task' ? `<button class="ck4" data-a="tog" data-id="${x.id}" style="--k:${k.s}" aria-label="Hecha">${ic('check', 12)}</button>` : `<span class="dot4" style="background:${k.s}"></span>`}</td><td class="tt">${esc(x.t)}</td>${cols.map((k2) => `<td>${cell[k2]}</td>`).join('')}</tr>` }).join('')}</tbody></table>`
}

function hoy(c, st, mob) {
  const k = st.sel, R = span(c, [k]), lanes = lanesOf(c, k), ad = c.allDay(k)
  const head = `<div class="h4"><div><h1>${c.longDate(k)}</h1><p>${summary(c, k)}</p></div></div>`
  let viz
  if (mob) {
    const HH = 44, n = nowH(), tot = (R[1] - R[0]) * HH
    viz = `<div class="vl" style="--n:${lanes.length}"><div class="vl-h"><span></span>${lanes.map((l) => `<b><i style="background:${c.rcol(l.r).s}"></i>${esc(l.r.n.split(' ')[0])}</b>`).join('')}</div>
     <div class="vl-b" style="height:${tot}px"><div class="vl-hr">${Array.from({ length: R[1] - R[0] }, (_, i) => `<span style="top:${i * HH}px">${String(R[0] + i).padStart(2, '0')}</span>`).join('')}</div>
     ${lanes.map((l) => `<div class="vl-c">${l.xs.map((x) => { const kk = c.col(x); return `<button class="vb${x.done ? ' done' : ''}" data-a="open" data-id="${x.id}" style="top:${(x.s - R[0]) * HH}px;height:${Math.max((x.e - x.s) * HH - 2, 18)}px;--kb:${kk.bg};--kt:${kk.tx};--k:${kk.s}"><b>${esc(x.t)}</b></button>` }).join('')}</div>`).join('')}
     ${k === TK && n > R[0] && n < R[1] ? `<i class="nowh" style="top:${(n - R[0]) * HH}px"></i>` : ''}</div></div>`
  } else {
    viz = `<div class="lanes" style="--cols:${R[1] - R[0]}">${ad.length ? `<div class="ln"><div class="ln-l"><b>Todo el día</b></div><div class="ln-ad">${ad.map((x) => { const kk = c.col(x); return `<button class="adp" data-a="open" data-id="${x.id}" style="--kb:${kk.bg};--kt:${kk.tx}">${esc(x.t)}</button>` }).join('')}</div></div>` : ''}
     <div class="ln hdr"><div class="ln-l"></div><div class="ln-t">${ticks(R, 1)}</div></div>
     ${lanes.map((l) => { const h = l.xs.reduce((t, x) => t + x.e - x.s, 0); return `<div class="ln"><div class="ln-l"><i style="background:${c.rcol(l.r).s}"></i><b>${esc(l.r.n)}</b><small>${h ? durL(h) : ''}</small></div><div class="ln-t">${l.xs.map((x) => blk(c, x, R)).join('')}${k === TK ? nowLine(R) : ''}</div></div>` }).join('')}</div>`
  }
  const todo = c.items(k).filter((x) => x.ty === 'task')
  return head + viz + `<div class="sec4"><h2>Tareas del día</h2><button class="lnk4" data-a="new">${ic('plus', 15)} Añadir</button></div>${table(c, st, todo, ['role', 'area', 'when', 'dur'], mob)}`
}

function cal(c, st, mob) {
  const mode = st.mode[4], k = st.sel
  const seg = `<div class="seg4">${[['semana', 'Semana'], ['mes', 'Mes']].map(([v, l]) => `<button class="${mode === v ? 'on' : ''}" data-a="mode" data-v="${v}">${l}</button>`).join('')}</div>`
  if (mode === 'mes') {
    const m = FK(k).getMonth(), days = c.monthGrid(k), max = Math.max(4, ...days.map((z) => c.busyH(z)))
    const tot = days.filter((z) => FK(z).getMonth() === m).reduce((t, z) => t + c.busyH(z), 0)
    return `<div class="h4"><div><h1>${c.monthTitle(k)}</h1><p>${durL(tot)} ocupadas este mes. Cuanto más oscuro, más lleno el día.</p></div>${seg}</div>
     <div class="heat">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => `<small>${mob ? d[0] : d}</small>`).join('')}${days.map((z) => { const h = c.busyH(z), t = c.items(z).filter((x) => x.ty === 'task').length, a = Math.round((h / max) * 70)
      return `<button class="hc${FK(z).getMonth() !== m ? ' out' : ''}${z === TK ? ' td' : ''}${a > 38 ? ' dk' : ''}" data-a="day" data-v="${z}" data-mode="semana" style="background:color-mix(in srgb,var(--acc) ${a}%,#f6f7f9)"><b>${FK(z).getDate()}</b>${mob ? '' : `<small>${h ? durL(h) : ''}${t ? `${h ? ', ' : ''}${t} tarea${t > 1 ? 's' : ''}` : ''}</small>`}</button>` }).join('')}</div>`
  }
  const days = Array.from({ length: 7 }, (_, i) => addD(c.weekStart(k), i)), R = span(c, days)
  const tot = days.reduce((t, z) => t + c.busyH(z), 0)
  return `<div class="h4"><div><h1>Semana del ${FK(days[0]).getDate()}</h1><p>${durL(tot)} ocupadas en total.</p></div>${seg}</div>
   <div class="lanes wkl" style="--cols:${R[1] - R[0]}"><div class="ln hdr"><div class="ln-l"></div><div class="ln-t">${ticks(R, mob ? 4 : 2)}</div>${mob ? '' : '<div class="ln-s"></div>'}</div>
   ${days.map((z) => `<div class="ln${z === TK ? ' td' : ''}"><button class="ln-l" data-a="day" data-v="${z}" data-go="hoy"><b>${DSH[FK(z).getDay()]} ${FK(z).getDate()}</b>${mob ? '' : `<small>${c.allDay(z).length ? c.allDay(z).map((x) => esc(x.t)).join(', ') : ''}</small>`}</button><div class="ln-t">${c.timed(z).map((x) => blk(c, x, R, !mob)).join('')}${z === TK ? nowLine(R) : ''}</div>${mob ? '' : `<div class="ln-s">${c.busyH(z) ? durL(c.busyH(z)) : '<span class="mu">libre</span>'}</div>`}</div>`).join('')}</div>
   <div class="sec4"><h2>Tareas de la semana</h2></div>${table(c, st, days.flatMap((z) => c.items(z).filter((x) => x.ty === 'task')), ['day', 'role', 'area'], mob)}`
}

function areas(c, st, mob) {
  const A = c.D.areas, N = mob ? 14 : 28
  const strip = (a) => { const xs = c.areaItems(a); return `<span class="strip4">${Array.from({ length: N }, (_, i) => { const z = addD(TK, i), h = xs.filter((x) => x.day === z); return `<i class="${h.length ? 'on' : ''}${FK(z).getDay() === 1 ? ' mon' : ''}" title="${c.dayLabel(z)}" style="${h.length ? `background:${c.col(h[0]).s}` : ''}"></i>` }).join('')}</span>` }
  if (st.area) {
    const a = A.find((z) => z.id === st.area); if (!a) return ''
    const s = c.areaStats(a), k = c.rcol(c.areaRole(a)), xs = s.xs.filter((x) => x.day >= addD(TK, -7)).sort((p, q) => p.day.localeCompare(q.day))
    return `<button class="back4" data-a="areas">${ic('left', 16)} Áreas</button><div class="h4"><div><h1><i class="sq" style="background:${k.s}"></i>${esc(a.n)}</h1><p>${s.done} de ${s.ts.length} tareas hechas, ${s.xs.filter((x) => x.ty === 'ev' && x.day >= TK).length} eventos por delante.</p></div></div>
     <div class="abig"><span class="bar4"><span style="width:${s.pct}%;background:${k.s}"></span></span><b>${s.pct}%</b></div><div class="sec4"><h2>Próximas ${mob ? 2 : 4} semanas</h2></div>${strip(a)}
     <div class="sec4"><h2>Todo lo del área</h2><button class="lnk4" data-a="new">${ic('plus', 15)} Añadir</button></div>${table(c, st, xs, ['day', 'when'], mob)}`
  }
  return `<div class="h4"><div><h1>Áreas</h1><p>${c.D.areasDemo ? 'Aún no tienes áreas: aquí van tus roles como ejemplo.' : 'Progreso y lo que viene en cada una.'}</p></div></div>
   <div class="road">${mob ? '' : `<div class="rd-h"><span>Área</span><span>Progreso</span><span>Por hacer</span><span>Próximas 4 semanas</span></div>`}
   ${A.map((a) => { const s = c.areaStats(a), k = c.rcol(c.areaRole(a)); return `<button class="rd" data-a="area" data-id="${a.id}"><span class="rd-n"><i class="sq" style="background:${k.s}"></i>${esc(a.n)}</span><span class="rd-p"><span class="bar4"><span style="width:${s.pct}%;background:${k.s}"></span></span><small>${s.pct}%</small></span><span class="rd-c">${s.ts.length - s.done}</span>${strip(a)}</button>` }).join('')}</div>`
}

function render(c, st, mob) {
  const body = st.tab === 'cal' ? cal(c, st, mob) : st.tab === 'areas' ? areas(c, st, mob) : hoy(c, st, mob)
  const T = [['hoy', 'Hoy', 'lanes'], ['cal', 'Calendario', 'cal'], ['areas', 'Áreas', 'grid']]
  const nav = st.tab !== 'areas' ? `<span class="dn4"><button data-a="nav" data-v="-1" aria-label="Anterior">${ic('left', 16)}</button><button class="tx" data-a="nav" data-v="0">Hoy</button><button data-a="nav" data-v="1" aria-label="Siguiente">${ic('right', 16)}</button></span>` : ''
  if (mob) return `<div class="m4"><header class="mt4"><img src="/logo.png" alt=""><span>StudentHub</span>${nav}</header><div class="m4-sc" data-k="s4">${body}</div><nav class="tb4">${T.map(([t, l, i]) => `<button class="${st.tab === t ? 'on' : ''}" data-a="tab" data-v="${t}">${ic(i, 20)}<span>${l}</span></button>`).join('')}<button class="nw4" data-a="new" aria-label="Nueva tarea">${ic('plus', 20)}<span>Nueva</span></button></nav>${c.overlays()}</div>`
  return `<div class="a4"><header class="top4"><div class="brand"><img src="/logo.png" alt="">StudentHub</div><nav class="tabs4">${T.map(([t, l, i]) => `<button class="${st.tab === t ? 'on' : ''}" data-a="tab" data-v="${t}">${ic(i, 16)}${l}</button>`).join('')}</nav>${nav}<button class="new4" data-a="new">${ic('plus', 16)} Nueva</button></header><main class="mn4" data-k="s4">${body}</main>${c.overlays()}</div>`
}

const css = `
.d4{--line:#e7e8ec;--panel:#f6f7f9;--mut:#72747c;font-size:13.5px}
.d4 .a4{height:100%;display:flex;flex-direction:column}
.d4 .top4{display:flex;align-items:center;gap:18px;padding:0 20px;height:56px;border-bottom:1px solid var(--line)}
.d4 .brand{display:flex;align-items:center;gap:9px;font-weight:600;font-size:14px}.d4 .brand img{width:26px;height:26px;border-radius:7px}
.d4 .tabs4{display:flex;gap:2px;margin-right:auto}.d4 .tabs4 button{display:flex;align-items:center;gap:7px;padding:7px 12px;border-radius:8px;color:var(--mut)}.d4 .tabs4 button:hover{background:var(--panel)}.d4 .tabs4 .on{background:var(--panel);color:#17181c;font-weight:500}
.d4 .dn4{display:flex;align-items:center;border:1px solid var(--line);border-radius:9px;overflow:hidden}.d4 .dn4 button{height:30px;min-width:30px;display:grid;place-items:center;color:#45474e}.d4 .dn4 button:hover{background:var(--panel)}.d4 .dn4 .tx{padding:0 10px;border-inline:1px solid var(--line);font-size:13px}
.d4 .new4{display:flex;align-items:center;gap:6px;background:var(--acc);color:#fff;border-radius:9px;padding:7px 12px;font-weight:500}
.d4 .mn4{flex:1;overflow:auto;padding:22px 28px 60px}
.d4 .h4{display:flex;align-items:flex-end;gap:16px;margin-bottom:18px}.d4 .h4>div{margin-right:auto}.d4 h1{font-size:22px;font-weight:600;display:flex;align-items:center;gap:10px}.d4 .h4 p{color:var(--mut);margin-top:3px}
.d4 .sq{width:12px;height:12px;border-radius:3px;display:inline-block;flex:none}
.d4 .seg4{display:flex;border:1px solid var(--line);border-radius:9px;padding:2px}.d4 .seg4 button{padding:5px 12px;border-radius:7px;color:var(--mut)}.d4 .seg4 .on{background:var(--panel);color:#17181c;font-weight:500}
.d4 .lanes{border:1px solid var(--line);border-radius:12px;overflow:hidden}
.d4 .ln{display:grid;grid-template-columns:180px 1fr;border-bottom:1px solid var(--line);min-height:52px}.d4 .ln:last-child{border-bottom:0}.d4 .wkl .ln{grid-template-columns:150px 1fr 110px}
.d4 .ln.hdr{min-height:30px;background:var(--panel)}.d4 .ln.td{background:color-mix(in srgb,var(--acc) 4%,#fff)}
.d4 .ln-l{display:flex;align-items:center;gap:8px;padding:0 14px;border-right:1px solid var(--line);text-align:left;min-width:0}.d4 .ln-l i{width:9px;height:9px;border-radius:3px;flex:none}.d4 .ln-l b{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.d4 .ln-l small{margin-left:auto;color:var(--mut);white-space:nowrap;flex:none}
.d4 .wkl .ln-l{flex-direction:column;align-items:flex-start;justify-content:center;gap:1px}.d4 .wkl .ln-l small{margin:0;max-width:100%;font-size:11.5px}.d4 .wkl .ln.td .ln-l b{color:var(--acc);font-weight:600}
.d4 .ln-t{position:relative;background:repeating-linear-gradient(90deg,transparent 0,transparent calc(100%/var(--cols,17) - 1px),#f0f1f4 calc(100%/var(--cols,17) - 1px),#f0f1f4 calc(100%/var(--cols,17)))}
.d4 .hdr .ln-t{background:none}.d4 .ln-s{display:flex;align-items:center;justify-content:flex-end;padding:0 14px;border-left:1px solid var(--line);color:#45474e;font-variant-numeric:tabular-nums;white-space:nowrap}
.d4 .ticks{position:relative;height:100%}.d4 .ticks span{position:absolute;top:50%;transform:translate(-50%,-50%);font-size:11px;color:var(--mut)}.d4 .ticks span:first-child{transform:translate(2px,-50%)}.d4 .ticks span:last-child{transform:translate(calc(-100% - 2px),-50%)}
.d4 .bk{position:absolute;top:7px;bottom:7px;background:var(--kb);color:var(--kt);border-radius:7px;padding:3px 8px;display:flex;flex-direction:column;justify-content:center;text-align:left;overflow:hidden;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--k) 22%,transparent)}
.d4 .bk b{font-weight:500;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.d4 .bk span{font-size:10.5px;opacity:.75}.d4 .bk.done{opacity:.45}.d4 .bk:hover{filter:brightness(.97)}
.d4 .nowv{position:absolute;top:0;bottom:0;width:2px;background:#e5484d;margin-left:-1px;z-index:2}
.d4 .ln-ad{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px}.d4 .adp{background:var(--kb);color:var(--kt);border-radius:6px;padding:3px 9px;font-size:12px}
.d4 .sec4{display:flex;align-items:center;justify-content:space-between;margin:26px 0 8px}.d4 h2{font-size:14px;font-weight:600}.d4 .lnk4{display:flex;align-items:center;gap:5px;color:var(--mut)}.d4 .lnk4:hover{color:#17181c}
.d4 .tb{width:100%;border-collapse:collapse;border:1px solid var(--line);border-radius:12px;overflow:hidden}.d4 .tb th{text-align:left;font-weight:500;color:var(--mut);font-size:12px;background:var(--panel);padding:8px 12px;border-bottom:1px solid var(--line)}
.d4 .tb td{padding:9px 12px;border-bottom:1px solid var(--line);color:#45474e}.d4 .tb tr:last-child td{border-bottom:0}.d4 .tb tbody tr{cursor:pointer}.d4 .tb tbody tr:hover{background:#fafbfc}.d4 .tb th:first-child,.d4 .tb td:first-child{width:36px;padding-right:0}
.d4 .tb .tt{color:#17181c;font-weight:500}.d4 .tb .done .tt{text-decoration:line-through;color:var(--mut)}.d4 .rl{display:inline-flex;align-items:center;gap:6px}.d4 .rl i{width:8px;height:8px;border-radius:2px}.d4 .mu{color:#a6a8af}
.d4 .ck4{width:17px;height:17px;border-radius:5px;border:1.5px solid #b5b7be;display:grid;place-items:center;color:transparent}.d4 .ck4:hover{border-color:var(--k)}.d4 .done .ck4{background:var(--k);border-color:var(--k);color:#fff}.d4 .dot4{display:block;width:8px;height:8px;border-radius:50%;margin-left:4px}
.d4 .empty4{color:var(--mut);padding:10px 2px}
.d4 .heat{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}.d4 .heat>small{color:var(--mut);font-size:12px;padding:4px 6px}
.d4 .hc{min-height:86px;border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;text-align:left;transition:transform .12s}.d4 .hc:hover{transform:scale(1.02)}
.d4 .hc b{font-weight:500}.d4 .hc small{font-size:11.5px;color:#45474e}.d4 .hc.dk{color:#fff}.d4 .hc.dk small{color:rgba(255,255,255,.85)}.d4 .hc.out{opacity:.4}.d4 .hc.td{box-shadow:inset 0 0 0 2px #17181c}
.d4 .road{border:1px solid var(--line);border-radius:12px;overflow:hidden}.d4 .rd-h,.d4 .rd{display:grid;grid-template-columns:1.1fr 1fr 80px 1.6fr;gap:18px;align-items:center;padding:12px 16px}
.d4 .rd-h{background:var(--panel);color:var(--mut);font-size:12px;padding:8px 16px;border-bottom:1px solid var(--line)}.d4 .rd{width:100%;text-align:left;border-bottom:1px solid var(--line)}.d4 .rd:last-child{border-bottom:0}.d4 .rd:hover{background:#fafbfc}
.d4 .rd-n{display:flex;align-items:center;gap:10px;font-weight:500}.d4 .rd-p{display:flex;align-items:center;gap:10px}.d4 .rd-p small{color:var(--mut);width:34px}.d4 .rd-c{color:#45474e}
.d4 .bar4{flex:1;height:8px;border-radius:4px;background:#eceef1;overflow:hidden;display:block}.d4 .bar4>span{display:block;height:100%;border-radius:4px}
.d4 .strip4{display:grid;grid-template-columns:repeat(var(--sn,28),1fr);gap:2px}.d4 .strip4 i{height:16px;border-radius:3px;background:#eef0f3}.d4 .strip4 i.mon{box-shadow:-2px 0 0 #fff,-3px 0 0 #d9dbe0}
.d4 .abig{display:flex;align-items:center;gap:14px;max-width:520px}.d4 .abig b{font-size:18px;font-weight:600}.d4 .back4{display:flex;align-items:center;gap:4px;color:var(--mut);margin-bottom:10px}
/* móvil */
.d4 .m4{height:100%;display:flex;flex-direction:column;position:relative}.d4 .mt4{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line);font-weight:600}.d4 .mt4 img{width:24px;height:24px;border-radius:6px}.d4 .mt4 .dn4{margin-left:auto}
.d4 .m4-sc{flex:1;overflow:auto;padding:16px 14px 30px}.d4 .m4 h1{font-size:19px}.d4 .m4 .h4{flex-wrap:wrap;align-items:flex-start}
.d4 .tb4{display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid var(--line);padding:6px 0 calc(8px + env(safe-area-inset-bottom))}.d4 .tb4 button{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11px;color:var(--mut)}.d4 .tb4 .on{color:#17181c;font-weight:500}.d4 .tb4 .nw4{color:var(--acc);font-weight:500}
.d4 .vl{border:1px solid var(--line);border-radius:12px;overflow:hidden}.d4 .vl-h,.d4 .vl-b{display:grid;grid-template-columns:34px repeat(var(--n),1fr)}
.d4 .vl-h{background:var(--panel);border-bottom:1px solid var(--line)}.d4 .vl-h b{display:flex;align-items:center;gap:5px;font-weight:500;font-size:11.5px;padding:7px 4px;min-width:0;overflow:hidden}.d4 .vl-h i{width:7px;height:7px;border-radius:2px;flex:none}
.d4 .vl-b{position:relative;overflow:hidden}.d4 .vl-hr{position:relative}.d4 .vl-hr span{position:absolute;left:0;right:4px;text-align:right;font-size:10px;color:var(--mut);padding-top:2px}
.d4 .vl-c{position:relative;border-left:1px solid var(--line);background:repeating-linear-gradient(to bottom,transparent 0,transparent 43px,#f0f1f4 43px,#f0f1f4 44px)}
.d4 .vb{position:absolute;left:2px;right:2px;background:var(--kb);color:var(--kt);border-radius:6px;padding:3px 5px;text-align:left;overflow:hidden;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--k) 22%,transparent)}.d4 .vb b{font-weight:500;font-size:11px;line-height:1.2;display:block}.d4 .vb.done{opacity:.45}
.d4 .nowh{position:absolute;left:34px;right:0;height:2px;background:#e5484d;z-index:2}
.d4 .m4 .ln{grid-template-columns:56px 1fr;min-height:40px}.d4 .m4 .ln-l{padding:0 8px}.d4 .m4 .bk{top:8px;bottom:8px;padding:0}
.d4 .m4 .hc{min-height:46px;padding:6px;border-radius:8px}
.d4 .m4 .rd{grid-template-columns:1fr auto;gap:8px}.d4 .m4 .rd .strip4{grid-column:1/-1;--sn:14}.d4 .m4 .rd-p{grid-column:1/-1}.d4 .m4 .rd-c{grid-row:1;grid-column:2}
.d4 .m4 .strip4{--sn:14}
.d4 .tbm{border:1px solid var(--line);border-radius:12px;overflow:hidden}.d4 .tbm-r{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--line)}.d4 .tbm-r:last-child{border-bottom:0}
.d4 .tbm-r>button:last-child{display:flex;flex-direction:column;text-align:left;flex:1;min-width:0}.d4 .tbm-r b{font-weight:500}.d4 .tbm-r small{color:var(--mut)}.d4 .tbm-r.done b{text-decoration:line-through;color:var(--mut)}
`
export default { name: 'Carriles', render, css }
