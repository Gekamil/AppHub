// A qué IA se pregunta y en qué orden: primero Groq y, si se queda sin cupo, otros planes gratuitos oficiales.
// Cada uno solo entra si su clave está puesta en el servidor.
const GROQ = ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant']

export function aiRoutes(payload, strong, env = process.env) {
  // cada modelo de Groq tiene su propio cupo por minuto; los dos pequeños cambian nombres y datos al resumir
  const groq = env.GROQ_API_KEY ? GROQ.map((model) => ({ url: 'https://api.groq.com/openai/v1/chat/completions', key: env.GROQ_API_KEY, model })) : []
  const photo = (payload.messages || []).some((m) => Array.isArray(m.content) && m.content.some((c) => c.type === 'image_url'))
  const more = []
  if (env.CEREBRAS_API_KEY && !photo) more.push({ url: 'https://api.cerebras.ai/v1/chat/completions', key: env.CEREBRAS_API_KEY, model: 'gpt-oss-120b', ms: 20000 })
  // data_collection: deny = solo proveedores que no guardan los textos para entrenar
  if (env.OPENROUTER_API_KEY) more.push({ url: 'https://openrouter.ai/api/v1/chat/completions', key: env.OPENROUTER_API_KEY, model: 'google/gemma-4-31b-it:free', ms: 20000, extra: { provider: { data_collection: 'deny' } } })
  return [...groq.slice(0, 3), ...more, ...(strong ? [] : groq.slice(3))]
}
