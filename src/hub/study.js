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
