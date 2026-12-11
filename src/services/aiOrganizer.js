// Servicio de IA Avanzada para Auto-Organizer y Asistente Global (Groq API de ultra-alta velocidad)
// Modelo: qwen/qwen3.8-27b
import { getUserCalendars, getCurrentUser } from './firebase.js'
import { isEventFinished } from './sharedRoles.js'
import { FALLBACK_NEWS, generateDailyNews, getCachedDailyNews } from './newsService.js'
import {
  getScheduledBriefings,
  setDailyNewsBriefing,
  setDailyTasksBriefing,
  cancelDailyNewsBriefing,
  cancelDailyTasksBriefing,
  cancelAllBriefings,
} from './scheduledBriefingsService.js'

/**
 * Formatea el contexto diario de noticias para enriquecer el systemPrompt de Groq/LLM.
 * Incluye los articulos diarios completos con categorias, tiempos de lectura, fuentes, resumenes y enlaces.
 */
export function getNewsContextForAI(articles = null) {
  let items
  if (Array.isArray(articles) && articles.length > 0) {
    items = articles
  } else if (articles === null) {
    items = getCachedDailyNews()
  } else {
    items = FALLBACK_NEWS
  }
  return items
    .map((a, idx) => (
      `${idx + 1}. [${a.category || a.categoryKey}] "${a.title}"\n` +
      `   - Resumen: ${a.summary}\n` +
      `   - Fuente: ${a.source || a.sourceName || 'Medio'} (${a.readTime || a.readingTime || '3 min'})\n` +
      `   - Enlace: ${a.url || a.sourceUrl || ''}`
    ))
    .join('\n\n')
}

const GROQ_API_KEY = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GROQ_API_KEY) || ''
const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions'
const GROQ_MODELS = ['qwen/qwen3.8-27b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant']
const RENDER_BACKEND_URL = 'https://freestudentapphub.onrender.com'

/**
 * Llamada resiliente a la API de Groq:
 * 1. Si hay VITE_GROQ_API_KEY en el cliente, intenta llamar directo a Groq con failover de modelos.
 * 2. Si no hay clave en cliente o falla, invoca de forma transparente el backend proxy en Render (/api/ai/chat).
 * 3. Fallback final al endpoint de pruebas de Baileys (/api/baileys/chat-test).
 */
export async function callGroqWithFallback({ messages, temperature = 0.2, max_tokens = 850, jsonMode = true }) {
  let lastError = null

  const safeMessages = Array.isArray(messages) ? [...messages] : []
  if (jsonMode) {
    const hasJson = safeMessages.some((m) => (m.content || '').toLowerCase().includes('json'))
    if (!hasJson) {
      safeMessages.unshift({
        role: 'system',
        content: 'You are an intelligent task and productivity assistant. You must respond in valid JSON format.',
      })
    }
  }

  // 1. Si hay clave configurada en el cliente, probar modelos de texto en Groq directamente
  if (GROQ_API_KEY) {
    for (const model of GROQ_MODELS) {
      try {
        const body = {
          model,
          messages: safeMessages,
          temperature,
          max_tokens,
        }
        if (jsonMode) {
          body.response_format = { type: 'json_object' }
        }

        const res = await fetch(GROQ_ENDPOINT, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${GROQ_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        })

        if (res.ok) {
          const data = await res.json()
          let text = data.choices?.[0]?.message?.content || ''
          if (jsonMode && text.includes('```')) {
            const m = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/)
            if (m) text = m[1].trim()
          }
          if (text && text.trim()) {
            return { success: true, content: text, model }
          }
        } else {
          const errText = await res.text().catch(() => '')
          console.warn(`[AI Failover] Modelo ${model} respondió status ${res.status}: ${errText.slice(0, 80)}`)
          lastError = new Error(`Groq ${model} status ${res.status}`)
        }
      } catch (err) {
        console.warn(`[AI Failover] Excepción con modelo ${model}:`, err.message)
        lastError = err
      }
    }
  }

  // 2. Proxy seguro en backend Render (/api/ai/chat) usando la clave del servidor
  try {
    const backendRes = await fetch(`${RENDER_BACKEND_URL}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: safeMessages,
        temperature,
        max_tokens,
        jsonMode,
      }),
    })
    if (backendRes.ok) {
      const data = await backendRes.json()
      if (data && data.content) {
        let text = data.content
        if (jsonMode && text.includes('```')) {
          const m = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/)
          if (m) text = m[1].trim()
        }
        return {
          success: true,
          content: text,
          model: data.model || 'render-backend-groq',
        }
      }
    }
  } catch (backendErr) {
    console.warn('[AI Failover] Fallback a /api/ai/chat en Render falló:', backendErr.message)
  }

  // 3. Fallback a endpoint de chat en backend Render (/api/baileys/chat-test)
  try {
    const userText = messages[messages.length - 1]?.content || ''
    const backendRes = await fetch(`${RENDER_BACKEND_URL}/api/baileys/chat-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: userText,
        applyActions: false,
      }),
    })
    if (backendRes.ok) {
      const data = await backendRes.json()
      if (data && (data.reply || data.content)) {
        return {
          success: true,
          content: JSON.stringify(data),
          model: 'render-backend-bridge',
          parsedData: data,
        }
      }
    }
  } catch (backendErr) {
    console.warn('[AI Failover] Fallback a /api/baileys/chat-test falló:', backendErr.message)
  }

  return { success: false, error: lastError || new Error('No se pudo conectar con el servicio de IA') }
}

export function getCalendarReference(targetDate = null) {
  const baseD = targetDate
    ? new Date(targetDate + (targetDate.length === 10 ? 'T12:00:00' : ''))
    : new Date()
  const todayYmd = `${baseD.getFullYear()}-${String(baseD.getMonth() + 1).padStart(2, '0')}-${String(baseD.getDate()).padStart(2, '0')}`

  const dayOfWeekNames = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
  const dayOfWeek = dayOfWeekNames[baseD.getDay()]

  const dayNum = baseD.getDay() // 0 = Domingo, 1 = Lunes...
  const diffToMonday = (dayNum === 0 ? -6 : 1) - dayNum
  const monday = new Date(baseD)
  monday.setDate(baseD.getDate() + diffToMonday)

  const dayNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
  const thisWeekDates = {}
  const nextWeekDates = {}

  for (let i = 0; i < 7; i++) {
    const cur = new Date(monday)
    cur.setDate(monday.getDate() + i)
    const ymd = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`
    thisWeekDates[dayNames[i].toLowerCase()] = ymd
  }

  for (let i = 7; i < 14; i++) {
    const cur = new Date(monday)
    cur.setDate(monday.getDate() + i)
    const ymd = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`
    nextWeekDates[dayNames[i - 7].toLowerCase()] = ymd
  }

  const calendarTableText = `CALENDARIO DE FECHAS OFICIALES EXACTAS (HOY ES ${dayOfWeek.toUpperCase()} ${todayYmd}):
Esta semana en curso:
- Lunes: ${thisWeekDates['lunes']}
- Martes: ${thisWeekDates['martes']}
- Miércoles: ${thisWeekDates['miércoles']}
- Jueves: ${thisWeekDates['jueves']}
- Viernes: ${thisWeekDates['viernes']}
- Sábado: ${thisWeekDates['sábado']}
- Domingo: ${thisWeekDates['domingo']}
Próxima semana:
- Lunes que viene: ${nextWeekDates['lunes']}
- Martes que viene: ${nextWeekDates['martes']}
- Miércoles que viene: ${nextWeekDates['miércoles']}
- Jueves que viene: ${nextWeekDates['jueves']}
- Viernes que viene: ${nextWeekDates['viernes']}
- Sábado que viene: ${nextWeekDates['sábado']}
- Domingo que viene: ${nextWeekDates['domingo']}`

  return {
    todayYmd,
    dayOfWeek,
    calendarTableText,
    thisWeekDates,
    nextWeekDates,
  }
}

/**
 * Organiza inteligentemente las tareas del usuario por orden de prioridad,
 * bloques de enfoque recomendados y distribucion balanceada para la semana.
 */
export async function organizeScheduleWithAI(tasks) {
  if (!tasks || tasks.length === 0) {
    return {
      success: false,
      message: 'No hay tareas para organizar',
      organizedTasks: [],
    }
  }

  const prompt = `Actúa como un experto en productividad personal y organización académica/profesional.
Tengo las siguientes tareas:
${JSON.stringify(tasks.map(t => ({
  id: t.id,
  title: t.title,
  date: t.date,
  time: t.time,
  effort: t.effort,
  context: t.context,
  completed: t.completed,
})))}

Instrucciones:
1. Reorganiza las tareas en el orden óptimo de ejecución para esta semana:
   - Bloques matutinos para tareas de alto esfuerzo (Deep Work / Estudio / Universidad).
   - Bloques vespertinos para proyectos prácticos y deporte.
   - Bloques nocturnos para descanso o tareas personales ligeras.
2. Devuelve ÚNICAMENTE un objeto JSON con este formato exacto, sin explicaciones ni texto adicional:
{
  "summary": "Resumen breve de la estrategia de organización para la semana (2 frases)",
  "recommendedFocusOrder": [ids de tareas en orden optimizado],
  "productivityTip": "Consejo de enfoque para hoy"
}`

  try {
    const aiRes = await callGroqWithFallback({
      messages: [
        { role: 'system', content: 'Eres un organizador de productividad. Responde exclusivamente con JSON válido.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.2,
      max_tokens: 600,
      jsonMode: true,
    })

    if (!aiRes.success) {
      throw new Error('Servicio de IA temporalmente inaccesible')
    }

    const content = aiRes.content || '{}'
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(content)

    // Reordenar tareas según la recomendación de la IA
    const order = parsed.recommendedFocusOrder || []
    const sortedTasks = [...tasks].sort((a, b) => {
      const idxA = order.indexOf(a.id)
      const idxB = order.indexOf(b.id)
      if (idxA !== -1 && idxB !== -1) return idxA - idxB
      if (idxA !== -1) return -1
      if (idxB !== -1) return 1
      return 0
    })

    return {
      success: true,
      summary: parsed.summary || 'Tareas organizadas por nivel de esfuerzo y bloques de tiempo óptimos.',
      productivityTip: parsed.productivityTip || 'Comienza con la tarea de mayor impacto antes del mediodía.',
      sortedTasks,
    }
  } catch (err) {
    console.warn('Fallo en organizacion IA, aplicando algoritmo local optimizado:', err)
    const effortWeights = { High: 3, Medium: 2, Low: 1 }
    const sorted = [...tasks].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1
      const dateA = a.date || '9999'
      const dateB = b.date || '9999'
      if (dateA !== dateB) return dateA.localeCompare(dateB)
      return (effortWeights[b.effort] || 2) - (effortWeights[a.effort] || 2)
    })
    return {
      success: true,
      summary: 'Tareas organizadas cronológicamente y por nivel de esfuerzo.',
      productivityTip: 'Asegúrate de tomar descansos cortos de 5 minutos entre bloques de concentración.',
      sortedTasks: sorted,
    }
  }
}

/**
 * Calcula fechas desplazadas (ej. próximos miércoles o días relativos)
 */
function addDays(baseDateStr, days) {
  const d = new Date(baseDateStr + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

/**
 * Analiza texto en lenguaje natural avanzado para extraer una o múltiples tareas,
 * o eventos recurrentes (ej. "2 actividades de mates para el jueves de 50m cada una"
 * o "clase de pádel todos los miércoles a las 7").
 */
export async function parseNaturalLanguageSchedule(text, baseDate = null) {
  if (!text || !text.trim()) return null

  const calRef = getCalendarReference(baseDate)

  const prompt = `Analiza esta petición del usuario para programar tareas o eventos: "${text}".
${calRef.calendarTableText}
El usuario puede pedir una sola tarea, múltiples tareas simultáneas (ej. "2 actividades de mates...") o eventos recurrentes periódicos (ej. "todos los miércoles a las 7").

Instrucciones de extracción:
1. Identifica si pide múltiples tareas (ej: "2 actividades" -> crea un array con 2 objetos de tarea separados).
2. Si menciona periodicidad ("todos los miércoles", "cada semana"), márcalo con isRecurring: true y recurrence: "weekly".
3. Determina fecha exacta en formato YYYY-MM-DD consultando la tabla de fechas:
   - Consulta el día nombrado en la tabla oficial de fechas y extrae estrictamente su fecha YYYY-MM-DD correspondiente.
4. Determina la hora HH:MM (si dice a las 7 de la tarde -> 19:00, si no se indica -> 10:00).
5. Determina el contexto: "University" | "Health & Gym" | "Personal" | "Projects".
6. Determina el esfuerzo: "Low" | "Medium" | "High".
7. Duración estimada (ej: 50m, 60m, 90m).

Devuelve ÚNICAMENTE un JSON con este formato exacto:
{
  "summary": "Explicación concisa y natural en español de lo que se va a programar (1 frase)",
  "isRecurring": true o false,
  "recurrenceFrequency": "weekly" o null,
  "tasks": [
    {
      "title": "Nombre claro de la tarea",
      "description": "Detalles o notas útiles",
      "date": "YYYY-MM-DD",
      "time": "HH:MM",
      "effort": "Low" | "Medium" | "High",
      "context": "University" | "Health & Gym" | "Personal" | "Projects",
      "est": "50m",
      "icon": "calculate" | "fitness_center" | "school" | "terminal" | "task_alt" | "sports_tennis"
    }
  ]
}`

  try {
    const aiRes = await callGroqWithFallback({
      messages: [
        { role: 'system', content: 'Eres un asistente experto en análisis de agendas. Responde exclusivamente con JSON válido.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.1,
      max_tokens: 800,
      jsonMode: true,
    })

    if (!aiRes.success) throw new Error('Servicio de IA temporalmente inaccesible')
    const content = aiRes.content || '{}'
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(content)

    let generatedTasks = parsed.tasks || []

    // Si es recurrente semanal (ej. clase de pádel todos los miércoles),
    // creamos automáticamente los eventos de las próximas 4 semanas para que se vean en el calendario
    if (parsed.isRecurring && parsed.recurrenceFrequency === 'weekly' && generatedTasks.length > 0) {
      const baseTask = generatedTasks[0]
      const recurringList = []
      for (let i = 0; i < 4; i++) {
        const nextDate = addDays(baseTask.date || baseDate, i * 7)
        recurringList.push({
          ...baseTask,
          id: Date.now() + i * 100,
          title: baseTask.title,
          date: nextDate,
          isRecurring: true,
          recurrence: 'weekly',
        })
      }
      return {
        summary: parsed.summary || `Programado evento recurrente semanal: ${baseTask.title}`,
        tasks: recurringList,
        isRecurring: true,
      }
    }

    // Normalizar IDs
    const finalized = generatedTasks.map((t, idx) => ({
      id: Date.now() + idx * 50,
      title: t.title || 'Nueva tarea',
      description: t.description || '',
      date: t.date || baseDate,
      time: t.time || '10:00',
      effort: t.effort || 'Medium',
      context: t.context || 'University',
      est: t.est || '45m',
      icon: t.icon || 'task_alt',
      completed: false,
      calendarId: 'cal-default',
      color: t.effort === 'High' ? 'bg-rose-500' : t.effort === 'Medium' ? 'bg-amber-500' : 'bg-emerald-500',
    }))

    return {
      summary: parsed.summary || `Se han generado ${finalized.length} tarea(s) correctamente.`,
      tasks: finalized,
      isRecurring: false,
    }
  } catch (err) {
    console.warn('Error parseando con IA remota, aplicando heurística local avanzada:', err)
    return parseScheduleLocalHeuristics(text, baseDate)
  }
}

/**
 * Heurística local instantánea para detección de lenguaje natural
 * (días relativos, horas, recurrencia, contexto académico/fitness/personal/proyectos)
 */
export function parseScheduleLocalHeuristics(text, baseDate = null) {
  if (!text || !text.trim()) return { summary: 'Sin texto', tasks: [], isRecurring: false }

  const calRef = getCalendarReference(baseDate)
  const effBaseDate = calRef.todayYmd

  const lower = text.toLowerCase()

  // 1. Detección de fecha relativa al baseDate
  let targetDate = effBaseDate

  if (lower.includes('hoy')) {
    targetDate = effBaseDate
  } else if (lower.includes('pasado mañana') || lower.includes('pasado manana')) {
    targetDate = addDays(effBaseDate, 2)
  } else if (lower.includes('mañana') || lower.includes('manana')) {
    targetDate = addDays(effBaseDate, 1)
  } else {
    const dayTargetMap = {
      'domingo': calRef.thisWeekDates['domingo'],
      'lunes': calRef.thisWeekDates['lunes'],
      'martes': calRef.thisWeekDates['martes'],
      'miércoles': calRef.thisWeekDates['miércoles'],
      'miercoles': calRef.thisWeekDates['miércoles'],
      'jueves': calRef.thisWeekDates['jueves'],
      'viernes': calRef.thisWeekDates['viernes'],
      'sábado': calRef.thisWeekDates['sábado'],
      'sabado': calRef.thisWeekDates['sábado'],
    }

    for (const [dayKey, dayYmd] of Object.entries(dayTargetMap)) {
      if (lower.includes(dayKey)) {
        targetDate = dayYmd
        if (dayYmd < effBaseDate || lower.includes('que viene') || lower.includes('proximo') || lower.includes('próximo')) {
          const nextDayMap = {
            'domingo': calRef.nextWeekDates['domingo'],
            'lunes': calRef.nextWeekDates['lunes'],
            'martes': calRef.nextWeekDates['martes'],
            'miércoles': calRef.nextWeekDates['miércoles'],
            'miercoles': calRef.nextWeekDates['miércoles'],
            'jueves': calRef.nextWeekDates['jueves'],
            'viernes': calRef.nextWeekDates['viernes'],
            'sábado': calRef.nextWeekDates['sábado'],
            'sabado': calRef.nextWeekDates['sábado'],
          }
          targetDate = nextDayMap[dayKey] || dayYmd
        }
        break
      }
    }
  }

  // 2. Periodicidad (recurrentes)
  const isRecurring = /todos los|cada semana|cada martes|cada lunes|cada miercoles|cada miércoles|cada jueves|cada viernes|cada sabado|cada sábado|cada domingo/i.test(lower)

  // 3. Hora
  let targetTime = '10:00'
  const timeMatch = lower.match(/(?:a las?|alas?)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|de la mañana|de la tarde|de la noche)?/i)
  if (timeMatch) {
    let hour = parseInt(timeMatch[1], 10)
    const min = timeMatch[2] ? timeMatch[2] : '00'
    const modifier = (timeMatch[3] || '').toLowerCase()
    if ((modifier.includes('pm') || modifier.includes('tarde') || modifier.includes('noche')) && hour < 12) {
      hour += 12
    }
    targetTime = `${String(hour).padStart(2, '0')}:${min}`
  } else if (/gimnasio|gym|entrenar|padel|pádel/i.test(lower)) {
    targetTime = '18:00'
  } else if (/cena|cenar|noche/i.test(lower)) {
    targetTime = '21:00'
  }

  // 4. Contexto
  let context = 'University'
  let icon = 'school'
  if (/gimnasio|gym|entrenar|pesas|padel|pádel|correr|running|fitness|deporte/i.test(lower)) {
    context = 'Health & Gym'
    icon = 'fitness_center'
  } else if (/cena|comer|amigos|lucía|lucia|familia|comprar|supermercado|cine/i.test(lower)) {
    context = 'Personal'
    icon = 'person'
  } else if (/react|proyecto|api|deploy|código|codigo|tail|web|bug|github/i.test(lower)) {
    context = 'Projects'
    icon = 'terminal'
  }

  // 5. Esfuerzo y duración estimada
  let effort = 'Medium'
  let est = '45m'
  if (/examen|final|parcial|deploy|urgente/i.test(lower)) {
    effort = 'High'
    est = '90m'
  } else if (/repasar|lectura|leer|comprar|llamar/i.test(lower)) {
    effort = 'Low'
    est = '30m'
  } else if (/gimnasio|gym|entrenar|padel|pádel/i.test(lower)) {
    effort = 'Medium'
    est = '60m'
  }

  // 6. Limpieza de título
  let cleanTitle = text.trim()
  cleanTitle = cleanTitle.replace(/^(?:añadir|crear|programar|pon|recuerda|ponme)\s+/i, '')
  cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1)

  const baseTask = {
    id: Date.now(),
    title: cleanTitle,
    description: `Programado automáticamente: ${cleanTitle}`,
    date: targetDate,
    time: targetTime,
    effort,
    context,
    est,
    icon,
    completed: false,
    calendarId: 'cal-default',
    color: effort === 'High' ? 'bg-rose-500' : effort === 'Medium' ? 'bg-amber-500' : 'bg-emerald-500',
  }

  if (isRecurring) {
    const recurringList = []
    for (let i = 0; i < 4; i++) {
      const nextDate = addDays(targetDate, i * 7)
      recurringList.push({
        ...baseTask,
        id: Date.now() + i * 100,
        title: baseTask.title,
        date: nextDate,
        isRecurring: true,
        recurrence: 'weekly',
      })
    }
    return {
      summary: `Programado evento recurrente semanal: ${baseTask.title}`,
      tasks: recurringList,
      isRecurring: true,
    }
  }

  return {
    summary: `Programada con IA: ${baseTask.title} (${targetDate} a las ${targetTime}, ${context})`,
    tasks: [baseTask],
    isRecurring: false,
  }
}

/**
 * Función compatible hacia atrás
 */
export async function parseNaturalLanguageTask(text) {
  const result = await parseNaturalLanguageSchedule(text)
  return result?.tasks?.[0] || null
}

/**
 * Aplica con seguridad un conjunto de acciones automáticas dictadas por la IA sobre la lista de tareas.
 * Soporta: add_tasks, update_task, delete_task, complete_task y make_recurring.
 */
// La IA a veces pone tareas de hoy en horas que ya han pasado: se colocan desde ahora, una detrás de otra.
// shortcut: no mira los huecos con otros eventos; si hace falta, que la IA lo resuelva o pregunte.
const toMin = (t) => { const m = String(t || '').match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : -1 }
const estMin = (e) => { const s = String(e || ''); const h = s.match(/(\d+(?:[.,]\d+)?)\s*h/i), m = s.match(/(\d+)\s*m/i); const v = (h ? parseFloat(h[1].replace(',', '.')) * 60 : 0) + (m ? +m[1] : 0); return v || (+s > 0 ? +s : 45) }
const hhmm = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
export function keepFutureTimes(actions = [], now = new Date()) {
  const today = getCalendarReference().todayYmd, nowMin = now.getHours() * 60 + now.getMinutes()
  const items = actions.filter((a) => a && (a.type === 'add_task' || a.type === 'add_tasks')).flatMap((a) => a.tasks || (a.task ? [a.task] : []))
    .filter((t) => t && (!t.date || t.date === today)).sort((a, b) => toMin(a.time) - toMin(b.time))
  if (!items.some((t) => toMin(t.time) < nowMin)) return []
  const moved = []
  let cur = Math.ceil((nowMin + 1) / 15) * 15
  for (const t of items) {
    const d = estMin(t.est)
    if (toMin(t.time) < cur) { if (cur + d > 24 * 60) break; t.date = today; t.time = hhmm(cur); moved.push(`${t.title} a las ${t.time}`) }
    cur = Math.max(cur, toMin(t.time) + d)
  }
  return moved
}

export function applyAIActions(currentTasks = [], actions = []) {
  if (!actions || actions.length === 0) return currentTasks

  let updatedTasks = [...currentTasks]

  for (const act of actions) {
    if (act.type === 'add_tasks' || act.type === 'add_task') {
      const items = act.tasks || (act.task ? [act.task] : [])
      const newItems = items.map((t, idx) => ({
        id: t.id || Date.now() + idx * 75,
        title: t.title || 'Nueva tarea',
        description: t.description || '',
        date: t.date || getCalendarReference().todayYmd,
        time: t.time || '10:00',
        effort: t.effort || 'Medium',
        context: t.context || 'University',
        est: t.est || (t.effort === 'High' ? '90m' : t.effort === 'Medium' ? '45m' : '30m'),
        icon: t.icon || 'task_alt',
        completed: Boolean(t.completed),
        calendarId: t.calendarId || 'cal-default',
        color: t.effort === 'High' ? 'bg-rose-500' : t.effort === 'Medium' ? 'bg-amber-500' : 'bg-emerald-500',
        isRecurring: Boolean(t.isRecurring),
        recurrence: t.recurrence || null,
      }))
      updatedTasks = [...newItems, ...updatedTasks]
    } else if (act.type === 'update_task') {
      const { taskId, targetTitle, updates = {} } = act
      updatedTasks = updatedTasks.map((t) => {
        const matchesId = taskId && String(t.id) === String(taskId)
        const matchesTitle = targetTitle && t.title.toLowerCase().includes(targetTitle.toLowerCase())
        if (matchesId || matchesTitle) {
          const newEffort = updates.effort || t.effort
          const effortColors = {
            Low: 'bg-emerald-500',
            Medium: 'bg-amber-500',
            High: 'bg-rose-500',
          }
          return {
            ...t,
            ...updates,
            calendarId: updates.calendarId || t.calendarId,
            calendarName: updates.calendarName || t.calendarName,
            context: updates.context || t.context,
            effort: newEffort,
            color: effortColors[newEffort] || t.color,
          }
        }
        return t
      })
    } else if (act.type === 'move_calendar_events' || act.type === 'reassign_calendar_events') {
      const { sourceCalendarId, sourceCalendarName, targetCalendarId, targetCalendarName, targetContext } = act
      updatedTasks = updatedTasks.map((t) => {
        const matchesId = sourceCalendarId && String(t.calendarId) === String(sourceCalendarId)
        const matchesName = sourceCalendarName && (
          (t.calendarName && t.calendarName.toLowerCase().includes(sourceCalendarName.toLowerCase())) ||
          (t.context && t.context.toLowerCase().includes(sourceCalendarName.toLowerCase())) ||
          (t.calendarId && String(t.calendarId).toLowerCase().includes(sourceCalendarName.toLowerCase()))
        )
        if (matchesId || matchesName) {
          return {
            ...t,
            calendarId: targetCalendarId || t.calendarId,
            calendarName: targetCalendarName || t.calendarName,
            context: targetContext || targetCalendarName || t.context,
          }
        }
        return t
      })
    } else if (act.type === 'delete_task') {
      const { taskId, targetTitle } = act
      updatedTasks = updatedTasks.filter((t) => {
        if (taskId && String(t.id) === String(taskId)) return false
        if (targetTitle && t.title.toLowerCase().includes(targetTitle.toLowerCase())) return false
        return true
      })
    } else if (act.type === 'complete_task') {
      const { taskId, targetTitle, completed = true } = act
      updatedTasks = updatedTasks.map((t) => {
        const matchesId = taskId && String(t.id) === String(taskId)
        const matchesTitle = targetTitle && t.title.toLowerCase().includes(targetTitle.toLowerCase())
        if (matchesId || matchesTitle) {
          return { ...t, completed }
        }
        return t
      })
    } else if (act.type === 'make_recurring') {
      const { taskId, targetTitle, frequency = 'weekly', count = 4 } = act
      const base = updatedTasks.find(
        (t) => (taskId && String(t.id) === String(taskId)) || (targetTitle && t.title.toLowerCase().includes(targetTitle.toLowerCase()))
      )
      if (base) {
        updatedTasks = updatedTasks.map((t) => (t.id === base.id ? { ...t, isRecurring: true, recurrence: frequency } : t))
        const recurringList = []
        for (let i = 1; i < count; i++) {
          const nextDate = addDays(base.date || getCalendarReference().todayYmd, i * 7)
          recurringList.push({
            ...base,
            id: Date.now() + i * 110,
            title: base.title,
            date: nextDate,
            isRecurring: true,
            recurrence: frequency,
          })
        }
        updatedTasks = [...updatedTasks, ...recurringList]
      }
    }
  }

  return updatedTasks
}

/**
 * Resuelve y mapea el calendario real de una actividad analizando su calendarId,
 * contexto, etiquetas y palabras clave de asignaturas o universidad.
 */
export function resolveTaskCalendar(task, calendarsList = []) {
  if (!task) return { id: 'cal-default', name: 'General' }
  const taskCalId = String(task.calendarId || '')
  const matched = calendarsList.find(c => String(c.id) === taskCalId)
  if (matched) return matched

  // Comprobar coincidencias por contexto o patrones de Universidad / UMA / asignaturas
  const ctx = (task.context || '').toLowerCase()
  const title = (task.title || '').toLowerCase()
  const desc = (task.description || '').toLowerCase()

  if (
    taskCalId === 'cal-university' ||
    ctx.includes('uni') ||
    ctx.includes('estudio') ||
    title.includes('@uma.es') ||
    desc.includes('@uma.es') ||
    title.includes('sistemas') ||
    title.includes('aprendizaje') ||
    title.includes('computacional') ||
    title.includes('programación') ||
    title.includes('programacion') ||
    title.includes('seguridad') ||
    title.includes('examen') ||
    title.includes('asignatura') ||
    title.includes('clase') ||
    title.includes('profesor')
  ) {
    const uniCal = calendarsList.find(c => c.id === 'cal-university' || c.name.toLowerCase().includes('universidad'))
    if (uniCal) return uniCal
    return { id: 'cal-university', name: 'Universidad & Estudios' }
  }

  if (taskCalId === 'cal-health' || ctx.includes('health') || ctx.includes('gym') || ctx.includes('salud') || ctx.includes('deporte') || ctx.includes('padel') || ctx.includes('fitness')) {
    const healthCal = calendarsList.find(c => c.id === 'cal-health' || c.name.toLowerCase().includes('salud'))
    if (healthCal) return healthCal
    return { id: 'cal-health', name: 'Salud & Deporte' }
  }

  if (taskCalId === 'cal-work' || ctx.includes('project') || ctx.includes('work') || ctx.includes('trabajo') || ctx.includes('proyectos')) {
    const workCal = calendarsList.find(c => c.id === 'cal-work' || c.name.toLowerCase().includes('trabajo') || c.name.toLowerCase().includes('proyectos'))
    if (workCal) return workCal
    return { id: 'cal-work', name: 'Trabajo & Proyectos' }
  }

  return { id: 'cal-default', name: task.calendarName || task.context || 'General' }
}

/**
 * Resuelve peticiones conversacionales y de control de calendario de forma local
 * cuando los servicios remotos no responden o hay problemas de conexión.
 */
export function resolveAICopilotLocally(userMessage, currentTasks = [], currentCalendars = [], chatHistory = []) {
  if (!userMessage || !userMessage.trim()) {
    return {
      reply: 'Hola. ¿En qué puedo ayudarte hoy? Puedes consultarme sobre tus tareas, agenda, eventos o las noticias de actualidad.',
      actions: [],
    }
  }

  const calRef = getCalendarReference()
  const todayStr = calRef.todayYmd
  const lower = userMessage.toLowerCase().trim()

  const calendarsList = (Array.isArray(currentCalendars) && currentCalendars.length > 0)
    ? currentCalendars
    : getUserCalendars(getCurrentUser())

  // 0a. Comandos de Ayuda y Configuración de Ajustes (/help, /ajustes)
  const isHelpOrSettingsQuery =
    lower === '/help' ||
    lower === '/ajustes' ||
    /^(?:ayuda|comandos|\/comandos|qu[eé]\s+puedes\s+hacer|qu[eé]\s+ajustes\s+tienes|ver\s+ajustes|ajustes\s+de\s+la\s+ia|mis\s+recordatorios|configuraci[oó]n|opciones)[!.,\s]*$/i.test(lower) ||
    /(?:qu[eé]\s+ajustes\s+(?:tienes|hay|est[aá]n\s+puestos)|ver\s+(?:mis\s+)?recordatorios\s+peri[oó]dicos|cu[aá]les\s+son\s+los\s+ajustes)/i.test(lower)

  if (isHelpOrSettingsQuery) {
    const briefings = getScheduledBriefings()
    const newsStatus = briefings.dailyNews?.enabled
      ? `Activo (Todos los días a las ${briefings.dailyNews.time})`
      : 'Desactivado'
    const tasksStatus = briefings.dailyTasks?.enabled
      ? `Activo (Todos los días a las ${briefings.dailyTasks.time})`
      : 'Desactivado'

    return {
      reply: `📋 **Ajustes y Automatizaciones de StudentHub Copilot**\n\n` +
        `⏰ **Avisos y Recordatorios Periódicos:**\n` +
        `• **Resumen de Noticias**: ${newsStatus}\n` +
        `• **Resumen de Agenda / Tareas**: ${tasksStatus}\n\n` +
        `📅 **Tus Calendarios Conectados:**\n` +
        calendarsList.map((c) => `• ${c.name}`).join('\n') + `\n\n` +
        `💬 **Comandos y Ejemplos de Voz / Chat:**\n` +
        `• *"Dime todos los días a las 09:00 las noticias"*: Programa briefing diario de noticias.\n` +
        `• *"Dime todos los días a las 08:30 mis tareas"*: Programa recordatorio matutino de agenda.\n` +
        `• *"Quita las noticias de todos los días"* o *"Cancela las repeticiones"*: Desactiva avisos periódicos.\n` +
        `• *"/noticias"* o *"¿Qué noticias hay hoy?"*: Resumen de las 6 noticias más importantes.\n` +
        `• *"¿Qué actividades tengo hoy?"*: Revisa todas las tareas y clases en tus calendarios.\n` +
        `• *"Mueve [tarea] a [calendario]"*: Reasignación directa de eventos.\n` +
        `• *"/help"* o *"/ajustes"*: Vuelve a abrir este panel de control.`,
      actions: [],
    }
  }

  // 0b. Programar briefing periódico de noticias
  const isSettingDailyNews =
    /(?:dime|manda|env[ií]a|pon|recu[eé]rdame|activa).*?(?:todos\s+los\s+d[ií]as|diariamente).*?(?:noticias|actualidad|titulares)/i.test(lower) ||
    /(?:todos\s+los\s+d[ií]as|diariamente).*?(?:a\s+las?\s*\d{1,2}(?::\d{2})?).*?(?:noticias|actualidad|titulares)/i.test(lower)

  if (isSettingDailyNews) {
    const timeMatch = lower.match(/(?:a\s+las?|alas?)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i)
    let timeStr = '09:00'
    if (timeMatch) {
      let h = parseInt(timeMatch[1], 10)
      const m = timeMatch[2] || '00'
      const mod = (timeMatch[3] || '').toLowerCase()
      if (mod === 'pm' && h < 12) h += 12
      timeStr = `${String(h).padStart(2, '0')}:${m}`
    }
    setDailyNewsBriefing(timeStr, true)
    return {
      reply: `He configurado tu resumen diario de noticias todos los días a las ${timeStr}. A esa hora tendrás preparadas las 6 novedades más destacadas adaptadas a tus intereses. Puedes cancelarlo en cualquier momento diciendo "quita las noticias de todos los días".`,
      actions: [{ type: 'set_briefing', briefingType: 'dailyNews', time: timeStr }],
    }
  }

  // 0c. Programar briefing periódico de tareas / agenda
  const isSettingDailyTasks =
    /(?:dime|manda|env[ií]a|pon|recu[eé]rdame|activa).*?(?:todos\s+los\s+d[ií]as|diariamente).*?(?:cosas\s+que\s+tenga|tareas|agenda|actividades|pendientes)/i.test(lower) ||
    /(?:todos\s+los\s+d[ií]as|diariamente).*?(?:a\s+las?\s*\d{1,2}(?::\d{2})?).*?(?:cosas\s+que\s+tenga|tareas|agenda|actividades|pendientes)/i.test(lower)

  if (isSettingDailyTasks) {
    const timeMatch = lower.match(/(?:a\s+las?|alas?)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i)
    let timeStr = '08:30'
    if (timeMatch) {
      let h = parseInt(timeMatch[1], 10)
      const m = timeMatch[2] || '00'
      const mod = (timeMatch[3] || '').toLowerCase()
      if (mod === 'pm' && h < 12) h += 12
      timeStr = `${String(h).padStart(2, '0')}:${m}`
    }
    setDailyTasksBriefing(timeStr, true)
    return {
      reply: `He configurado tu recordatorio diario de tareas todos los días a las ${timeStr}. Cada mañana revisaré tus calendarios para detallarte las actividades y clases programadas. Puedes cancelarlo cuando desees diciendo "cancela el aviso diario de tareas".`,
      actions: [{ type: 'set_briefing', briefingType: 'dailyTasks', time: timeStr }],
    }
  }

  // 0d. Cancelar o eliminar recordatorios periódicos
  const isCancelingBriefing =
    /(?:quita|cancela|elimina|desactiva|borra).*?(?:noticias|tareas|agenda|aviso|avisos|recordatorio|recordatorios|repeticiones?).*?(?:todos\s+los\s+d[ií]as|diarias?|peri[oó]dicas?)/i.test(lower) ||
    /(?:quita|cancela|elimina|desactiva|borra)\s+(?:las\s+noticias\s+de\s+todos\s+los\s+d[ií]as|el\s+resumen\s+diario|los\s+avisos\s+diarios|las\s+repeticiones|los\s+recordatorios)/i.test(lower)

  if (isCancelingBriefing) {
    const isNews = /noticia|actualidad|titular/i.test(lower)
    const isTasks = /tarea|agenda|actividad|pendiente/i.test(lower)
    let replyMsg = ''

    if (isNews && !isTasks) {
      cancelDailyNewsBriefing()
      replyMsg = 'He desactivado el resumen diario de noticias. Ya no recibirás avisos periódicos de noticias.'
    } else if (isTasks && !isNews) {
      cancelDailyTasksBriefing()
      replyMsg = 'He desactivado el resumen diario de tareas y agenda. Ya no recibirás el recordatorio matutino de actividades.'
    } else {
      cancelAllBriefings()
      replyMsg = 'He cancelado todas las repeticiones y avisos periódicos programados (noticias y agenda).'
    }

    return {
      reply: replyMsg,
      actions: [{ type: 'cancel_briefing', target: isNews ? 'dailyNews' : isTasks ? 'dailyTasks' : 'all' }],
    }
  }

  // Detección robusta de consultas sobre Noticias Diarias y Actualidad
  const isTaskActionCommand = /(?:a[ñn]ad|crea|pon|programa|apunta|borra|elimina|quita|suprime|cambia|(?<!qu[eé]\s+)\bpasa\b(?!\s*do)|mueve|asigna|terminad|completad|marcar|aplaza|retrasa)/i.test(lower)
  const isCalendarQuery = /(?:qu[eé]\s+(?:actividades|tareas|eventos|planes|cosas|clases)\s+(?:tengo|hay|tenemos)|mi\s+d[ií]a|mi\s+agenda|mi\s+calendario)/i.test(lower)
  const isMathQuery = /(?:cu[aá]nto\s+es|\b\d+\s*[\+\-\*\/]\s*\d+\b)/i.test(lower)
  const isPureGreeting = /^(?:hola|buenas|buenos\s+d[ií]as|buenas\s+tardes|buenas\s+noches|qu[eé]\s+tal|qui[eé]n\s+eres|c[oó]mo\s+est[aá]s|gracias|adi[oó]s)[!.,\s]*$/i.test(lower)

  const hasNewsDirectWord = /(?:noticia|noticias|novedad|novedades|titular|titulares|actualidad|bolet[ií]n|prensa|feed)/i.test(lower)
  const isAskingTechOrAINews = (
    /(?:qu[eé]\s+(?:hay|sabes|pasa|pas[oó]|ha\s+(?:pasado|ocurrido|sucedido)|ocurri[oó]|sucedi[oó]|cuenta|cuentas)|dime|cu[eé]ntame|resumen|informaci[oó]n|ver).*?(?:tecnolog|inteligencia artificial|\bia\b)/i.test(lower) ||
    /(?:novedades|noticias|avances|actualidad).*?(?:tecnolog|inteligencia artificial|\bia\b)/i.test(lower)
  )

  const isNewsIntent = !isTaskActionCommand && !isCalendarQuery && !isMathQuery && !isPureGreeting && (hasNewsDirectWord || isAskingTechOrAINews)

  if (isNewsIntent) {
    let activeArticles = null
    try {
      if (typeof localStorage !== 'undefined') {
        const cached = localStorage.getItem('studenthub_cached_daily_news')
        if (cached) {
          const parsed = JSON.parse(cached)
          if (Array.isArray(parsed) && parsed.length > 0) activeArticles = parsed
        }
      }
    } catch (e) {}

    if (!activeArticles || activeArticles.length === 0) {
      activeArticles = [
        {
          id: 'news-1',
          category: 'Actualidad',
          categoryKey: 'actualidad',
          title: 'Transporte joven bonificado y movilidad limpia: nuevos descuentos para estudiantes y menores de 30 anos',
          summary: 'El Ministerio de Transportes y comunidades extienden los abonos gratuitos de Cercanías y bonificaciones del 50% en transporte metropolitano.',
          source: 'El País',
          readTime: '3 min',
          url: 'https://elpais.com/sociedad/'
        },
        {
          id: 'news-2',
          category: 'Deportes',
          categoryKey: 'sports',
          title: 'Jornada clave en Champions League y beneficios de la fuerza: victorias continentales y neurobiologia del ejercicio muscular',
          summary: 'Victorias clave con destacada actuacion de jovenes talentos y nuevos estudios sobre fuerza y rendimiento cognitivo.',
          source: 'Marca',
          readTime: '3 min',
          url: 'https://www.marca.com/futbol/champions-league.html'
        },
        {
          id: 'news-3',
          category: 'Ciencia',
          categoryKey: 'science',
          title: 'Avance clave en correccion de errores cuanticos y misiones a lunas heladas de Jupiter',
          summary: 'Europa Clipper explora oceanos habitables en el sistema solar exterior y avances en redundancia cuantica.',
          source: 'Agencia SINC / Nature',
          readTime: '5 min',
          url: 'https://www.agenciasinc.es/Noticias/computacion-cuantica'
        },
        {
          id: 'news-4',
          category: 'Economia',
          categoryKey: 'economy',
          title: 'El BCE baja tipos de interes e impulsa el empleo joven en energias renovables e ingenieria',
          summary: 'Alivio para hipotecas y contratos cualificados en sectores de alta tecnologia.',
          source: 'Cinco Dias / El País Economía',
          readTime: '3 min',
          url: 'https://cincodias.elpais.com/economia/'
        },
        {
          id: 'news-5',
          category: 'Cultura',
          categoryKey: 'culture',
          title: 'Festival de Cine de Malaga y Bono Cultural Universitario: nuevas convocatorias audiovisuales',
          summary: 'Gran participacion de proyectos independientes y nuevas narrativas iberoamericanas.',
          source: 'RTVE Cultura',
          readTime: '3 min',
          url: 'https://www.rtve.es/noticias/cultura/'
        },
        {
          id: 'news-6',
          category: 'Universidad',
          categoryKey: 'university',
          title: 'Nuevas dotaciones Erasmus+ y salas 24h: ayudas de movilidad y adaptacion academica',
          summary: 'Se publican las nuevas dotaciones economicas y plazos de solicitud para estancias academicas internacionales.',
          source: 'El País Educación',
          readTime: '4 min',
          url: 'https://elpais.com/educacion/universidad/'
        },
        {
          id: 'news-7',
          category: 'Salud',
          categoryKey: 'health',
          title: 'Dieta mediterranea contra el estres y pautas activas de descanso cognitivo',
          summary: 'Pautas medicas para optimizar la energia y regular el cortisol durante semanas de estudio intensivo.',
          source: 'Agencia SINC / Medscape',
          readTime: '3 min',
          url: 'https://www.agenciasinc.es/Noticias/dieta-mediterranea-salud-cerebral'
        },
        {
          id: 'news-8',
          category: 'Inteligencia Artificial',
          categoryKey: 'ai',
          title: 'Groq y los procesadores LPU: inferencia ultrarrapida a mas de 300 tokens por segundo para modelos de lenguaje',
          summary: 'La revolucion de la inferencia en tiempo real sin latencia de GPUs para agentes reactivos y asistentes multimodales.',
          source: 'Xataka',
          readTime: '3 min',
          url: 'https://www.xataka.com/categoria/inteligencia-artificial'
        },
        {
          id: 'news-9',
          category: 'Tecnologia',
          categoryKey: 'tech',
          title: 'Herramientas esenciales para universitarios y baterias de silicio-carbono con 2 dias de autonomia',
          summary: 'Seleccion de utilidades open source para gestionar apuntes y avances en celdas de alta densidad energetica.',
          source: 'Genbeta',
          readTime: '4 min',
          url: 'https://www.genbeta.com/tecnologia/baterias-silicio-carbono-moviles'
        },
        {
          id: 'news-10',
          category: 'Medioambiente',
          categoryKey: 'society',
          title: 'Record historico de generacion renovable solar y eolica en la peninsula',
          summary: 'Mas del 65% del consumo peninsular cubierto con fuentes de generacion limpia.',
          source: 'EFE Verde',
          readTime: '3 min',
          url: 'https://efeverde.com/'
        },
        {
          id: 'news-11',
          category: 'Productividad',
          categoryKey: 'productivity',
          title: 'La ciencia del descanso cognitivo: protocolo Pomodoro 50/10 y timeboxing',
          summary: 'Como estructurar bloques de foco profundo para maximizar la retencion y eliminar la fatiga mental.',
          source: 'Xataka Ciencia',
          readTime: '3 min',
          url: 'https://www.xataka.com/tag/productividad'
        },
        {
          id: 'news-12',
          category: 'Gaming',
          categoryKey: 'gaming',
          title: 'Grandes lanzamientos indie y auge de consolas portatiles para jugar en cualquier parte',
          summary: 'Nuevas aventuras narrativas independientes cautivan a jugadores en plataformas portatiles.',
          source: '3DJuegos',
          readTime: '3 min',
          url: 'https://www.3djuegos.com/'
        }
      ]
    }

    const wantsAI = /inteligencia artificial|\bia\b|groq|lpu|llm|deep learning/i.test(lower)
    const wantsTech = /tecnolog|software|hardware|bater[ií]a|pantalla|dispositivo|open source|desarrollo|vite|rust/i.test(lower)
    const wantsScience = /ciencia|cu[aá]ntic|c[uú]bit|f[ií]sica|espacio|luna|j[uú]piter|astronom/i.test(lower)
    const wantsSports = /deporte|f[uú]tbol|champions|partido|fuerza|gimnasio|atleta|moto|motogp/i.test(lower)
    const wantsEconomy = /econom|bce|tipo.*inter|hipoteca|inflaci|empleo|salario|finanza/i.test(lower)
    const wantsCulture = /cultura|cine|m[aá]laga|festival|m[uú]sica|concierto|libro|museo/i.test(lower)
    const wantsProductivity = /productividad|pomodoro|timeboxing|atenci[oó]n|neurociencia|sue[ñn]o/i.test(lower)
    const wantsUniversity = /universidad|erasmus|beca|movilidad|m[aá]ster|campus|biblioteca/i.test(lower)

    // Si pide especificamente Deportes
    if (wantsSports) {
      const sportsArt = activeArticles.find((a) => a.categoryKey === 'sports' || /marca/i.test(a.source || a.sourceName || ''))
      const title = sportsArt?.title || 'Jornada de Champions League y beneficios de la fuerza'
      const summary = sportsArt?.summary || 'Victorias continentales y neurobiologia del ejercicio muscular.'
      const source = sportsArt ? (sportsArt.source || sportsArt.sourceName || 'Marca') : 'Marca'
      const url = sportsArt ? (sportsArt.url || sportsArt.sourceUrl || 'https://www.marca.com/futbol/champions-league.html') : 'https://www.marca.com/futbol/champions-league.html'
      return {
        reply: `**Novedades destacadas de Deportes hoy**:\n\n` +
          `• **${title}**: ${summary}\n` +
          `  _Fuente: ${source} (3 min de lectura)_ - [Ver noticia completa](${url})\n\n` +
          `*Tambien tienes disponibles titulares de Actualidad, Economia, Ciencia, Cultura, Universidad y Tecnologia en StudentHub.*`,
        actions: [],
      }
    }

    // Si pide especificamente Economia
    if (wantsEconomy) {
      const econArt = activeArticles.find((a) => a.categoryKey === 'economy' || /cinco|econom/i.test(a.source || a.sourceName || ''))
      const title = econArt?.title || 'El BCE reduce tipos de interes e impulsa el empleo joven'
      const summary = econArt?.summary || 'Alivio para hipotecas y contratos cualificados en energias e ingenieria.'
      const source = econArt ? (econArt.source || econArt.sourceName || 'Cinco Días / El País Economía') : 'Cinco Días / El País Economía'
      const url = econArt ? (econArt.url || econArt.sourceUrl || 'https://cincodias.elpais.com/economia/') : 'https://cincodias.elpais.com/economia/'
      return {
        reply: `**Novedades destacadas de Economia & Empleo hoy**:\n\n` +
          `• **${title}**: ${summary}\n` +
          `  _Fuente: ${source} (3 min de lectura)_ - [Ver noticia completa](${url})\n\n` +
          `*Tambien tienes disponibles titulares de Actualidad, Deportes, Ciencia, Cultura, Universidad y Tecnologia.*`,
        actions: [],
      }
    }

    // Si pide especificamente Cultura
    if (wantsCulture) {
      const cultArt = activeArticles.find((a) => a.categoryKey === 'culture' || /cultur|rtve/i.test(a.source || a.sourceName || ''))
      const title = cultArt?.title || 'Festival de Cine de Malaga y Bono Cultural Universitario'
      const summary = cultArt?.summary || 'Gran participacion de proyectos independientes y nuevas narrativas iberoamericanas.'
      const source = cultArt ? (cultArt.source || cultArt.sourceName || 'RTVE Cultura') : 'RTVE Cultura'
      const url = cultArt ? (cultArt.url || cultArt.sourceUrl || 'https://www.rtve.es/noticias/cultura/') : 'https://www.rtve.es/noticias/cultura/'
      return {
        reply: `**Novedades destacadas de Cultura & Ocio hoy**:\n\n` +
          `• **${title}**: ${summary}\n` +
          `  _Fuente: ${source} (3 min de lectura)_ - [Ver noticia completa](${url})\n\n` +
          `*Tambien tienes disponibles titulares de Actualidad, Deportes, Ciencia, Economia, Universidad y Tecnologia.*`,
        actions: [],
      }
    }

    // Si pide especificamente IA o Tecnologia
    if ((wantsAI || wantsTech) && !lower.includes('todas') && !lower.includes('todo') && !lower.includes('resumen general')) {
      const highlighted = []
      if (wantsAI) {
        highlighted.push(
          `**Inteligencia Artificial**:\n` +
          `• **Groq y los procesadores LPU**: Inferencia ultrarrapida a mas de 300 tokens por segundo para modelos de lenguaje, permitiendo respuestas de voz y razonamiento reactivo sin la latencia de GPUs convencionales.\n` +
          `  _Fuente: Xataka (3 min de lectura)_ - [Ver noticia completa](https://www.xataka.com/categoria/inteligencia-artificial)`
        )
      }
      if (wantsTech) {
        highlighted.push(
          `**Tecnologia & Software**:\n` +
          `• **Herramientas esenciales para universitarios**: Seleccion de utilidades open source y plataformas ligeras para gestionar apuntes, proyectos de codigo y calendarios academicos sin suscripciones costosas ni comprometer la privacidad.\n` +
          `  _Fuente: Genbeta (4 min de lectura)_ - [Ver noticia completa](https://www.genbeta.com/herramientas/mejores-aplicaciones-estudiantes)`
        )
      }
      const otherTopics = []
      if (!wantsAI) otherTopics.push('IA y procesadores Groq LPU (Xataka)')
      if (!wantsTech) otherTopics.push('Herramientas universitarias (Genbeta)')
      otherTopics.push('Ciencia cuantica (Agencia SINC / Nature)', 'Productividad Pomodoro (Xataka Ciencia)', 'Becas Erasmus+ (El País Educación)', 'Bundlers en Rust con Vite (Genbeta Dev)')

      return {
        reply: `**Novedades destacadas de ${wantsAI && wantsTech ? 'IA y Tecnologia' : wantsAI ? 'Inteligencia Artificial' : 'Tecnologia'} hoy**:\n\n` +
          highlighted.join('\n\n') +
          `\n\n*Tambien tienes disponibles en StudentHub los titulares de:* ${otherTopics.join(', ')}. ¿Quieres que te resuma alguno de ellos?`,
        actions: [],
      }
    }

    if (wantsScience) {
      const sciArt = activeArticles.find((a) => a.categoryKey === 'science' || /sinc|nature/i.test(a.source || a.sourceName || ''))
      const title = sciArt?.title || 'Avance clave en correccion de errores cuanticos'
      const summary = sciArt?.summary || 'Investigadores logran esquemas de redundancia cuantica en chips superconductores que disminuyen la tasa de fallos.'
      const source = sciArt ? (sciArt.source || sciArt.sourceName || 'Agencia SINC / Nature') : 'Agencia SINC / Nature'
      const url = sciArt ? (sciArt.url || sciArt.sourceUrl || 'https://www.agenciasinc.es/Noticias/computacion-cuantica') : 'https://www.agenciasinc.es/Noticias/computacion-cuantica'
      return {
        reply: `**Novedad destacada de Ciencia & Computacion hoy**:\n\n` +
          `• **${title}**: ${summary}\n` +
          `  _Fuente: ${source} (5 min de lectura)_ - [Ver noticia completa](${url})\n\n` +
          `*Otros titulares de hoy*: Groq LPU (Xataka), Apps para estudiantes (Genbeta), Pomodoro (Xataka Ciencia), Becas Erasmus+ (El País Educación) y Vite con Rust (Genbeta Dev).`,
        actions: [],
      }
    }

    if (wantsProductivity) {
      return {
        reply: `**Novedad destacada de Productividad & Neurociencia hoy**:\n\n` +
          `• **Protocolo Pomodoro 50/10 y timeboxing**: Estudios cognitivos demuestran que fraccionar jornadas de estudio intensivo en bloques de 50 minutos con 10 minutos de desconexion sin pantallas previene la fatiga mental y maximiza la retencion a largo plazo.\n` +
          `  _Fuente: Xataka Ciencia (3 min de lectura)_ - [Ver noticia completa](https://www.xataka.com/tag/productividad)\n\n` +
          `*Otros titulares*: IA Groq (Xataka), Apps universitarias (Genbeta), Cubits cuanticos (Agencia SINC / Nature), Becas Erasmus+ (El País Educación) y Vite Rust (Genbeta Dev).`,
        actions: [],
      }
    }

    if (wantsUniversity) {
      return {
        reply: `**Novedad destacada de Vida Universitaria hoy**:\n\n` +
          `• **Convocatorias Erasmus+ y becas de movilidad**: Se publican las nuevas dotaciones economicas y plazos de solicitud para estancias academicas internacionales, con complementos reforzados para proyectos STEM y practicas en empresas tecnologicas europeas.\n` +
          `  _Fuente: El País Educación (4 min de lectura)_ - [Ver noticia completa](https://elpais.com/educacion/universidad/)\n\n` +
          `*Otros titulares*: IA Groq (Xataka), Apps universitarias (Genbeta), Cubits cuanticos (Agencia SINC / Nature), Pomodoro (Xataka Ciencia) y Vite Rust (Genbeta Dev).`,
        actions: [],
      }
    }

    // Respuesta general dinamica con los titulares sincronizados exactamente con la app
    const formattedHeadlines = activeArticles.slice(0, 12).map((a, idx) => {
      const num = idx + 1
      const catLabel = a.category || a.categoryKey || 'Actualidad'
      const srcName = a.source || a.sourceName || 'Medio'
      const timeStr = a.readTime || a.readingTime || '3 min'
      const urlStr = a.url || a.sourceUrl || 'https://studenthub.app'
      return `${num}. **[${catLabel}] ${a.title}**: ${a.summary}\n   _Fuente: ${srcName} (${timeStr} de lectura)_ - [Enlace](${urlStr})`
    }).join('\n\n')

    return {
      reply: `**Titulares destacados de hoy en StudentHub (12 noticias del dia)**:\n\n` +
        formattedHeadlines +
        `\n\n¿Te gustaria que te resuma alguna de estas noticias con mayor detalle?`,
      actions: [],
    }
  }

  // Detección de filtro específico por calendario o rol
  let targetCalFilter = null
  let targetCalName = null
  if (/universidad|facultad|carrera|estudio|uma|clases?|asignatura/i.test(lower)) {
    targetCalFilter = 'cal-university'
    targetCalName = 'Universidad & Estudios'
  } else if (/salud|gym|gimnasio|deporte|entrenamiento|fitness/i.test(lower)) {
    targetCalFilter = 'cal-health'
    targetCalName = 'Salud & Deporte'
  } else if (/trabajo|proyecto|work|job|proyectos/i.test(lower)) {
    targetCalFilter = 'cal-work'
    targetCalName = 'Trabajo & Proyectos'
  } else if (/personal|general/i.test(lower)) {
    targetCalFilter = 'cal-default'
    targetCalName = 'Personal & General'
  }

  // 1. Mover todos los eventos de un calendario o rol a otro
  // Ej: "mete todos los eventos de mi calendario X en el rol Y", "mueve todas las tareas de mates a universidad"
  const moveAllMatch = lower.match(/(?:mete|pasa|mueve|cambia|asigna)\s+(?:todos\s+los\s+eventos|todas\s+las\s+tareas|todo)\s+(?:de\s+mi\s+calendario|del\s+calendario|de)?\s*(.*?)\s+(?:en|al|a)\s+(?:el\s+rol|el\s+calendario|la\s+categor[ií]a|rol|calendario)?\s*(.*)/i)
  if (moveAllMatch) {
    const rawSource = moveAllMatch[1].replace(/mi calendario|calendario|rol|categoría/gi, '').trim()
    const rawTarget = moveAllMatch[2].replace(/el rol|el calendario|rol|calendario/gi, '').trim()

    const targetCal = calendarsList.find(c => c.name.toLowerCase().includes(rawTarget.toLowerCase()))
    const targetCalId = targetCal ? targetCal.id : ('cal-' + rawTarget.toLowerCase().replace(/\s+/g, '-'))
    const targetCalNameResolved = targetCal ? targetCal.name : rawTarget

    const matchingTasks = currentTasks.filter(t => {
      const cal = resolveTaskCalendar(t, calendarsList)
      const matchName = (t.calendarName && t.calendarName.toLowerCase().includes(rawSource.toLowerCase()))
      const matchContext = (t.context && t.context.toLowerCase().includes(rawSource.toLowerCase()))
      const matchId = (t.calendarId && t.calendarId.toLowerCase().includes(rawSource.toLowerCase()))
      const matchCalObj = (cal.name.toLowerCase().includes(rawSource.toLowerCase()))
      return matchName || matchContext || matchId || matchCalObj
    })

    if (matchingTasks.length > 0) {
      return {
        reply: `He movido ${matchingTasks.length} evento(s) del calendario "${rawSource}" al rol/calendario "${targetCalNameResolved}" correctamente.`,
        actions: [
          {
            type: 'move_calendar_events',
            sourceCalendarName: rawSource,
            targetCalendarId: targetCalId,
            targetCalendarName: targetCalNameResolved,
            targetContext: targetCalNameResolved,
          }
        ]
      }
    } else {
      return {
        reply: `No he encontrado tareas asociadas al calendario o rol "${rawSource}". Los calendarios detectados son: ${calendarsList.map(c => c.name).join(', ')}.`,
        actions: []
      }
    }
  }

  // 2. Mover un evento específico a un rol o calendario
  const moveSingleMatch = lower.match(/(?:mete|pasa|mueve|cambia|asigna)\s+(?:el\s+evento|la\s+tarea)\s+(?:de)?\s*(.*?)\s+(?:en|al|a)\s+(?:el\s+rol|el\s+calendario|rol|calendario)?\s*(.*)/i)
  if (moveSingleMatch) {
    const rawTask = moveSingleMatch[1].trim()
    const rawTarget = moveSingleMatch[2].replace(/el rol|el calendario|rol|calendario/gi, '').trim()
    const targetCal = calendarsList.find(c => c.name.toLowerCase().includes(rawTarget.toLowerCase()))
    const targetCalId = targetCal ? targetCal.id : ('cal-' + rawTarget.toLowerCase().replace(/\s+/g, '-'))
    const targetCalNameResolved = targetCal ? targetCal.name : rawTarget

    const found = currentTasks.find(t => t.title && t.title.toLowerCase().includes(rawTask.toLowerCase()))
    if (found) {
      return {
        reply: `He asignado el evento "${found.title}" al rol/calendario "${targetCalNameResolved}" correctamente.`,
        actions: [
          {
            type: 'update_task',
            taskId: found.id,
            targetTitle: found.title,
            updates: {
              calendarId: targetCalId,
              calendarName: targetCalNameResolved,
              context: targetCalNameResolved,
            }
          }
        ]
      }
    }
  }

  // 3. Consulta de tareas de hoy / resumen o consulta general de agenda
  const isAskingToday = (lower.includes('hoy') || lower.includes('mi día') || lower.includes('mi dia') || /qu[eé]\s+(?:actividades|tareas|eventos|planes|cosas|clases)\s+(?:tengo|hay|tenemos)/i.test(lower)) &&
    !lower.includes('mañana') && !lower.includes('manana') && !lower.includes('semana')
  if (isAskingToday) {
    let todayTasks = (currentTasks || []).filter(t => (t.date || '').slice(0, 10) === todayStr)

    // Si el usuario preguntó por un calendario en particular (ej. universidad)
    if (targetCalFilter) {
      todayTasks = todayTasks.filter(t => {
        const cal = resolveTaskCalendar(t, calendarsList)
        return cal.id === targetCalFilter || cal.name === targetCalName || (t.context || '').toLowerCase().includes(targetCalName.toLowerCase())
      })
    }

    if (todayTasks.length === 0) {
      if (targetCalName) {
        const otherTodayCount = (currentTasks || []).filter(t => (t.date || '').slice(0, 10) === todayStr).length
        return {
          reply: `Para hoy (${calRef.dayOfWeek}, ${todayStr}) no tienes actividades en el calendario "${targetCalName}"${otherTodayCount > 0 ? ` (aunque tienes ${otherTodayCount} actividad(es) en otros calendarios)` : ''}. ¿Quieres que programemos alguna?`,
          actions: [],
        }
      }
      return {
        reply: `Hoy (${calRef.dayOfWeek}, ${todayStr}) no tienes actividades ni tareas registradas en tu calendario. ¿Quieres que programemos alguna?`,
        actions: [],
      }
    }

    const list = todayTasks.map(t => {
      const cal = resolveTaskCalendar(t, calendarsList)
      const isFinished = isEventFinished(t) || t.completed || t.status === 'done'
      const statusStr = t.completed ? ' [Completada]' : isFinished ? ' [Finalizada]' : ' [Pendiente]'
      return `• ${t.time || 'Durante el día'}: ${t.title} [${cal.name}]${statusStr}`
    }).join('\n')

    const calLabel = targetCalName ? ` en "${targetCalName}"` : ''
    return {
      reply: `Hoy (${calRef.dayOfWeek}, ${todayStr}) tienes ${todayTasks.length} actividad(es)${calLabel}:\n\n${list}\n\n¿Quieres que modifique la hora de alguna, la mueva de calendario o la marque como completada?`,
      actions: [],
    }
  }

  // 3b. Consulta de eventos de un calendario específico en cualquier fecha
  if (targetCalFilter && /(?:qu[eé]|c[uú]al|hay|tengo|tenemos|dime|muestra|ver|actividades|eventos|tareas|planes|agenda|clases)/i.test(lower)) {
    const calTasks = (currentTasks || []).filter(t => {
      const cal = resolveTaskCalendar(t, calendarsList)
      return cal.id === targetCalFilter || cal.name === targetCalName
    }).sort((a, b) => (a.date || '').localeCompare(b.date || ''))

    const todayUniTasks = calTasks.filter(t => (t.date || '').slice(0, 10) === todayStr)
    const futureUniTasks = calTasks.filter(t => (t.date || '').slice(0, 10) > todayStr).slice(0, 6)

    if (calTasks.length === 0) {
      return {
        reply: `No tienes actividades registradas en el calendario "${targetCalName}". Puedes pedirme que añada o mueva eventos aquí en cualquier momento.`,
        actions: [],
      }
    }

    let responseText = `En el calendario "${targetCalName}" tienes un total de ${calTasks.length} actividad(es):\n\n`
    if (todayUniTasks.length > 0) {
      responseText += `📅 HOY (${todayStr}):\n` + todayUniTasks.map(t => {
        const isFin = isEventFinished(t) || t.completed
        return `• ${t.time || 'Todo el día'}: ${t.title}${isFin ? ' [Finalizado]' : ' [Pendiente]'}`
      }).join('\n') + '\n\n'
    }
    if (futureUniTasks.length > 0) {
      responseText += `🗓️ Próximas fechas:\n` + futureUniTasks.map(t => `• ${t.date} (${t.time || 'Horario flexible'}): ${t.title}`).join('\n')
    }
    return {
      reply: responseText,
      actions: [],
    }
  }

  // 4b. Consulta de pasado mañana (evaluada antes de mañana para evitar falsos positivos)
  const isAskingAfterTomorrow = (lower.includes('pasado mañana') || lower.includes('pasado manana')) &&
    /(?:qu[eé]|c[uú]al|hay|tengo|tenemos|dime|muestra|ver|actividades|eventos|tareas|planes|agenda|horario|resumen|programad|cosas|algo)/i.test(lower)
  if (isAskingAfterTomorrow) {
    const afterTomorrowStr = addDays(todayStr, 2)
    const afterTasks = (currentTasks || []).filter(t => (t.date || '').slice(0, 10) === afterTomorrowStr)
    if (afterTasks.length === 0) {
      return {
        reply: `Pasado mañana (${afterTomorrowStr}) no tienes actividades registradas. ¿Quieres que añadamos alguna?`,
        actions: [],
      }
    }
    const list = afterTasks.map(t => {
      const cal = resolveTaskCalendar(t, calendarsList)
      return `• ${t.time || 'Durante el día'}: ${t.title} [${cal.name}]${t.completed ? ' [Completada]' : ''}`
    }).join('\n')
    return {
      reply: `Para pasado mañana (${afterTomorrowStr}) tienes ${afterTasks.length} actividad(es):\n\n${list}`,
      actions: [],
    }
  }

  // 4. Consulta de mañana
  const isAskingTomorrow = (lower.includes('mañana') || lower.includes('manana')) &&
    !lower.includes('pasado') &&
    /(?:qu[eé]|c[uú]al|hay|tengo|tenemos|dime|muestra|ver|actividades|eventos|tareas|planes|agenda|horario|resumen|programad|cosas|algo)/i.test(lower)
  if (isAskingTomorrow) {
    const tomorrowStr = addDays(todayStr, 1)
    const tomorrowTasks = (currentTasks || []).filter(t => (t.date || '').slice(0, 10) === tomorrowStr)
    if (tomorrowTasks.length === 0) {
      return {
        reply: `Mañana (${tomorrowStr}) no tienes actividades ni tareas pendientes registradas. ¿Quieres que programemos alguna sesión de estudio, evento o proyecto?`,
        actions: [],
      }
    }
    const list = tomorrowTasks.map(t => {
      const cal = resolveTaskCalendar(t, calendarsList)
      return `• ${t.time || 'Durante el día'}: ${t.title} [${cal.name}]${t.completed ? ' [Completada]' : ''}`
    }).join('\n')
    return {
      reply: `Para mañana (${tomorrowStr}) tienes ${tomorrowTasks.length} actividad(es):\n\n${list}`,
      actions: [],
    }
  }

  // 4c. Consulta de esta semana
  if (/(?:qu[eé]\s+(?:actividades|eventos|tareas|planes|cosas)?\s*(?:hay|tengo|tenemos)?|actividades|eventos|tareas|planes|agenda|resumen)\s*(?:para|de|en)?\s*(?:esta\s+semana|la\s+semana)/i.test(lower)) {
    const next7Days = Array.from({ length: 7 }, (_, i) => addDays(todayStr, i))
    const weekTasks = (currentTasks || []).filter(t => next7Days.includes((t.date || '').slice(0, 10)))
    if (weekTasks.length === 0) {
      return {
        reply: `Para esta semana no tienes actividades registradas. ¿Quieres que planifiquemos tus sesiones de estudio o entrenamientos?`,
        actions: [],
      }
    }
    const list = weekTasks.map(t => {
      const cal = resolveTaskCalendar(t, calendarsList)
      return `• ${t.date} (${t.time || 'Todo el día'}): ${t.title} [${cal.name}]${t.completed ? ' [Completada]' : ''}`
    }).join('\n')
    return {
      reply: `Esta semana tienes ${weekTasks.length} actividad(es) programadas:\n\n${list}`,
      actions: [],
    }
  }

  // 5. Borrar / Eliminar tarea
  if (/borra|elimina|quita|suprime/i.test(lower)) {
    const targetMatch = lower.replace(/borra(?:r)?|elimina(?:r)?|quita(?:r)?|suprime|la tarea de|la tarea|el evento|de mi calendario/gi, '').trim()
    const found = (currentTasks || []).find(t => t.title && t.title.toLowerCase().includes(targetMatch))
    if (found) {
      return {
        reply: `He eliminado "${found.title}" de tu calendario correctamente.`,
        actions: [{ type: 'delete_task', taskId: found.id, targetTitle: found.title }],
      }
    }
    return {
      reply: `He buscado "${targetMatch}" para eliminarla pero no he encontrado ninguna tarea coincidente. Puedes comprobar el nombre exacto en el calendario.`,
      actions: [],
    }
  }

  // 6. Completar tarea
  if (/terminad[ao]|completad[ao]|hech[ao]|marcar como (?:hecha|completada)|ya hice/i.test(lower)) {
    const targetMatch = lower.replace(/he terminado|he completado|ya he hecho|marcar como hecha|marca como hecha|marca como completada|la tarea de|la tarea|el evento/gi, '').trim()
    const found = (currentTasks || []).find(t => t.title && t.title.toLowerCase().includes(targetMatch))
    if (found) {
      return {
        reply: `He marcado "${found.title}" como completada en tu calendario.`,
        actions: [{ type: 'complete_task', taskId: found.id, targetTitle: found.title, completed: true }],
      }
    }
  }

  // 7. Cambiar / Mover / Modificar hora o fecha
  if (/cambia|pasa|mueve|pon|aplaza|retrasa/i.test(lower) && (/a las|para el|al /i.test(lower) || /\d{1,2}:\d{2}/.test(lower))) {
    const timeMatch = lower.match(/(?:a las?|alas?)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|de la mañana|de la tarde|de la noche)?/i)
    let newTime = null
    if (timeMatch) {
      let h = parseInt(timeMatch[1], 10)
      const m = timeMatch[2] || '00'
      const mod = (timeMatch[3] || '').toLowerCase()
      if ((mod.includes('pm') || mod.includes('tarde') || mod.includes('noche')) && h < 12) h += 12
      newTime = `${String(h).padStart(2, '0')}:${m}`
    }

    const matchedTask = (currentTasks || []).find(t => t.title && lower.includes(t.title.toLowerCase()))
    if (matchedTask) {
      const updates = {}
      if (newTime) updates.time = newTime
      return {
        reply: `He actualizado la tarea "${matchedTask.title}"${newTime ? ` a las ${newTime}` : ''} en tu calendario.`,
        actions: [{ type: 'update_task', taskId: matchedTask.id, targetTitle: matchedTask.title, updates }],
      }
    }
  }

  // 8. Añadir / Programar nueva(s) tarea(s)
  if (/a[ñn]ade|crea|pon|programa|apunta|tengo que|debo|clase de|partido de|entrenamiento/i.test(lower)) {
    const parsed = parseScheduleLocalHeuristics(userMessage)
    if (parsed && parsed.tasks && parsed.tasks.length > 0) {
      const titles = parsed.tasks.map(t => `"${t.title}" (${t.date} a las ${t.time})`).join(', ')
      return {
        reply: `He programado en tu calendario: ${titles}. ¿Quieres que ajuste la duración o el nivel de esfuerzo?`,
        actions: [{ type: 'add_tasks', tasks: parsed.tasks }],
      }
    }
  }

  // 9. Respuesta conversacional inteligente contextual
  const pendingCount = (currentTasks || []).filter(t => !t.completed).length
  const todayTasksAll = (currentTasks || []).filter(t => (t.date || '').slice(0, 10) === todayStr)
  let extraContext = ''
  if (todayTasksAll.length > 0) {
    extraContext = ` Para hoy tienes ${todayTasksAll.length} actividad(es) programada(s).`
  }
  return {
    reply: `Entendido.${extraContext} Tienes acceso a todos tus calendarios: ${calendarsList.map(c => c.name).join(', ')}. Puedes preguntarme qué tienes hoy o en cualquier fecha, pedirme que cree tareas, mueva eventos entre calendarios o marque actividades como completadas.`,
    actions: [],
  }
}

/**
 * Conversación inteligente con el Asistente IA (Groq) con failover automático y CONTROL TOTAL sobre tareas y calendarios
 */
export async function chatWithAICopilot({ userMessage, currentTasks = [], currentCalendars = [], chatHistory = [] }) {
  const calRef = getCalendarReference()
  const todayStr = calRef.todayYmd
  const tomorrowStr = addDays(todayStr, 1)
  const afterTomorrowStr = addDays(todayStr, 2)

  const calendarsList = (Array.isArray(currentCalendars) && currentCalendars.length > 0)
    ? currentCalendars
    : getUserCalendars(getCurrentUser())

  // Priorizar tareas próximas (hoy, mañana, próximos días) para que nunca se queden fuera del prompt
  const sortedTasks = [...(currentTasks || [])].sort((a, b) => {
    const da = (a.date || '').slice(0, 10)
    const db = (b.date || '').slice(0, 10)
    if (da === db) return (a.time || '').localeCompare(b.time || '')
    if (da === todayStr && db !== todayStr) return -1
    if (db === todayStr && da !== todayStr) return 1
    if (da === tomorrowStr && db !== tomorrowStr) return -1
    if (db === tomorrowStr && da !== tomorrowStr) return 1
    return da.localeCompare(db)
  })

  // Contexto ampliado a 150 tareas con resolución precisa de calendario y estado temporal
  const tasksSummary = sortedTasks.slice(0, 150).map(t => {
    const cal = resolveTaskCalendar(t, calendarsList)
    const finished = isEventFinished(t) || !!t.completed || t.status === 'done'
    return {
      id: t.id,
      title: t.title,
      date: (t.date || '').slice(0, 10),
      time: t.time || 'Todo el día',
      effort: t.effort || 'Medium',
      context: t.context || cal.name,
      calendarId: cal.id,
      calendarName: cal.name,
      completed: !!t.completed,
      isFinished: finished,
      isRecurring: !!t.isRecurring,
    }
  })

  // Contexto de noticias diarias de actualidad sincronizado con la lista activa para el modelo Groq
  const newsContext = getNewsContextForAI(getCachedDailyNews())

  const systemPrompt = `Eres el Asistente Inteligente de Productividad integrado en StudentHub con CONTROL TOTAL sobre los calendarios, roles y tareas del usuario.
${calRef.calendarTableText}

REFERENCIA TEMPORAL EXACTA Y OBLIGATORIA:
- HOY es: ${calRef.dayOfWeek}, ${todayStr} (formato ISO YYYY-MM-DD)
- MAÑANA es: ${tomorrowStr}
- PASADO MAÑANA es: ${afterTomorrowStr}
- Hora actual aproximada: ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}

PLANIFICAR CON LA HORA ACTUAL (OBLIGATORIO):
- Nunca pongas nada de HOY antes de la hora actual. Si el usuario no dice a qué hora, colócalo en el primer hueco libre desde ahora (redondeando al siguiente cuarto de hora), una actividad detrás de otra, sin solaparte con sus eventos.
- Si no está claro cuándo lo quiere hacer, o no cabe hoy, PREGUNTA en "reply" antes de crear nada ("actions": []). Por ejemplo: "Son las 14:13; ¿empiezo las 4 h de Matemáticas ahora o prefieres otra hora?".
- No escribas el esfuerzo (Low, Medium, High) en el texto de la respuesta.

REGLAS DE BÚSQUEDA Y RESPUESTA (MÁXIMA PRIORIDAD):
- Cuando el usuario pregunte por actividades, eventos, tareas o planes de "hoy" (${todayStr}), "mañana" (${tomorrowStr}), "esta semana" o cualquier fecha o calendario (como "Universidad", "Gimnasio", "Proyectos"):
  1. Revisa TODAS las tareas de la lista con date === fecha solicitada.
  2. NUNCA digas que no hay actividades si existen elementos en la lista para esa fecha. Si el usuario pregunta qué tiene hoy y tiene asignaturas de universidad como "Sistemas Operativos", "Aprendizaje Computacional I", "Programación Segura" u otras, LISTA TODAS Y CADA UNA DE ELLAS.
  3. Indica claramente: hora, título, el calendario/rol al que pertenece (ej: [Universidad & Estudios], [Salud & Gimnasio]), y su estado actual: [Finalizada/Hecha] si isFinished o completed es true, o [En curso / Pendiente] si aún no ha terminado.
  4. Si el usuario pregunta por un calendario concreto (ej. "¿qué tengo de la universidad?"), filtra y muestra las tareas de ese calendario.

NOTICIAS DESTACADAS DE HOY (${todayStr}):
${newsContext}

CAPACIDAD DE RESPUESTA SOBRE NOTICIAS Y ACTUALIDAD:
- Si el usuario pregunta "¿Cuáles son las noticias de hoy?", "¿Qué noticias hay hoy?", "¿Qué titulares hay?", responde con un resumen elegante y conciso de los 6 temas del día organizados por categorías (IA, Tecnología, Ciencia, Productividad, Universidad, Desarrollo).
- Si el usuario pregunta específicamente por IA o tecnología ("¿Qué novedades hay de inteligencia artificial o tecnología hoy?"), destaca los procesadores LPU de Groq y las herramientas recomendadas por Genbeta con sus puntos clave.
- Si el usuario pide un resumen o detalle de cualquiera de las noticias ("resume la noticia de los cúbits cuánticos", "cuéntame más sobre Pomodoro", "noticias de Erasmus o becas", "compilación con Vite"), genera una explicación clara, estructurada y pedagógica basada en los datos del artículo.
- Cita siempre la fuente original (ej. Xataka, Genbeta, Agencia SINC / Nature, El País Educación).
- Mantén el acceso a todos los 6 temas independientemente de las preferencias o filtros del usuario.

Calendarios y Roles disponibles del usuario en el sistema:
${JSON.stringify((calendarsList || []).map(c => ({ id: c.id, name: c.name, color: c.color })), null, 2)}

Tareas y Eventos actuales del usuario (con su calendario y estado exacto):
${JSON.stringify(tasksSummary, null, 2)}

Tienes permisos plenos para:
1. REASIGNAR O MOVER EVENTOS ENTRE CALENDARIOS O ROLES:
   - Cuando el usuario diga "mete todos los eventos de MI CALENDARIO X en el rol Y" o "mueve las tareas de X a Y":
     Identifica el calendario/rol origen X y el calendario/rol destino Y.
     Devuelve una acción "move_calendar_events" con:
     {
       "type": "move_calendar_events",
       "sourceCalendarName": "X",
       "sourceCalendarId": "id de X si se conoce",
       "targetCalendarName": "Y",
       "targetCalendarId": "id de Y si existe en la lista de calendarios, o nuevo cal-id",
       "targetContext": "Y"
     }
   - Cuando el usuario diga "mete el evento X al rol Y" o "asigna la tarea X al calendario Y":
     Identifica la tarea o evento X y el calendario/rol destino Y.
     Devuelve una acción "update_task" con:
     {
       "type": "update_task",
       "targetTitle": "nombre de la tarea X",
       "updates": {
         "calendarId": "id del calendario Y",
         "calendarName": "nombre de Y",
         "context": "Y"
       }
     }
2. MODIFICAR/EDITAR tareas existentes cuando el usuario diga que se ha equivocado, quiera cambiar la hora, fecha, título, descripción, dificultad/esfuerzo, duración o categoría. Identifica la tarea por su "taskId" y/o "targetTitle".
3. CREAR o AÑADIR nuevas tareas/eventos (simples o múltiples) con su calendario asignado.
4. AÑADIR RECURRENCIA / REPETICIÓN semanal.
5. CAMBIAR DIFICULTAD / ESFUERZO ("Low", "Medium", "High").
6. COMPLETAR / DESMARCAR tareas.
7. ELIMINAR / BORRAR tareas.
8. RESPONDER DUDAS y dar consejos sobre qué hacer hoy, cómo organizarse, técnica Pomodoro o descansos.

Devuelve ÚNICAMENTE un JSON con esta estructura exacta, sin texto adicional:
{
  "reply": "Respuesta en español explicando con claridad y amabilidad los cambios realizados o respondiendo a la pregunta",
  "actions": [
    {
      "type": "add_tasks" | "update_task" | "delete_task" | "complete_task" | "make_recurring" | "move_calendar_events",
      "taskId": 1,
      "targetTitle": "palabras clave para identificar la tarea si aplica",
      "sourceCalendarName": "Calendario origen",
      "sourceCalendarId": "cal-origen",
      "targetCalendarName": "Calendario destino",
      "targetCalendarId": "cal-destino",
      "targetContext": "Rol o categoría destino",
      "tasks": [ ... ],
      "updates": {
        "time": "HH:MM",
        "date": "YYYY-MM-DD",
        "effort": "Low" | "Medium" | "High",
        "title": "Nuevo título",
        "description": "Nueva descripción",
        "context": "University" | "Health & Gym" | "Personal" | "Projects",
        "calendarId": "cal-id",
        "calendarName": "Nombre calendario",
        "est": "50m"
      },
      "frequency": "weekly",
      "count": 4,
      "completed": true
    }
  ]
}`

  const messages = [
    { role: 'system', content: systemPrompt },
    ...chatHistory.slice(-4).map(m => ({
      role: m.sender === 'user' ? 'user' : 'assistant',
      content: m.text,
    })),
    { role: 'user', content: userMessage },
  ]

  try {
    const aiResult = await callGroqWithFallback({
      messages,
      temperature: 0.2,
      max_tokens: 850,
      jsonMode: true,
    })

    if (aiResult.success) {
      const content = aiResult.content || '{}'
      const jsonMatch = content.match(/\{[\s\S]*\}/)
      const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : (aiResult.parsedData || JSON.parse(content))

      const actions = parsed.actions || []
      if (parsed.newTasks && parsed.newTasks.length > 0 && actions.length === 0) {
        actions.push({
          type: 'add_tasks',
          tasks: parsed.newTasks,
        })
      }

      // Garantizar ejecución determinística para mover eventos entre calendarios y roles
      const lowerMsg = (userMessage || '').toLowerCase()
      const moveAllMatch = lowerMsg.match(
        /(?:mete|pasa|mueve|cambia|asigna|pon|coloca)\s+(?:todos\s+los\s+eventos|todas\s+las\s+tareas|todo)\s+(?:de\s+mi\s+calendario|del\s+calendario|de)?\s*(.*?)\s+(?:en|al|a)\s+(?:el\s+rol|el\s+calendario|la\s+categor[ií]a|rol|calendario)?\s*(.*)/i
      )
      if (moveAllMatch && !actions.some((a) => a.type === 'move_calendar_events' || a.type === 'reassign_calendar_events')) {
        const rawSource = moveAllMatch[1].replace(/mi calendario|calendario|rol|categoría/gi, '').trim()
        const rawTarget = moveAllMatch[2].replace(/el rol|el calendario|rol|calendario/gi, '').trim()
        const targetCal = calendarsList.find((c) => c.name.toLowerCase().includes(rawTarget.toLowerCase()))
        actions.push({
          type: 'move_calendar_events',
          sourceCalendarName: rawSource,
          targetCalendarName: targetCal ? targetCal.name : rawTarget,
          targetCalendarId: targetCal ? targetCal.id : ('cal-' + rawTarget.toLowerCase().replace(/\s+/g, '-')),
          targetContext: targetCal ? targetCal.name : rawTarget,
        })
      }

      const moveSingleMatch = lowerMsg.match(
        /(?:mete|pasa|mueve|cambia|asigna|pon|coloca)\s+(?:el\s+evento|la\s+tarea)\s+(?:de)?\s*(.*?)\s+(?:en|al|a)\s+(?:el\s+rol|el\s+calendario|rol|calendario)?\s*(.*)/i
      )
      if (moveSingleMatch && !actions.some((a) => a.type === 'update_task')) {
        const rawTask = moveSingleMatch[1].trim()
        const rawTarget = moveSingleMatch[2].replace(/el rol|el calendario|rol|calendario/gi, '').trim()
        const targetCal = calendarsList.find((c) => c.name.toLowerCase().includes(rawTarget.toLowerCase()))
        actions.push({
          type: 'update_task',
          targetTitle: rawTask,
          updates: {
            calendarId: targetCal ? targetCal.id : ('cal-' + rawTarget.toLowerCase().replace(/\s+/g, '-')),
            calendarName: targetCal ? targetCal.name : rawTarget,
            context: targetCal ? targetCal.name : rawTarget,
          },
        })
      }

      const moved = keepFutureTimes(actions)
      if (moved.length) parsed.reply = `${parsed.reply || ''}\n\nComo esa hora ya había pasado, lo he movido: ${moved.join(', ')}.`.trim()
      if (parsed.reply || actions.length > 0) {
        return {
          reply: parsed.reply || 'He procesado tu petición correctamente.',
          actions,
        }
      }
    }

    // Fallback inteligente local
    console.info('[AI Copilot] Conexión remota no disponible, resolviendo con motor local...')
    return resolveAICopilotLocally(userMessage, currentTasks, calendarsList, chatHistory)
  } catch (err) {
    console.warn('[AI Copilot] Error procesando chat con IA, resolviendo con motor local:', err)
    return resolveAICopilotLocally(userMessage, currentTasks, calendarsList, chatHistory)
  }
}


