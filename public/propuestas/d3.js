// 3 · Reloj: el día es una esfera de 24 h. Expresivo, con la fecha festoneada y el progreso ondulado de StudentHub.
import { TK, addD, FK, DSH, DAYS, ic, esc, fmt, nowH, durL } from './core.js'

const TAU = Math.PI * 2
const pt = (cx, cy, r, h) => { const a = (h / 24) * TAU - Math.PI / 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] }
const arc = (cx, cy, r, h0, h1) => { const [x0, y0] = pt(cx, cy, r, h0), [x1, y1] = pt(cx, cy, r, h1); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${h1 - h0 > 12 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}` }
// forma de galleta (la fecha festoneada de StudentHub)
const scallop = (s, n = 12, amp = 0.07) => { let d = ''; for (let i = 0; i <= 120; i++) { const a = (i / 120) * TAU, r = (s / 2) * (1 - amp + amp * Math.cos(n * a)); d += `${i ? 'L' : 'M'}${(s / 2 + r * Math.cos(a)).toFixed(2)} ${(s / 2 + r * Math.sin(a)).toFixed(2)}` } return d + 'Z' }
const badge = (s, txt, cls = '') => `<span class="sc ${cls}" style="width:${s}px;height:${s}px"><svg viewBox="0 0 ${s} ${s}"><path d="${scallop(s)}"/></svg><b>${txt}</b></span>`
const waveLine = (pct, w = 260, col = 'var(--acc)') => { let d = ''; for (let x = 0; x <= w; x += 2) d += `${x ? 'L' : 'M'}${x} ${(6 + 3.2 * Math.sin(x / 5)).toFixed(2)}`; return `<svg class="wave" viewBox="0 0 ${w} 12" preserveAspectRatio="none"><path d="${d}" pathLength="100" class="wv-bg"/><path d="${d}" pathLength="100" stroke="${col}" stroke-dasharray="${pct} 100" class="wv-fg"/></svg>` }
const waveRing = (pct, s, col) => { const c = s / 2, R = s / 2 - 6; let d = ''; for (let i = 0; i <= 180; i++) { const a = (i / 180) * TAU - Math.PI / 2, r = R + 2.2 * Math.sin(14 * (a + Math.PI / 2)); d += `${i ? 'L' : 'M'}${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}` }
  return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><path d="${d}" fill="none" stroke="rgba(0,0,0,.08)" stroke-width="5"/><path d="${d}" pathLength="100" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${pct} 100"/></svg>` }

function dial(c, k, S, full) {
  const cx = S / 2, W = full ? S * 0.085 : S * 0.13, R = S / 2 - W / 2 - (full ? 22 : 2), n = nowH()
  const ev = c.pack(c.timed(k))
  const arcs = ev.map(({ x, col, cols }) => { const r = R - (cols > 1 ? (col - (cols - 1) / 2) * (W / cols) : 0), w = W / Math.max(1, cols) - (cols > 1 ? 1.5 : 0), k2 = c.col(x)
    return `<path d="${arc(cx, cx, r, x.s, Math.max(x.e, x.s + 0.25))}" stroke="${k2.s}" stroke-width="${w}" ${full ? `data-a="open" data-id="${x.id}"` : ''} class="ar${x.done ? ' dn' : ''}"><title>${esc(x.t)}</title></path>` }).join('')
  const night = `<path d="${arc(cx, cx, R, 0, 7)}" stroke="rgba(0,0,0,.035)" stroke-width="${W}"/><path d="${arc(cx, cx, R, 22, 23.999)}" stroke="rgba(0,0,0,.035)" stroke-width="${W}"/>`
  const ticks = full ? Array.from({ length: 24 }, (_, h) => { const [x0, y0] = pt(cx, cx, R + W / 2 + 4, h), [x1, y1] = pt(cx, cx, R + W / 2 + (h % 6 ? 7 : 10), h); return `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="tk"/>` }).join('') + [0, 6, 12, 18].map((h) => { const [x, y] = pt(cx, cx, R + W / 2 + 19, h); return `<text x="${x}" y="${y}" class="hl">${h}</text>` }).join('') : ''
  const hand = k === TK ? (() => { const [x, y] = pt(cx, cx, R, n), [x0, y0] = pt(cx, cx, R - W / 2 - (full ? 14 : 3), n); return `<line x1="${x0}" y1="${y0}" x2="${x}" y2="${y}" class="hand"/><circle cx="${x}" cy="${y}" r="${full ? 6 : 2.5}" class="hd"/>` })() : ''
  return `<svg class="dial" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" fill="none" stroke-linecap="round"><circle cx="${cx}" cy="${cx}" r="${R}" stroke="var(--track)" stroke-width="${W}"/>${night}${arcs}${ticks}${hand}</svg>`
}

function centre(c, k) {
  const n = nowH(), xs = c.timed(k), cur = k === TK && xs.find((x) => x.s <= n && x.e > n), nx = xs.find((x) => (k === TK ? x.s > n : true))
  if (cur) return `<small>Ahora</small><b>${esc(cur.t)}</b><span>quedan ${durL(cur.e - n)}</span>`
  if (nx) return `<small>${k === TK ? 'Después' : 'Empieza con'}</small><b>${esc(nx.t)}</b><span>a las ${fmt(nx.s)}</span>`
  return `<small>${k === TK ? 'Ahora' : c.dayLabel(k)}</small><b>Tiempo libre</b><span>${c.tasks(k).filter((x) => !x.done).length} tareas sin hora</span>`
}
const card = (c, x, big) => { const k = c.col(x); return `<button class="cd${big ? ' big' : ''}${x.done ? ' done' : ''}" data-a="open" data-id="${x.id}" style="--k:${k.s};--kb:${k.bg};--kt:${k.tx}"><span class="cd-t">${x.s != null ? `${fmt(x.s)}<em>${fmt(x.e)}</em>` : 'Día'}</span><span class="cd-m"><b>${esc(x.t)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span></button>` }
const chip = (c, x) => { const k = c.col(x); return `<span class="chp${x.done ? ' done' : ''}" style="--k:${k.s};--kb:${k.bg}"><button class="cbx" data-a="tog" data-id="${x.id}" aria-label="Hecha">${ic('check', 13)}</button><button data-a="open" data-id="${x.id}">${esc(x.t)}</button></span>` }
const week = (c, k, mob) => `<div class="wk">${Array.from({ length: 7 }, (_, i) => addD(c.weekStart(k), i)).map((z) => `<button class="wd${z === k ? ' sel' : ''}${z === TK ? ' td' : ''}" data-a="day" data-v="${z}"><small>${DSH[FK(z).getDay()]}</small>${badge(mob ? 38 : 44, FK(z).getDate())}</button>`).join('')}</div>`

function hoy(c, st, mob) {
  const k = st.sel, n = nowH(), xs = c.timed(k), tasks = c.tasks(k), all = c.items(k).filter((x) => x.ty === 'task'), dn = all.filter((x) => x.done).length
  const now = k === TK ? xs.find((x) => x.s <= n && x.e > n) : null, later = xs.filter((x) => x !== now && (k !== TK || x.e > n)), past = k === TK ? xs.filter((x) => x.e <= n && x !== now) : []
  const S = mob ? 300 : 400
  const dialBox = `<div class="dbox"><div class="dwrap" style="width:${S}px;height:${S}px">${dial(c, k, S, true)}<div class="ctr">${centre(c, k)}</div></div>
    <div class="prog">${waveLine(all.length ? (dn / all.length) * 100 : 0)}<span>${all.length ? `${dn} de ${all.length} tareas hechas` : 'Sin tareas hoy'}</span></div></div>`
  const list = `<div class="lst">${now ? `<h3>Ahora</h3><button class="now-c" data-a="open" data-id="${now.id}" style="--k:${c.col(now).s}"><small>${fmt(now.s)} a ${fmt(now.e)}</small><b>${esc(now.t)}</b><span>${durL(now.e - n)} restantes${now.sub ? ', ' + esc(now.sub) : ''}</span><i style="width:${((n - now.s) / (now.e - now.s)) * 100}%"></i></button>` : ''}
    ${c.allDay(k).length ? `<h3>Todo el día</h3>${c.allDay(k).map((x) => card(c, x)).join('')}` : ''}
    ${later.length ? `<h3>${k === TK ? 'Después' : 'Durante el día'}</h3>${later.map((x) => card(c, x)).join('')}` : ''}
    <h3>Sin hora</h3><div class="chips">${tasks.map((x) => chip(c, x)).join('')}<button class="chp add" data-a="new">${ic('plus', 14)} Añadir</button></div>
    ${past.length ? `<h3>Antes</h3>${past.map((x) => card(c, x)).join('')}` : ''}</div>`
  return `<div class="hoy3"><div class="hd3"><h1>${c.dayLabel(k) === 'Hoy' ? DAYS[FK(k).getDay()] : c.dayLabel(k)}</h1>${k !== TK ? '<button class="pillb" data-a="nav" data-v="0">Volver a hoy</button>' : ''}</div>${week(c, k, mob)}<div class="hoy3-g">${dialBox}${list}</div></div>`
}

function cal(c, st, mob) {
  const mode = st.mode[3], k = st.sel, m = FK(k).getMonth()
  const head = `<div class="hd3"><h1>${c.monthTitle(k)}</h1><div class="segx">${[['semana', 'Semana'], ['mes', 'Mes']].map(([v, l]) => `<button class="${mode === v ? 'on' : ''}" data-a="mode" data-v="${v}">${l}</button>`).join('')}</div><span class="arw"><button data-a="nav" data-v="-1" aria-label="Anterior">${ic('left', 18)}</button><button data-a="nav" data-v="1" aria-label="Siguiente">${ic('right', 18)}</button></span></div>`
  const side = `<div class="cside"><div class="cs-h">${badge(52, FK(k).getDate(), 'ink')}<div><b>${c.dayLabel(k)}</b><small>${c.longDate(k)}</small></div></div>${c.items(k).map((x) => (x.ty === 'task' && x.s == null ? chip(c, x) : card(c, x))).join('') || '<p class="calm3">Día libre</p>'}<button class="pillb" data-a="day" data-v="${k}" data-go="hoy">Ver el día en la esfera</button></div>`
  if (mode === 'semana') {
    const days = Array.from({ length: 7 }, (_, i) => addD(c.weekStart(k), i))
    if (mob) return head + `<div class="wrows">${days.map((z) => `<button class="wr${z === TK ? ' td' : ''}" data-a="day" data-v="${z}" data-go="hoy">${dial(c, z, 58)}<span class="wr-n"><b>${DAYS[FK(z).getDay()]} ${FK(z).getDate()}</b><small>${c.items(z).length ? c.items(z).slice(0, 3).map((x) => esc(x.t)).join(', ') : 'Libre'}</small></span><em>${c.busyH(z) ? durL(c.busyH(z)) : ''}</em></button>`).join('')}</div>`
    return head + `<div class="wcols">${days.map((z) => `<div class="wc${z === TK ? ' td' : ''}"><button class="wc-h" data-a="day" data-v="${z}" data-go="hoy"><small>${DSH[FK(z).getDay()]} ${FK(z).getDate()}</small>${dial(c, z, 96)}<em>${c.busyH(z) ? durL(c.busyH(z)) : 'libre'}</em></button>${c.items(z).map((x) => card(c, x)).join('')}</div>`).join('')}</div>`
  }
  const grid = `<div class="mgr">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<small>${d}</small>`).join('')}${c.monthGrid(k).map((z) => `<button class="mc${FK(z).getMonth() !== m ? ' out' : ''}${z === TK ? ' td' : ''}${z === k ? ' sel' : ''}" data-a="day" data-v="${z}"><span class="mr">${dial(c, z, mob ? 40 : 60)}<b>${FK(z).getDate()}</b>${c.allDay(z).length ? `<i class="adot" style="background:${c.col(c.allDay(z)[0]).s}"></i>` : ""}</span></button>`).join('')}</div>`
  return head + `<div class="mlay">${grid}${side}</div>`
}

function areas(c, st, mob) {
  const A = c.D.areas
  if (st.area) {
    const a = A.find((z) => z.id === st.area); if (!a) return ''
    const s = c.areaStats(a), k = c.rcol(c.areaRole(a)), pend = s.ts.filter((x) => !x.done), done = s.ts.filter((x) => x.done), evs = s.xs.filter((x) => x.ty === 'ev' && x.day >= TK).sort((p, q) => p.day.localeCompare(q.day)).slice(0, 6)
    return `<button class="pillb back3" data-a="areas">${ic('left', 16)} Áreas</button><div class="ahero" style="--kb:${k.bg};--kt:${k.tx}"><span class="ring">${waveRing(s.pct, mob ? 96 : 120, k.s)}<b>${s.pct}%</b></span><div><h1>${esc(a.n)}</h1><p>${s.done} de ${s.ts.length} tareas hechas</p>${s.next ? `<p>Lo siguiente: <b>${esc(s.next.t)}</b>, ${c.dayLabel(s.next.day).toLowerCase()}</p>` : ''}</div></div>
     <div class="acols"><div><h3>Por hacer</h3><div class="chips col">${pend.map((x) => chip(c, x)).join('') || '<p class="calm3">Nada pendiente</p>'}<button class="chp add" data-a="new">${ic('plus', 14)} Añadir</button></div>${done.length ? `<h3>Hecho</h3><div class="chips col">${done.map((x) => chip(c, x)).join('')}</div>` : ''}</div>
     <div><h3>Próximamente</h3>${evs.map((x) => `<div class="when3">${c.dayLabel(x.day)}</div>${card(c, x)}`).join('') || '<p class="calm3">Nada en el calendario</p>'}</div></div>`
  }
  return `<div class="hd3"><h1>Áreas</h1></div>${c.D.areasDemo ? '<p class="hint3">Aún no tienes áreas: aquí van tus roles como ejemplo.</p>' : ''}<div class="tiles">${A.map((a) => { const s = c.areaStats(a), k = c.rcol(c.areaRole(a)); return `<button class="tile" data-a="area" data-id="${a.id}" style="--kb:${k.bg};--kt:${k.tx}"><span class="ring">${waveRing(s.pct, mob ? 64 : 84, k.s)}<b>${s.pct}%</b></span><span class="tl-n">${esc(a.n)}</span><small>${s.next ? `${c.dayLabel(s.next.day)}: ${esc(s.next.t)}` : 'Nada próximo'}</small><em>${s.ts.length - s.done} por hacer</em></button>` }).join('')}</div>`
}

function render(c, st, mob) {
  const body = st.tab === 'cal' ? cal(c, st, mob) : st.tab === 'areas' ? areas(c, st, mob) : hoy(c, st, mob)
  const T = [['hoy', 'Hoy', 'clock'], ['cal', 'Calendario', 'cal'], ['areas', 'Áreas', 'grid']]
  const nav = `<nav class="pnav">${T.map(([t, l, i]) => `<button class="${st.tab === t ? 'on' : ''}" data-a="tab" data-v="${t}">${ic(i, 18)}<span>${l}</span></button>`).join('')}</nav>`
  if (mob) return `<div class="m3"><div class="m3-sc" data-k="s3">${body}</div><div class="mdock">${nav}<button class="sfab" data-a="new" aria-label="Nueva tarea"><svg viewBox="0 0 56 56"><path d="${scallop(56, 10, 0.06)}"/></svg>${ic('plus', 24)}</button></div>${c.overlays()}</div>`
  return `<div class="a3"><header class="tb3"><div class="brand"><img src="/logo.png" alt="">StudentHub</div>${nav}<button class="newb" data-a="new">${ic('plus', 18)} Nueva</button></header><main class="mn3" data-k="s3">${body}</main>${c.overlays()}</div>`
}

const css = `
.d3{--surf:#f3f2f7;--track:#efeef4;--mut:#77757f;font-size:14px;background:#fbfafd}
.d3 .a3{height:100%;display:flex;flex-direction:column}.d3 .tb3{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:14px 24px}
.d3 .brand{display:flex;align-items:center;gap:10px;font-weight:600;font-size:15px}.d3 .brand img{width:30px;height:30px;border-radius:9px}
.d3 .pnav{display:flex;gap:4px;background:#fff;border-radius:999px;padding:5px;box-shadow:0 2px 10px rgba(30,20,60,.07),0 0 0 1px rgba(0,0,0,.03)}
.d3 .pnav button{display:flex;align-items:center;gap:8px;padding:9px 18px;border-radius:999px;color:var(--mut);transition:.2s}.d3 .pnav .on{background:#18181b;color:#fff}
.d3 .newb{justify-self:end;display:flex;align-items:center;gap:8px;background:var(--acc);color:#fff;border-radius:16px;padding:11px 18px;font-weight:500}
.d3 .mn3{flex:1;overflow:auto;padding:8px 32px 48px}
.d3 .hd3{display:flex;align-items:center;gap:14px;margin:8px 0 16px}.d3 h1{font-size:34px;font-weight:600;letter-spacing:-.02em;margin-right:auto}
.d3 .pillb{display:inline-flex;align-items:center;gap:6px;background:#fff;border-radius:999px;padding:8px 14px;font-size:13px;box-shadow:0 0 0 1px #e8e6ee}
.d3 .sc{position:relative;display:inline-grid;place-items:center}.d3 .sc svg{position:absolute;inset:0;width:100%;height:100%;fill:var(--surf);transition:fill .2s}.d3 .sc b{position:relative;font-weight:600;font-size:15px}
.d3 .sc.ink svg{fill:#18181b}.d3 .sc.ink b{color:#fff;font-size:20px}
.d3 .wk{display:flex;gap:6px;margin-bottom:20px}.d3 .wd{display:flex;flex-direction:column;align-items:center;gap:5px;flex:1;max-width:72px}.d3 .wd small{font-size:11.5px;color:var(--mut)}
.d3 .wd.td .sc b{color:var(--acc)}.d3 .wd.sel .sc svg{fill:var(--acc)}.d3 .wd.sel .sc b{color:#fff}.d3 .wd:hover:not(.sel) .sc svg{fill:#e8e6ef}
.d3 .hoy3-g{display:grid;grid-template-columns:auto 1fr;gap:40px;align-items:start}
.d3 .dbox{background:#fff;border-radius:32px;padding:24px;box-shadow:0 2px 16px rgba(30,20,60,.05);display:flex;flex-direction:column;align-items:center;gap:16px;position:sticky;top:0}
.d3 .dwrap{position:relative}.d3 .dial{display:block}.d3 .dial .ar{cursor:pointer;transition:stroke-width .15s}.d3 .dial .ar:hover{filter:brightness(1.08)}.d3 .dial .dn{opacity:.4}
.d3 .dial .tk{stroke:#c9c7d1;stroke-width:1.2}.d3 .dial .hl{fill:var(--mut);font-size:11px;text-anchor:middle;dominant-baseline:central;stroke:none;font-family:Lexend}
.d3 .dial .hand{stroke:#18181b;stroke-width:2}.d3 .dial .hd{fill:#fff;stroke:#18181b;stroke-width:2.5}
.d3 .ctr{position:absolute;inset:26%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:4px}.d3 .ctr small{font-size:12px;color:var(--mut)}.d3 .ctr b{font-size:19px;font-weight:600;line-height:1.2;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.d3 .ctr span{font-size:13px;color:#55535c}
.d3 .prog{width:100%;display:flex;flex-direction:column;gap:6px;align-items:center}.d3 .wave{width:100%;height:12px}.d3 .wave path{fill:none;stroke-width:4;stroke-linecap:round}.d3 .wv-bg{stroke:var(--track)}.d3 .prog span{font-size:12.5px;color:var(--mut)}
.d3 .lst{display:flex;flex-direction:column;gap:8px;min-width:0;max-width:640px}.d3 h3{font-size:13px;font-weight:600;color:var(--mut);margin:12px 4px 2px}.d3 .lst h3:first-child{margin-top:0}
.d3 .now-c{position:relative;overflow:hidden;background:var(--k);color:#fff;border-radius:28px;padding:20px 22px;text-align:left;display:flex;flex-direction:column;gap:4px}.d3 .now-c small{opacity:.85}.d3 .now-c b{font-size:24px;font-weight:600}.d3 .now-c span{opacity:.9}
.d3 .now-c i{position:absolute;left:0;bottom:0;height:5px;background:rgba(255,255,255,.55);border-radius:0 3px 3px 0}
.d3 .cd{display:flex;gap:14px;align-items:center;background:var(--kb);color:var(--kt);border-radius:22px;padding:14px 18px;text-align:left;transition:transform .15s}.d3 .cd:hover{transform:translateY(-1px)}.d3 .cd.done{opacity:.5}.d3 .cd.done b{text-decoration:line-through}
.d3 .cd-t{display:flex;flex-direction:column;font-weight:600;font-size:13px;min-width:44px}.d3 .cd-t em{font-style:normal;font-weight:400;opacity:.7}.d3 .cd-m{display:flex;flex-direction:column;gap:2px;min-width:0}.d3 .cd-m b{font-weight:600;font-size:15px}.d3 .cd-m small{opacity:.75}
.d3 .chips{display:flex;flex-wrap:wrap;gap:8px}.d3 .chips.col{flex-direction:column;align-items:flex-start}
.d3 .chp{display:inline-flex;align-items:center;gap:8px;background:#fff;border-radius:999px;padding:6px 14px 6px 6px;box-shadow:0 0 0 1px #e9e7ef}.d3 .chp.add{padding:8px 14px;color:var(--mut)}
.d3 .cbx{width:26px;height:26px;border-radius:50%;background:var(--kb);color:transparent;display:grid;place-items:center}.d3 .chp.done .cbx{background:var(--k);color:#fff}.d3 .chp.done button:last-child{text-decoration:line-through;color:var(--mut)}
.d3 .segx{display:flex;background:#fff;border-radius:999px;padding:4px;box-shadow:0 0 0 1px #e8e6ee}.d3 .segx button{padding:7px 16px;border-radius:999px;color:var(--mut)}.d3 .segx .on{background:#18181b;color:#fff}
.d3 .arw{display:flex;gap:4px}.d3 .arw button{width:38px;height:38px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 0 0 1px #e8e6ee}
.d3 .mlay{display:grid;grid-template-columns:1fr 340px;gap:28px;align-items:start}
.d3 .mgr{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;background:#fff;border-radius:28px;padding:16px}.d3 .mgr>small{text-align:center;color:var(--mut);font-size:12px;padding:4px}
.d3 .mc{display:grid;place-items:center;padding:6px 0;border-radius:18px}.d3 .mc:hover{background:var(--surf)}.d3 .mc.sel{background:var(--surf);box-shadow:inset 0 0 0 2px #18181b}.d3 .mc.out{opacity:.35}
.d3 .mr{position:relative;display:grid;place-items:center}.d3 .adot{position:absolute;bottom:0;width:6px;height:6px;border-radius:50%;box-shadow:0 0 0 2px #fff}.d3 .mr b{position:absolute;font-weight:500;font-size:14px}.d3 .mc.td .mr b{color:#fff;background:var(--acc);width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:12.5px}
.d3 .cside{background:#fff;border-radius:28px;padding:18px;display:flex;flex-direction:column;gap:8px;position:sticky;top:0}.d3 .cs-h{display:flex;align-items:center;gap:12px;margin-bottom:6px}.d3 .cs-h div{display:flex;flex-direction:column}.d3 .cs-h b{font-size:17px}.d3 .cs-h small{color:var(--mut)}
.d3 .cside .pillb{align-self:flex-start;margin-top:6px}.d3 .calm3{color:var(--mut);padding:8px 4px}
.d3 .wcols{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:10px}.d3 .wc{display:flex;flex-direction:column;gap:6px;min-width:0}.d3 .wc .cd{padding:10px 12px;border-radius:16px;flex-direction:column;align-items:flex-start;gap:2px}.d3 .wc .cd-t{flex-direction:row;gap:4px;font-size:11.5px}.d3 .wc .cd-m b{font-size:13px}
.d3 .wc-h{background:#fff;border-radius:22px;padding:10px 0;display:flex;flex-direction:column;align-items:center;gap:6px}.d3 .wc-h small{font-weight:500}.d3 .wc-h em{font-style:normal;font-size:12px;color:var(--mut)}.d3 .wc.td .wc-h{box-shadow:inset 0 0 0 2px var(--acc)}
.d3 .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px}
.d3 .tile{background:var(--kb);color:var(--kt);border-radius:30px;padding:20px;text-align:left;display:flex;flex-direction:column;gap:4px;min-height:220px;transition:transform .2s}.d3 .tile:hover{transform:translateY(-2px)}
.d3 .ring{position:relative;display:inline-grid;place-items:center;align-self:flex-start;margin-bottom:10px}.d3 .ring b{position:absolute;font-weight:600;font-size:16px}
.d3 .tl-n{font-size:20px;font-weight:600}.d3 .tile small{opacity:.8}.d3 .tile em{font-style:normal;margin-top:auto;font-size:12.5px;opacity:.75}.d3 .hint3{color:var(--mut);margin:-8px 0 14px}
.d3 .back3{margin:8px 0 14px}.d3 .ahero{display:flex;align-items:center;gap:24px;background:var(--kb);color:var(--kt);border-radius:32px;padding:24px 28px}.d3 .ahero .ring{margin:0}.d3 .ahero .ring b{font-size:22px}.d3 .ahero h1{font-size:30px;margin-bottom:4px}
.d3 .acols{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:18px}.d3 .acols>div{display:flex;flex-direction:column;gap:8px}.d3 .when3{font-size:12px;color:var(--mut);margin:6px 4px 0}
/* móvil */
.d3 .m3{height:100%;position:relative}.d3 .m3-sc{height:100%;overflow:auto;padding:18px 16px 120px}.d3 .m3 h1{font-size:28px}
.d3 .m3 .hoy3-g,.d3 .m3 .mlay,.d3 .m3 .acols{grid-template-columns:1fr;gap:16px}.d3 .m3 .dbox{position:static;padding:14px;border-radius:28px}.d3 .m3 .ctr b{font-size:16px}
.d3 .m3 .wk{gap:2px}.d3 .m3 .hd3{flex-wrap:wrap}.d3 .m3 .mgr{padding:8px;gap:2px;border-radius:22px}.d3 .m3 .cside{position:static}.d3 .m3 .tiles{grid-template-columns:1fr 1fr;gap:10px}.d3 .m3 .tile{min-height:180px;padding:16px;border-radius:24px}.d3 .m3 .tl-n{font-size:16px}
.d3 .m3 .ahero{flex-direction:column;align-items:flex-start;gap:12px;padding:20px}
.d3 .wrows{display:flex;flex-direction:column;gap:8px}.d3 .wr{display:flex;align-items:center;gap:14px;background:#fff;border-radius:22px;padding:8px 14px 8px 8px;text-align:left}.d3 .wr.td{box-shadow:inset 0 0 0 2px var(--acc)}
.d3 .wr-n{display:flex;flex-direction:column;flex:1;min-width:0}.d3 .wr-n small{color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.d3 .wr em{font-style:normal;font-size:12px;color:var(--mut)}
.d3 .mdock{position:absolute;left:12px;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:10px;z-index:5}.d3 .mdock .pnav{flex:1;justify-content:space-between;box-shadow:0 10px 30px rgba(30,20,60,.16)}
.d3 .mdock .pnav button{flex-direction:column;gap:2px;padding:7px 12px;font-size:11px;flex:1}
.d3 .sfab{position:relative;width:60px;height:60px;display:grid;place-items:center;color:#fff;flex:none}.d3 .sfab svg:first-child{position:absolute;inset:0;width:100%;height:100%;fill:var(--acc);filter:drop-shadow(0 8px 14px rgba(0,0,0,.2))}.d3 .sfab>svg:last-child{position:relative}
.d3 .det{border-radius:28px}.d3.mob .det{border-radius:32px 32px 0 0}
`
export default { name: 'Reloj', render, css }
