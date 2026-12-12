// Texto con formato de los apuntes. Se guarda como texto normal con marcas ligeras (# título, • lista, **negrita**, *cursiva*, ==resaltado==),
// así lo siguen entendiendo la búsqueda, el mapa, la IA y los apuntes que ya existían.
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const B = /\*\*(\S(?:[^*\n]*\S)?)\*\*/g, M = /==(\S(?:[^=\n]*\S)?)==/g, I = /(^|[^\w*])\*(\S(?:[^*\n]*\S)?)\*(?![\w*])/g
const inline = (s) => esc(s).replace(B, '<b>$1</b>').replace(M, '<mark>$1</mark>').replace(I, '$1<i>$2</i>')
export const plain = (s) => String(s || '').replace(B, '$1').replace(M, '$1').replace(I, '$1$2').replace(/^# /gm, '')
export function toHtml(text) {
  if (!text) return ''
  let out = '', list = false
  for (const l of String(text).split('\n')) {
    const li = l.match(/^\s*•\s+(.*)$/)
    if (!!li !== list) { out += list ? '</ul>' : '<ul>'; list = !!li }
    out += li ? `<li>${inline(li[1]) || '<br>'}</li>` : /^# ./.test(l) ? `<h3>${inline(l.slice(2))}</h3>` : `<div>${inline(l) || '<br>'}</div>`
  }
  return out + (list ? '</ul>' : '')
}
const wrap = (s, m) => s.split('\n').map((l) => l.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, a, t, b) => (t ? a + m + t + m + b : l))).join('\n')
const MARK = { B: '**', STRONG: '**', I: '*', EM: '*', MARK: '==' }
const BLOCK = /^(DIV|P|H[1-6]|UL|OL|LI|BLOCKQUOTE|SECTION|ARTICLE)$/
// del editor a texto: solo mira nombres de etiqueta, texto e hijos
export function toText(root) {
  const lines = []
  let cur = null
  const end = () => { if (cur != null) lines.push(...cur.replace(/\n$/, '').split('\n')); cur = null }
  const inl = (n) => {
    if (n.nodeType === 3) return n.nodeValue.replace(/ /g, ' ')
    if (n.nodeName === 'BR') return '\n'
    const s = [...n.childNodes].map(inl).join('')
    return MARK[n.nodeName] && s.trim() ? wrap(s, MARK[n.nodeName]) : s
  }
  const walk = (node, pre = '') => {
    for (const n of node.childNodes) {
      if (!BLOCK.test(n.nodeName)) { cur = (cur ?? pre) + inl(n); continue }
      end()
      if (/^[UO]L$/.test(n.nodeName)) { walk(n); end(); continue }
      const p = n.nodeName === 'LI' ? '• ' : n.nodeName[0] === 'H' ? '# ' : pre, at = lines.length
      walk(n, p); end()
      if (lines.length === at) lines.push('')
    }
  }
  walk(root); end()
  return lines.map((l) => (/^[#•] *$/.test(l) ? '' : l)).join('\n').replace(/\n+$/, '')
}
