// Plan de repaso para un examen: reparte los temas en los días que quedan y busca un hueco libre por la tarde.
import { K, FK, addD } from './dates.js'
// busy(día) da los tramos ocupados [[inicio, fin]]; freq: 'd' cada día, 'a' días alternos, 'l' de lunes a viernes
export function planStudy({ day, topics = [], name, freq = 'd', dur = 0.75, today, busy }) {
  const days = []
  for (let d = addD(FK(day), -1), i = 0; K(d) > today && days.length < 40; d = addD(d, -1), i++) {
    if ((freq === 'a' && i % 2) || (freq === 'l' && i && [0, 6].includes(d.getDay()))) continue
    days.unshift(K(d))
  }
  return days.map((k, i) => {
    const last = i === days.length - 1, free = [0, 6].includes(FK(k).getDay()) ? [10, 21] : [17, 21.5], taken = busy(k).sort((a, b) => a[0] - b[0])
    let s = free[0]
    for (const [a, b] of taken) if (a < s + dur && b > s) s = Math.ceil(b * 4) / 4
    return { day: k, t: last || !topics.length ? `${last ? 'Repaso general' : 'Repasar'}: ${name}` : `Repasar ${topics[i % topics.length]}`, dur, ...(s + dur <= free[1] ? { s, e: s + dur } : {}) }
  })
}
// De cuándo a cuándo coloca cosas la app por su cuenta: lo demás es para dormir
export const WAKE = 9, REST = 21.5
// Reparte unas tareas (sus duraciones) en un día con el mayor descanso que quepa entre ellas y sin tocar la hora de comer
// si se puede. busy: [[inicio, fin]]. Devuelve la hora de cada una, o null si ese día ya no cabe.
export function fitDay(busy, durs, from = WAKE) {
  let best = []
  for (const gap of [2, 1.5, 1, 0.75, 0.5, 0.25]) {
    const m = Math.min(gap, 0.5), taken = [...busy.map(([a, b]) => [a - m, b + m]), ...(gap >= 0.5 ? [[14, 15]] : [])]
    let cur = Math.max(WAKE, Math.ceil(from * 4) / 4)
    const out = durs.map((d) => {
      let s = cur
      for (let hit; (hit = taken.find(([a, b]) => s < b - 0.01 && s + d > a + 0.01));) s = Math.ceil(hit[1] * 4 - 0.01) / 4
      if (s + d > REST) return null
      cur = s + d + gap
      return s
    })
    const n = (l) => l.filter((x) => x != null).length
    if (!best.length || n(out) > n(best)) best = out
    if (n(out) === durs.length) break
  }
  return best
}
