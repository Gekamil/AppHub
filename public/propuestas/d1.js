// 1 · Agenda: todo es tiempo. Rejilla horaria como Notion Calendar / Apple Calendar.
import { TK, addD, FK, DSH, ic, esc, fmt, nowH, cap, MONTHS } from './core.js'

const TABS = [['hoy', 'Hoy', 'sun'], ['cal', 'Calendario', 'cal'], ['areas', 'Áreas', 'grid']]

function grid(c, days, mob, open) {
  const H = mob ? 50 : 56, n = nowH()
  const head = days.length > 1 ? `<div class="g-head"><span></span>${days.map((k) => { const d = FK(k); return `<button class="g-dh${k === TK ? ' td' : ''}" data-a="day" data-v="${k}" data-mode="dia"><small>${DSH[d.getDay()]}</small><b>${d.getDate()}</b></button>` }).join('')}</div>` : ''
  const ad = days.map((k) => c.allDay(k)), hasAd = ad.some((l) => l.length)
  const allday = hasAd ? `<div class="g-ad"><span>todo el día</span>${ad.map((l) => `<div>${l.slice(0, 2).map((x) => pill(c, x)).join('')}${l.length > 2 ? `<small>+${l.length - 2}</small>` : ''}</div>`).join('')}</div>` : ''
  const cols = days.map((k) => {
    const blocks = c.pack(c.timed(k)).map(({ x, col, cols }) => {
      const k2 = c.col(x), top = x.s * H, h = Math.max((x.e - x.s) * H - 3, 22), short = h < 40
      return `<button class="ev${x.done ? ' done' : ''}${short ? ' short' : ''}" data-a="open" data-id="${x.id}" style="top:${top}px;height:${h}px;left:calc(${(col / cols) * 100}% + 2px);width:calc(${100 / cols}% - 5px);--kb:${k2.bg};--kt:${k2.tx};--k:${k2.s}"><b>${esc(x.t)}</b>${short ? `<span>${fmt(x.s)}</span>` : `<span>${fmt(x.s)} a ${fmt(x.e)}${x.sub ? ', ' + esc(x.sub) : ''}</span>`}</button>`
    }).join('')
    return `<div class="g-col${k === TK ? ' td' : ''}">${blocks}${k === TK ? `<i class="now" style="top:${n * H}px"></i>` : ''}</div>`
  }).join('')
  const hours = Array.from({ length: 24 }, (_, h) => `<span style="top:${h * H}px">${h ? pad2(h) + ':00' : ''}</span>`).join('')
  return `<div class="g${open ? ' open' : ''}" style="--n:${days.length}">${head}${allday}<div class="g-sc" data-k="g${days.length}" data-top="${(days.includes(TK) ? Math.min(Math.max(7, n - 4), 13) : 7.5) * H}"><div class="g-in" style="height:${24 * H}px"><div class="g-hr">${hours}</div>${cols}</div></div></div>`
}
const pad2 = (h) => String(h).padStart(2, '0')
const pill = (c, x) => { const k = c.col(x); return `<button class="pill${x.done ? ' done' : ''}" data-a="open" data-id="${x.id}" style="--kb:${k.bg};--kt:${k.tx};--k:${k.s}">${x.s != null ? `<em>${fmt(x.s)}</em> ` : ''}${esc(x.t)}</button>` }
const check = (c, x) => { const k = c.col(x); return `<div class="tk${x.done ? ' done' : ''}"><button class="ck" data-a="tog" data-id="${x.id}" style="--k:${k.s}" aria-label="Hecha">${ic('check', 13)}</button><button class="tk-t" data-a="open" data-id="${x.id}">${esc(x.t)}</button><i style="background:${k.s}"></i></div>` }

function mini(c, st) {
  const m = FK(st.sel).getMonth()
  return `<div class="mini"><div class="mini-h"><b>${c.monthTitle(st.sel)}</b><span><button data-a="nav" data-v="-1" aria-label="Anterior">${ic('left', 16)}</button><button data-a="nav" data-v="1" aria-label="Siguiente">${ic('right', 16)}</button></span></div>
   <div class="mini-g">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<small>${d}</small>`).join('')}${c.monthGrid(st.sel).map((k) => `<button class="${FK(k).getMonth() !== m ? 'out' : ''}${k === TK ? ' td' : ''}${k === st.sel ? ' sel' : ''}" data-a="day" data-v="${k}">${FK(k).getDate()}${c.items(k).length ? '<i></i>' : ''}</button>`).join('')}</div></div>`
}

function month(c, st, mob) {
  const m = FK(st.sel).getMonth()
  if (mob) return `<div class="mm">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<small>${d}</small>`).join('')}${c.monthGrid(st.sel).map((k) => { const xs = c.items(k); return `<button class="${FK(k).getMonth() !== m ? 'out' : ''}${k === TK ? ' td' : ''}${k === st.sel ? ' sel' : ''}" data-a="day" data-v="${k}"><b>${FK(k).getDate()}</b><span>${xs.slice(0, 3).map((x) => `<i style="background:${c.col(x).s}"></i>`).join('')}</span></button>` }).join('')}</div>
    <div class="mm-list"><h3>${c.dayLabel(st.sel)}</h3>${dayList(c, st.sel)}</div>`
  return `<div class="mg">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => `<small>${d}</small>`).join('')}${c.monthGrid(st.sel).map((k) => { const xs = c.items(k); return `<div class="mg-c${FK(k).getMonth() !== m ? ' out' : ''}${k === TK ? ' td' : ''}"><button class="mg-n" data-a="day" data-v="${k}" data-mode="dia">${FK(k).getDate()}</button>${xs.slice(0, 3).map((x) => pill(c, x)).join('')}${xs.length > 3 ? `<button class="more" data-a="day" data-v="${k}" data-mode="dia">${xs.length - 3} más</button>` : ''}</div>` }).join('')}</div>`
}
const dayList = (c, k) => { const xs = c.items(k); return xs.length ? `<div class="dl">${xs.map((x) => { const kk = c.col(x); return `<button class="dl-r${x.done ? ' done' : ''}" data-a="open" data-id="${x.id}"><span class="dl-t">${x.s != null ? fmt(x.s) : x.ty === 'ev' ? 'Día' : 'Tarea'}</span><span class="dl-b" style="--kb:${kk.bg};--kt:${kk.tx}">${esc(x.t)}</span></button>` }).join('')}</div>` : '<p class="empty">Nada este día</p>' }

function areas(c, st, mob) {
  const A = c.D.areas
  if (st.area) {
    const a = A.find((z) => z.id === st.area); if (!a) return ''
    const s = c.areaStats(a), k = c.rcol(c.areaRole(a)), pend = s.ts.filter((x) => !x.done), done = s.ts.filter((x) => x.done), evs = s.xs.filter((x) => x.ty === 'ev' && x.day >= TK).sort((p, q) => p.day.localeCompare(q.day)).slice(0, 8)
    return `<div class="ad"><button class="back" data-a="areas">${ic('left', 18)} Áreas</button><h1><i style="background:${k.s}"></i>${esc(a.n)}</h1>
     <div class="bar1"><span style="width:${s.pct}%;background:${k.s}"></span></div><p class="sub">${s.done} de ${s.ts.length} tareas hechas</p>
     <div class="ad-cols"><section><h3>Pendiente</h3>${pend.map((x) => check(c, x)).join('') || '<p class="empty">Todo hecho</p>'}<button class="addrow" data-a="new">${ic('plus', 16)} Añadir tarea</button>${done.length ? `<h3>Hecho</h3>${done.map((x) => check(c, x)).join('')}` : ''}</section>
     <section><h3>En el calendario</h3>${evs.map((x) => `<button class="ad-ev" data-a="open" data-id="${x.id}"><b>${c.dayLabel(x.day)}</b><span>${esc(x.t)}</span><small>${c.range(x)}</small></button>`).join('') || '<p class="empty">Nada programado</p>'}</section></div></div>`
  }
  return `<div class="al">${mob ? '' : '<div class="al-h"><span>Área</span><span>Progreso</span><span>Siguiente</span></div>'}${A.map((a) => { const s = c.areaStats(a), k = c.rcol(c.areaRole(a)); return `<button class="al-r" data-a="area" data-id="${a.id}"><span class="al-n"><i style="background:${k.s}"></i>${esc(a.n)}</span><span class="al-p"><span class="bar1"><span style="width:${s.pct}%;background:${k.s}"></span></span><small>${s.done}/${s.ts.length}</small></span><span class="al-x">${s.next ? `${c.dayLabel(s.next.day)}, ${esc(s.next.t)}` : 'Nada próximo'}</span></button>` }).join('')}</div>${c.D.areasDemo ? '<p class="hint">Aún no tienes áreas: aquí se muestran tus roles como ejemplo.</p>' : ''}`
}

function render(c, st, mob) {
  const mode = st.mode[1], k = st.sel
  const days = mode === 'semana' ? Array.from({ length: mob ? 3 : 7 }, (_, i) => addD(mob ? k : c.weekStart(k), i)) : [k]
  const segs = `<div class="seg">${[['dia', 'Día'], ['semana', mob ? '3 días' : 'Semana'], ['mes', 'Mes']].map(([v, l]) => `<button class="${mode === v ? 'on' : ''}" data-a="mode" data-v="${v}">${l}</button>`).join('')}</div>`
  const navs = `<div class="navs"><button class="today" data-a="nav" data-v="0">Hoy</button><button data-a="nav" data-v="-1" aria-label="Anterior">${ic('left', 18)}</button><button data-a="nav" data-v="1" aria-label="Siguiente">${ic('right', 18)}</button></div>`
  const untimed = c.tasks(k), ad = c.allDay(k)
  if (!mob) {
    const title = st.tab === 'hoy' ? c.longDate(k) : st.tab === 'cal' ? c.monthTitle(k) : 'Áreas'
    const main = st.tab === 'hoy' ? grid(c, [k], false) : st.tab === 'cal' ? (mode === 'mes' ? month(c, st, false) : grid(c, days, false)) : areas(c, st, false)
    const side = st.tab === 'hoy' ? `<aside class="side"><h3>Sin hora</h3>${untimed.map((x) => check(c, x)).join('') || '<p class="empty">Ninguna tarea suelta</p>'}<button class="addrow" data-a="new">${ic('plus', 16)} Añadir tarea</button>
      <h3>Después</h3>${c.upcoming(k, 6).map((x) => `<button class="up" data-a="open" data-id="${x.id}"><small>${c.dayLabel(x.day)}${x.s != null ? ', ' + fmt(x.s) : ''}</small><span><i style="background:${c.col(x).s}"></i>${esc(x.t)}</span></button>`).join('')}</aside>` : ''
    return `<div class="a1${side ? ' with-side' : ''}"><nav class="rail"><div class="brand"><img src="/logo.png" alt="">StudentHub</div><button class="new" data-a="new">${ic('plus', 18)} Nueva tarea</button>
      <div class="tabs">${TABS.map(([t, l, i]) => `<button class="${st.tab === t ? 'on' : ''}" data-a="tab" data-v="${t}">${ic(i, 18)}${l}${t === 'hoy' ? `<small>${c.items(TK).filter((x) => !x.done).length}</small>` : ''}</button>`).join('')}</div>
      ${mini(c, st)}<h4>Roles</h4>${c.D.roles.map((r) => `<div class="role"><i style="background:${c.rcol(r).s}"></i>${esc(r.n)}<small>${c.items(k).filter((x) => x.r === r.id).length || ''}</small></div>`).join('')}</nav>
      <main><header class="top"><h1>${title}</h1>${st.tab !== 'areas' ? navs : ''}${st.tab === 'cal' ? segs : ''}</header><div class="body">${main}</div></main>${side}${c.overlays()}</div>`
  }
  // móvil
  const d = FK(k), ws = c.weekStart(k)
  const strip = `<div class="strip">${Array.from({ length: 7 }, (_, i) => addD(ws, i)).map((z) => `<button class="${z === k ? 'sel' : ''}${z === TK ? ' td' : ''}" data-a="day" data-v="${z}"><small>${DSH[FK(z).getDay()].slice(0, 1)}</small><b>${FK(z).getDate()}</b>${c.items(z).length ? '<i></i>' : ''}</button>`).join('')}</div>`
  const title = st.tab === 'hoy' ? `${cap(DSH[d.getDay()])} ${d.getDate()}` : st.tab === 'cal' ? cap(MONTHS[d.getMonth()]) : 'Áreas'
  let body = ''
  if (st.tab === 'hoy') body = `${ad.length || untimed.length ? `<div class="loose">${ad.map((x) => pill(c, x)).join('')}${untimed.map((x) => `<span class="lt${x.done ? ' done' : ''}"><button class="ck" data-a="tog" data-id="${x.id}" style="--k:${c.col(x).s}" aria-label="Hecha">${ic('check', 12)}</button><button data-a="open" data-id="${x.id}">${esc(x.t)}</button></span>`).join('')}</div>` : ''}${grid(c, [k], true)}`
  else if (st.tab === 'cal') body = mode === 'mes' ? `<div class="scroll" data-k="mm">${month(c, st, true)}</div>` : grid(c, days, true)
  else body = `<div class="scroll" data-k="ar">${areas(c, st, true)}</div>`
  return `<div class="m1"><header class="mtop"><div class="mrow"><h1>${title}</h1>${st.tab !== 'areas' ? `<button class="today" data-a="nav" data-v="0">Hoy</button>` : ''}</div>${st.tab === 'cal' ? segs : ''}${st.tab === 'hoy' || (st.tab === 'cal' && mode !== 'mes') ? strip : ''}</header>
    <div class="mbody">${body}</div><button class="fab" data-a="new" aria-label="Nueva tarea">${ic('plus', 24)}</button>
    <nav class="tabbar">${TABS.map(([t, l, i]) => `<button class="${st.tab === t ? 'on' : ''}" data-a="tab" data-v="${t}">${ic(i, 22)}<span>${l}</span></button>`).join('')}</nav>${c.overlays()}</div>`
}

const css = `
.d1{--line:#ececf0;--mut:#7a7a83;font-size:14px}
.d1 .a1{display:grid;grid-template-columns:248px 1fr;height:100%}.d1 .a1.with-side{grid-template-columns:248px 1fr 300px}
.d1 .rail{border-right:1px solid var(--line);padding:16px 14px;display:flex;flex-direction:column;gap:6px;overflow:auto}
.d1 .brand{display:flex;align-items:center;gap:10px;font-weight:600;font-size:15px;padding:2px 6px 10px}.d1 .brand img{width:28px;height:28px;border-radius:8px}
.d1 .new{display:flex;align-items:center;gap:8px;background:var(--acc);color:#fff;border-radius:10px;padding:9px 12px;font-weight:500;margin-bottom:8px}
.d1 .tabs button{display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;border-radius:8px;color:#3f3f46}.d1 .tabs button:hover{background:#f4f4f6}
.d1 .tabs button.on{background:#f0f0f3;color:#18181b;font-weight:500}.d1 .tabs small{margin-left:auto;color:var(--mut)}
.d1 .mini{margin:14px 0 6px}.d1 .mini-h{display:flex;justify-content:space-between;align-items:center;padding:0 4px 6px;font-size:13px}.d1 .mini-h span{display:flex}.d1 .mini-h button{width:26px;height:26px;display:grid;place-items:center;border-radius:6px;color:var(--mut)}
.d1 .mini-g{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;row-gap:2px}.d1 .mini-g small{font-size:10.5px;color:var(--mut);padding:4px 0}
.d1 .mini-g button{position:relative;height:28px;font-size:12px;border-radius:50%;aspect-ratio:1;width:28px;margin:auto}.d1 .mini-g button:hover{background:#f1f1f3}
.d1 .mini-g .out{color:#b8b8bf}.d1 .mini-g .td{color:var(--acc);font-weight:700}.d1 .mini-g .sel{background:var(--acc)!important;color:#fff}
.d1 .mini-g i{position:absolute;bottom:3px;left:50%;width:3px;height:3px;margin-left:-1.5px;border-radius:50%;background:#b0b0b8}.d1 .mini-g .sel i{background:#fff}
.d1 h4{font-size:12px;font-weight:500;color:var(--mut);margin:12px 6px 4px}
.d1 .role{display:flex;align-items:center;gap:10px;padding:5px 8px;font-size:13px;color:#3f3f46}.d1 .role i{width:10px;height:10px;border-radius:3px}.d1 .role small{margin-left:auto;color:var(--mut)}
.d1 main{display:flex;flex-direction:column;min-width:0;min-height:0}
.d1 .top{display:flex;align-items:center;gap:14px;padding:16px 22px 12px;border-bottom:1px solid var(--line)}.d1 .top h1{font-size:21px;font-weight:600;margin-right:auto}
.d1 .navs{display:flex;align-items:center;gap:2px}.d1 .navs button{height:32px;min-width:32px;display:grid;place-items:center;border-radius:8px;color:#3f3f46}.d1 .navs button:hover{background:#f1f1f3}
.d1 .today{border:1px solid var(--line);padding:0 12px;border-radius:8px;height:32px;font-size:13px}
.d1 .seg{display:flex;background:#f1f1f3;border-radius:9px;padding:3px}.d1 .seg button{padding:5px 12px;border-radius:7px;font-size:13px;color:#55555c}.d1 .seg .on{background:#fff;color:#18181b;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.d1 .body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column}
.d1 .g{display:flex;flex-direction:column;flex:1;min-height:0}
.d1 .g-head,.d1 .g-ad{display:grid;grid-template-columns:56px repeat(var(--n),1fr);border-bottom:1px solid var(--line)}
.d1 .g-dh{display:flex;flex-direction:column;align-items:center;padding:8px 0 6px;gap:2px}.d1 .g-dh small{font-size:11px;color:var(--mut)}.d1 .g-dh b{font-size:18px;font-weight:500;width:34px;height:34px;display:grid;place-items:center;border-radius:50%}
.d1 .g-dh.td b{background:var(--acc);color:#fff}
.d1 .g-ad{padding:4px 0}.d1 .g-ad>span{font-size:10.5px;color:var(--mut);text-align:right;padding:5px 8px 0 0}.d1 .g-ad>div{display:flex;flex-direction:column;gap:2px;padding:0 3px;min-width:0}.d1 .g-ad small{font-size:11px;color:var(--mut);padding-left:6px}
.d1 .g-sc{flex:1;overflow:auto;min-height:0}.d1 .g-in{position:relative;display:grid;grid-template-columns:56px repeat(var(--n),1fr)}
.d1 .g-hr{position:relative}.d1 .g-hr span{position:absolute;right:8px;font-size:10.5px;color:var(--mut);transform:translateY(-50%)}
.d1 .g-col{position:relative;border-left:1px solid var(--line);background:repeating-linear-gradient(to bottom,transparent 0,transparent 55px,var(--line) 55px,var(--line) 56px)}
.d1.mob .g-col{background:repeating-linear-gradient(to bottom,transparent 0,transparent 49px,var(--line) 49px,var(--line) 50px)}
.d1 .ev{position:absolute;text-align:left;background:var(--kb);color:var(--kt);border-radius:7px;padding:4px 8px;overflow:hidden;display:flex;flex-direction:column;gap:1px;transition:filter .15s}
.d1 .ev:hover{filter:brightness(.97)}.d1 .ev b{font-weight:500;font-size:12.5px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.d1 .ev span{font-size:11px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.d1 .ev.short{flex-direction:row;align-items:center;gap:6px;padding:2px 8px}.d1 .ev.done{opacity:.5}.d1 .ev.done b{text-decoration:line-through}
.d1 .now{position:absolute;left:-1px;right:0;height:2px;background:#e5484d;z-index:2}.d1 .now::before{content:"";position:absolute;left:-5px;top:-4px;width:10px;height:10px;border-radius:50%;background:#e5484d}
.d1 .pill{display:block;width:100%;text-align:left;font-size:11.5px;padding:2px 7px;border-radius:5px;background:var(--kb);color:var(--kt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.d1 .pill em{font-style:normal;opacity:.75}.d1 .pill.done{opacity:.5;text-decoration:line-through}
.d1 .side{border-left:1px solid var(--line);padding:18px 16px;overflow:auto;display:flex;flex-direction:column;gap:4px}
.d1 h3{font-size:12.5px;font-weight:600;color:#3f3f46;margin:10px 4px 6px}.d1 .side h3:first-child{margin-top:0}
.d1 .tk{display:flex;align-items:center;gap:10px;padding:6px 4px;border-radius:8px}.d1 .tk:hover{background:#f6f6f8}.d1 .tk i{width:6px;height:6px;border-radius:50%;margin-left:auto;flex:none}
.d1 .ck{flex:none;width:18px;height:18px;border-radius:5px;border:1.6px solid #b4b4bc;color:transparent;display:grid;place-items:center}.d1 .ck:hover{border-color:var(--k)}
.d1 .done .ck,.d1 .lt.done .ck{background:var(--k);border-color:var(--k);color:#fff}.d1 .tk-t{text-align:left;flex:1;min-width:0}.d1 .tk.done .tk-t{text-decoration:line-through;color:var(--mut)}
.d1 .addrow{display:flex;align-items:center;gap:8px;color:var(--mut);padding:6px 4px;font-size:13px}.d1 .addrow:hover{color:#18181b}
.d1 .up{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:7px 4px;border-radius:8px;text-align:left}.d1 .up:hover{background:#f6f6f8}.d1 .up small{font-size:11.5px;color:var(--mut)}.d1 .up span{display:flex;align-items:center;gap:8px}.d1 .up i{width:7px;height:7px;border-radius:2px}
.d1 .empty{color:var(--mut);font-size:13px;padding:4px}
.d1 .mg{flex:1;display:grid;grid-template-columns:repeat(7,1fr);grid-template-rows:auto repeat(6,1fr);min-height:560px}.d1 .mg>small{font-size:11.5px;color:var(--mut);padding:8px 10px;border-bottom:1px solid var(--line)}
.d1 .mg-c{border-right:1px solid var(--line);border-bottom:1px solid var(--line);padding:4px 5px;display:flex;flex-direction:column;gap:2px;min-width:0;overflow:hidden}.d1 .mg-c.out{background:#fafafb}.d1 .mg-c.out .mg-n{color:#b8b8bf}
.d1 .mg-n{align-self:flex-start;font-size:12.5px;width:26px;height:26px;border-radius:50%;display:grid;place-items:center}.d1 .mg-n:hover{background:#f1f1f3}.d1 .mg-c.td .mg-n{background:var(--acc);color:#fff}
.d1 .more{font-size:11px;color:var(--mut);text-align:left;padding-left:6px}
.d1 .al{padding:10px 22px}.d1 .al-h,.d1 .al-r{display:grid;grid-template-columns:1.2fr 1fr 1.4fr;gap:20px;align-items:center}.d1 .al-h{font-size:12px;color:var(--mut);padding:8px 10px;border-bottom:1px solid var(--line)}
.d1 .al-r{width:100%;text-align:left;padding:14px 10px;border-bottom:1px solid var(--line)}.d1 .al-r:hover{background:#fafafb}
.d1 .al-n{display:flex;align-items:center;gap:10px;font-weight:500}.d1 .al-n i,.d1 .ad h1 i{width:12px;height:12px;border-radius:4px;flex:none}
.d1 .al-p{display:flex;align-items:center;gap:10px}.d1 .al-p small{color:var(--mut);font-size:12px}.d1 .al-x{color:#55555c;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.d1 .bar1{flex:1;height:6px;border-radius:3px;background:#efeff2;overflow:hidden;display:block}.d1 .bar1>span{display:block;height:100%;border-radius:3px}
.d1 .hint{color:var(--mut);font-size:12.5px;padding:12px 32px}
.d1 .ad{padding:18px 26px;max-width:980px}.d1 .back{display:flex;align-items:center;gap:4px;color:var(--mut);font-size:13px;margin-bottom:10px}
.d1 .ad h1{display:flex;align-items:center;gap:12px;font-size:24px;font-weight:600;margin-bottom:14px}.d1 .ad .bar1{max-width:420px}.d1 .sub{color:var(--mut);font-size:13px;margin-top:6px}
.d1 .ad-cols{display:grid;grid-template-columns:1fr 1fr;gap:36px;margin-top:20px}
.d1 .ad-ev{display:grid;grid-template-columns:90px 1fr;gap:2px 12px;width:100%;text-align:left;padding:9px 6px;border-bottom:1px solid var(--line)}.d1 .ad-ev b{font-weight:500;font-size:13px}.d1 .ad-ev small{grid-column:2;color:var(--mut);font-size:12px}
/* móvil */
.d1 .m1{height:100%;display:flex;flex-direction:column;position:relative}
.d1 .mtop{padding:14px 16px 0;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:10px}.d1 .mrow{display:flex;align-items:center;justify-content:space-between}.d1 .mrow h1{font-size:26px;font-weight:600}
.d1 .m1 .seg{align-self:stretch}.d1 .m1 .seg button{flex:1}
.d1 .strip{display:grid;grid-template-columns:repeat(7,1fr);padding-bottom:8px}.d1 .strip button{display:flex;flex-direction:column;align-items:center;gap:3px;position:relative;padding:2px 0 6px}
.d1 .strip small{font-size:11px;color:var(--mut)}.d1 .strip b{font-weight:500;font-size:16px;width:34px;height:34px;display:grid;place-items:center;border-radius:50%}.d1 .strip .td b{color:var(--acc);font-weight:700}.d1 .strip .sel b{background:var(--acc);color:#fff}
.d1 .strip i{position:absolute;bottom:0;width:4px;height:4px;border-radius:50%;background:#b0b0b8}
.d1 .mbody{flex:1;min-height:0;display:flex;flex-direction:column}.d1 .scroll{flex:1;overflow:auto;padding-bottom:90px}
.d1 .m1 .g-sc{padding-bottom:80px}.d1 .m1 .g-head,.d1 .m1 .g-ad,.d1 .m1 .g-in{grid-template-columns:46px repeat(var(--n),1fr)}
.d1 .loose{display:flex;flex-wrap:wrap;gap:6px;padding:10px 14px;border-bottom:1px solid var(--line)}.d1 .loose .pill{width:auto;font-size:12.5px;padding:5px 10px;border-radius:8px}
.d1 .lt{display:inline-flex;align-items:center;gap:7px;background:#f4f4f6;border-radius:8px;padding:5px 10px 5px 7px;font-size:12.5px}.d1 .lt.done button:last-child{text-decoration:line-through;color:var(--mut)}
.d1 .fab{position:absolute;right:16px;bottom:calc(82px + env(safe-area-inset-bottom));width:54px;height:54px;border-radius:16px;background:var(--acc);color:#fff;display:grid;place-items:center;box-shadow:0 8px 20px rgba(0,0,0,.2);z-index:5}
.d1 .tabbar{display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid var(--line);background:#fff;padding:6px 0 calc(8px + env(safe-area-inset-bottom))}.d1 .tabbar button{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11px;color:var(--mut);padding:4px}.d1 .tabbar .on{color:#18181b;font-weight:500}
.d1 .mm{display:grid;grid-template-columns:repeat(7,1fr);padding:6px 10px;text-align:center}.d1 .mm>small{font-size:11px;color:var(--mut);padding:6px 0}
.d1 .mm button{display:flex;flex-direction:column;align-items:center;gap:3px;padding:4px 0 6px}.d1 .mm b{font-weight:500;width:32px;height:32px;display:grid;place-items:center;border-radius:50%}.d1 .mm .out b{color:#bcbcc3}.d1 .mm .td b{color:var(--acc);font-weight:700}.d1 .mm .sel b{background:var(--acc);color:#fff}
.d1 .mm span{display:flex;gap:2px;height:5px}.d1 .mm i{width:5px;height:5px;border-radius:50%}
.d1 .mm-list{border-top:1px solid var(--line);padding:12px 16px}.d1 .mm-list h3{margin:0 0 8px;font-size:15px}
.d1 .dl{display:flex;flex-direction:column;gap:6px}.d1 .dl-r{display:grid;grid-template-columns:48px 1fr;gap:10px;align-items:center;text-align:left}.d1 .dl-t{font-size:12px;color:var(--mut)}.d1 .dl-b{background:var(--kb);color:var(--kt);border-radius:9px;padding:9px 12px;font-weight:500}.d1 .dl-r.done .dl-b{opacity:.5;text-decoration:line-through}
.d1.mob .al{padding:6px 16px}.d1.mob .al-r{grid-template-columns:1fr;gap:8px;padding:14px 4px}.d1.mob .ad{padding:14px 16px}.d1.mob .ad-cols{grid-template-columns:1fr;gap:10px}
`
export default { name: 'Agenda', render, css }
