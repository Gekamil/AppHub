// Noticias del día por temas, desde las secciones RSS de El País (con imagen).
// La app pide /api/news primero; si esto falla, sigue usando el servidor de Render.
const BASE = 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com'
const TOPICS = [
  ['actualidad', 'Actualidad', '/portada'],
  ['internacional', 'Internacional', '/section/internacional/portada'],
  ['sports', 'Deportes', '/section/deportes/portada'],
  ['tech', 'Tecnología', '/section/tecnologia/portada'],
  ['science', 'Ciencia', '/section/ciencia/portada'],
  ['health', 'Salud', '/section/salud-y-bienestar/portada'],
  ['economy', 'Economía', '/section/economia/portada'],
  ['culture', 'Cultura', '/section/cultura/portada'],
  ['university', 'Educación', '/section/educacion/portada'],
  ['society', 'Sociedad', '/section/sociedad/portada'],
  ['climate', 'Medio ambiente', '/section/clima-y-medio-ambiente/portada'],
]
const PER_TOPIC = 5

const tag = (xml, t) => {
  const m = xml.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))
  return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : ''
}

async function topic([key, label, path]) {
  try {
    const r = await fetch(BASE + path, { headers: { 'User-Agent': 'Mozilla/5.0 StudentHub' }, signal: AbortSignal.timeout(6000) })
    if (!r.ok) return []
    const xml = await r.text()
    return xml.split('<item>').slice(1, PER_TOPIC + 1).map((it) => {
      const url = tag(it, 'link')
      const summary = tag(it, 'description')
      return {
        id: url, category: label, categoryKey: key, title: tag(it, 'title'), summary, content: summary,
        source: 'El País', sourceName: 'El País', url, sourceUrl: url,
        imageUrl: (it.match(/<media:content url="([^"]+)"/) || [])[1] || '',
        publishedAt: tag(it, 'pubDate'), readTime: '3 min',
      }
    }).filter((n) => n.title && n.url)
  } catch {
    return []
  }
}

export default async function handler(req, res) {
  const lists = await Promise.all(TOPICS.map(topic))
  // una noticia puede estar en portada y en su sección: se queda solo la primera
  const seen = new Set()
  const out = lists.flat().filter((n) => !seen.has(n.url) && seen.add(n.url))
  if (out.length < 6) return res.status(502).json({ error: 'sin noticias' })
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600')
  res.status(200).json(out)
}
