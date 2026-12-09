// Servicio de Base de Datos y Autenticacion Persistente en la Nube para StudentHub
// Sincronizado en tiempo real con Firebase Firestore entre todos los dispositivos (Android, iOS, PC y Web)
// Con deduplicación automática, unificación estricta de cuentas por correo y preservación de tareas

import { db } from './firebaseConfig.js'
import { doc, getDoc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore'
import { API_BASE } from './baileysBridge.js'

const ACCOUNTS_DB_KEY = 'studenthub_accounts_database'
const ACTIVE_USER_KEY = 'studenthub_active_user'

export const GUEST_USER = {
  uid: 'guest',
  displayName: 'Invitado',
  email: '',
  plan: 'Free',
  isGuest: true,
  focusStatus: 'Sin sesión',
  location: 'Málaga, ES',
}

// Genera un ID de documento normalizado y seguro para Firestore
export const getAccountDocId = (email) => {
  if (!email) return ''
  const clean = email.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_')
  return `account_${clean}`
}

const fetchWithTimeout = async (url, options = {}, timeoutMs = 6000) => {
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = ac ? setTimeout(() => ac.abort(), timeoutMs) : null
  try {
    return await fetch(url, ac ? { ...options, signal: ac.signal } : options)
  } finally {
    if (timer) clearTimeout(timer)
  }
}

const parseIsoTs = (val) => {
  const t = Date.parse(val || '')
  return Number.isFinite(t) ? t : 0
}

const pickFresherAccount = (renderAcc, firestoreAcc) => {
  if (!renderAcc && !firestoreAcc) return null
  if (!renderAcc) return firestoreAcc
  if (!firestoreAcc) return renderAcc
  const rTs = parseIsoTs(renderAcc.updatedAt)
  const fTs = parseIsoTs(firestoreAcc.updatedAt)
  const primary = fTs > rTs ? firestoreAcc : renderAcc
  const secondary = fTs > rTs ? renderAcc : firestoreAcc
  return {
    ...secondary,
    ...primary,
    displayName: primary.displayName || secondary.displayName,
    password: primary.password || secondary.password,
    hubPrefs: primary.hubPrefs || secondary.hubPrefs || null,
    roles: (Array.isArray(primary.roles) && primary.roles.length ? primary.roles : null) ||
      (Array.isArray(primary.categories) && primary.categories.length ? primary.categories : null) ||
      (Array.isArray(secondary.roles) && secondary.roles.length ? secondary.roles : null) ||
      (Array.isArray(secondary.categories) && secondary.categories.length ? secondary.categories : null),
  }
}

// Obtener todas las cuentas guardadas en la caché local del dispositivo
// Aplica deduplicación y fusión estricta por correo para no tener cuentas duplicadas ni perder tareas
export const getAllAccounts = () => {
  try {
    const raw = localStorage.getItem(ACCOUNTS_DB_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        // Purgar rastro de cuentas demo o de prueba
        const valid = parsed.filter(
          (acc) =>
            acc &&
            acc.email &&
            acc.uid &&
            acc.uid !== 'user-jorge' &&
            acc.uid !== 'guest' &&
            acc.email !== 'jorge.m@focushub.workspace' &&
            acc.email !== 'invitado@studenthub.app'
        )

        // Fusión estricta y deduplicación por correo: una sola cuenta por email
        const accountsByEmail = new Map()

        for (const acc of valid) {
          const emailKey = acc.email.trim().toLowerCase()

          // Recuperar tareas que pudieran estar guardadas en localStorage bajo este uid
          let localUidTasks = []
          try {
            const rawT = localStorage.getItem(`studenthub_tasks_${acc.uid}`)
            if (rawT) {
              const parsedT = JSON.parse(rawT)
              if (Array.isArray(parsedT)) localUidTasks = parsedT
            }
          } catch (e) {}

          if (!accountsByEmail.has(emailKey)) {
            const combinedTasks = [...(acc.tasks || []), ...localUidTasks]
            const taskMap = new Map()
            combinedTasks.forEach((t) => { if (t && t.id) taskMap.set(String(t.id), t) })

            accountsByEmail.set(emailKey, {
              ...acc,
              email: emailKey,
              tasks: Array.from(taskMap.values()),
            })
          } else {
            // Ya existe un registro con este mismo correo: fusionar datos para no perder absolutamente nada
            const existing = accountsByEmail.get(emailKey)

            const combinedTasks = [...(existing.tasks || []), ...(acc.tasks || []), ...localUidTasks]
            const taskMap = new Map()
            combinedTasks.forEach((t) => { if (t && t.id) taskMap.set(String(t.id), t) })

            const combinedCalendars = [...(existing.calendars || []), ...(acc.calendars || [])]
            const calMap = new Map()
            combinedCalendars.forEach((c) => { if (c && c.id) calMap.set(String(c.id), c) })

            const merged = {
              ...existing,
              displayName: existing.displayName || acc.displayName,
              password: existing.password || acc.password,
              tasks: Array.from(taskMap.values()),
              calendars: Array.from(calMap.values()),
              updatedAt: new Date().toISOString(),
            }
            accountsByEmail.set(emailKey, merged)
          }
        }

        const cleanList = Array.from(accountsByEmail.values())
        if (cleanList.length !== parsed.length) {
          localStorage.setItem(ACCOUNTS_DB_KEY, JSON.stringify(cleanList))
        }
        return cleanList
      }
    }
  } catch (e) {
    console.warn('Error leyendo base de datos de cuentas local:', e)
  }
  return []
}

// Guardar lista de cuentas en la caché local
const saveAllAccounts = (accounts) => {
  try {
    localStorage.setItem(ACCOUNTS_DB_KEY, JSON.stringify(accounts))
  } catch (e) {
    console.warn('Error guardando en caché local:', e)
  }
}

// Comprobar si el usuario actual está en modo invitado o sin sesión iniciada
export const isGuestUser = (user) => {
  if (!user) return true
  if (user.uid === 'guest' || user.isGuest === true || !user.email) return true
  try {
    const isAuth = localStorage.getItem('studenthub_is_authenticated')
    return isAuth !== 'true'
  } catch (e) {
    return true
  }
}

// Obtener usuario actualmente activo (por defecto Invitado a menos que haya login explícito)
export const getCurrentUser = () => {
  try {
    const isAuth = localStorage.getItem('studenthub_is_authenticated')
    if (isAuth !== 'true') {
      return GUEST_USER
    }
    const raw = localStorage.getItem(ACTIVE_USER_KEY)
    if (raw) {
      const user = JSON.parse(raw)
      if (
        user &&
        user.uid &&
        user.uid !== 'guest' &&
        user.uid !== 'user-jorge' &&
        !user.isGuest &&
        user.email &&
        user.email !== 'jorge.m@focushub.workspace'
      ) {
        // Asegurarse de retornar la versión canónica y fusionada si existe en getAllAccounts()
        const accounts = getAllAccounts()
        const canonical = accounts.find((a) => a.email && a.email.toLowerCase() === user.email.toLowerCase())
        if (canonical) {
          return canonical
        }
        return user
      }
    }
  } catch (e) {
    console.warn('Error leyendo usuario activo:', e)
  }
  localStorage.setItem('studenthub_is_authenticated', 'false')
  return GUEST_USER
}

// Establecer usuario activo y emitir evento
export const setActiveUser = (user) => {
  localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(user))
  window.dispatchEvent(new Event('studenthub_auth_changed'))
  return user
}

// Iniciar sesión con email y contraseña consultando Render + Firestore en paralelo
export const loginUser = async (email, password) => {
  const trimmedEmail = (email || '').trim().toLowerCase()
  if (!trimmedEmail) {
    throw new Error('Por favor, introduce tu correo electrónico')
  }

  const docId = getAccountDocId(trimmedEmail)
  let renderAcc = null
  let firestoreAcc = null
  let renderUnauthorized = false

  const [renderRes, firestoreRes] = await Promise.allSettled([
    fetchWithTimeout(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: trimmedEmail, password }),
    }, 6000),
    db ? getDoc(doc(db, 'shared_calendars', docId)) : Promise.resolve(null),
  ])

  if (renderRes.status === 'fulfilled' && renderRes.value) {
    if (renderRes.value.ok) {
      try {
        const data = await renderRes.value.json()
        if (data?.user) renderAcc = data.user
      } catch (e) {}
    } else if (renderRes.value.status === 401) {
      renderUnauthorized = true
    }
  }

  if (firestoreRes.status === 'fulfilled' && firestoreRes.value?.exists?.()) {
    firestoreAcc = firestoreRes.value.data()
  }

  if (renderUnauthorized && (!firestoreAcc || !firestoreAcc.password || firestoreAcc.password !== password)) {
    throw new Error('Contraseña incorrecta. Por favor, revisa las mayúsculas y minúsculas.')
  }

  const cloudAccount = pickFresherAccount(renderAcc, firestoreAcc)

  // Buscar en la caché local del dispositivo
  const localAccounts = getAllAccounts()
  const localAccount = localAccounts.find((a) => a.email && a.email.toLowerCase() === trimmedEmail)

  if (!cloudAccount && !localAccount) {
    throw new Error(
      'No existe ninguna cuenta registrada con ese correo electrónico. Si la creaste en otro dispositivo, comprueba que el correo esté bien escrito o pulsa en Crear cuenta.'
    )
  }

  // Validar contraseña antes de fusionar o exponer datos
  const expectedPass = cloudAccount?.password || localAccount?.password
  if (expectedPass && password !== expectedPass) {
    throw new Error('Contraseña incorrecta. Por favor, revisa las mayúsculas y minúsculas.')
  }

  // Elegir la copia canónica más reciente; si la nube es más reciente o igual, respetar borrados hechos en otro dispositivo
  const cloudTs = parseIsoTs(cloudAccount?.updatedAt)
  const localTs = parseIsoTs(localAccount?.updatedAt)
  const localIsNewer = !!localAccount && (!cloudAccount || localTs > cloudTs)
  const baseAccount = localIsNewer ? localAccount : (cloudAccount || localAccount)

  let mergedCals = []
  if (localIsNewer && Array.isArray(localAccount.calendars) && localAccount.calendars.length > 0) {
    mergedCals = localAccount.calendars
  } else if (cloudAccount?.calendars && Array.isArray(cloudAccount.calendars) && cloudAccount.calendars.length > 0) {
    mergedCals = cloudAccount.calendars
  } else if (localAccount?.calendars && Array.isArray(localAccount.calendars) && localAccount.calendars.length > 0) {
    mergedCals = localAccount.calendars
  } else {
    mergedCals = DEFAULT_USER_CALENDARS
  }

  let mergedTasks = []
  if (localIsNewer && Array.isArray(localAccount.tasks)) {
    mergedTasks = localAccount.tasks
  } else if (cloudAccount?.tasks && Array.isArray(cloudAccount.tasks)) {
    mergedTasks = cloudAccount.tasks
  } else if (localAccount?.tasks && Array.isArray(localAccount.tasks)) {
    mergedTasks = localAccount.tasks
  }

  let mergedRoles = null
  if (localIsNewer && Array.isArray(localAccount.roles) && localAccount.roles.length > 0) {
    mergedRoles = localAccount.roles
  } else if (cloudAccount?.roles && Array.isArray(cloudAccount.roles) && cloudAccount.roles.length > 0) {
    mergedRoles = cloudAccount.roles
  } else if (cloudAccount?.categories && Array.isArray(cloudAccount.categories) && cloudAccount.categories.length > 0) {
    mergedRoles = cloudAccount.categories
  } else if (localAccount?.roles && Array.isArray(localAccount.roles) && localAccount.roles.length > 0) {
    mergedRoles = localAccount.roles
  } else if (localAccount?.categories && Array.isArray(localAccount.categories) && localAccount.categories.length > 0) {
    mergedRoles = localAccount.categories
  }

  const mergedUser = {
    ...baseAccount,
    email: trimmedEmail,
    displayName: (localIsNewer ? localAccount?.displayName : cloudAccount?.displayName) || localAccount?.displayName || cloudAccount?.displayName || trimmedEmail.split('@')[0],
    password: expectedPass || password,
    tasks: mergedTasks,
    calendars: mergedCals,
    ...(mergedRoles ? { roles: mergedRoles, categories: mergedRoles } : {}),
    updatedAt: new Date().toISOString(),
  }

  // Reconciliar nube en segundo plano
  try {
    if (db) {
      setDoc(doc(db, 'shared_calendars', docId), mergedUser, { merge: true }).catch(() => {})
    }
    fetchWithTimeout(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mergedUser),
    }, 6000).catch(() => {})
  } catch (e) {}

  // Guardar en la caché local del dispositivo (asegurando una sola cuenta por email)
  const updatedAccounts = getAllAccounts().filter((a) => a.email && a.email.toLowerCase() !== trimmedEmail)
  updatedAccounts.push(mergedUser)
  saveAllAccounts(updatedAccounts)

  // Aislamiento de sesión: escribir tareas, calendarios y roles de esta cuenta sin heredar los de otra previa
  try {
    localStorage.setItem('app_global_tasks', JSON.stringify(mergedUser.tasks || []))
    localStorage.setItem(`studenthub_tasks_${mergedUser.uid}`, JSON.stringify(mergedUser.tasks || []))
    window.dispatchEvent(new CustomEvent('global_tasks_updated', { detail: mergedUser.tasks || [] }))
  } catch (e) {}
  try {
    localStorage.setItem(`studenthub_calendars_${mergedUser.uid}`, JSON.stringify(mergedUser.calendars || DEFAULT_USER_CALENDARS))
  } catch (e) {}
  try {
    if (mergedRoles && mergedRoles.length > 0) {
      localStorage.setItem('app_shared_roles', JSON.stringify(mergedRoles))
      window.dispatchEvent(new CustomEvent('shared_roles_updated', { detail: mergedRoles }))
    } else {
      localStorage.removeItem('app_shared_roles')
    }
  } catch (e) {}

  localStorage.setItem('studenthub_is_authenticated', 'true')
  setActiveUser(mergedUser)
  return mergedUser
}

// Enviar correo de bienvenida con enlace a la web de descarga
export const sendWelcomeEmail = async (user) => {
  if (!user || !user.email) return null
  const downloadUrl = 'https://apphub-download.vercel.app'

  const emailPayload = {
    id: 'mail-' + Date.now(),
    to: user.email,
    name: user.displayName || user.email.split('@')[0],
    subject: '¡Bienvenido a StudentHub! Enlace de descarga oficial',
    timestamp: new Date().toISOString(),
    downloadUrl,
    content: `Hola ${user.displayName || 'Usuario'},\n\n¡Gracias por crear tu cuenta en StudentHub!\n\nPuedes descargar la aplicación oficial para todos tus dispositivos (Android, iOS y PC) desde nuestra web:\n${downloadUrl}\n\n¡Que disfrutes al máximo de tu nuevo espacio de productividad!\n\nEl equipo de StudentHub`,
  }

  try {
    const raw = localStorage.getItem('apphub_welcome_emails') || '[]'
    const list = JSON.parse(raw)
    list.unshift(emailPayload)
    localStorage.setItem('apphub_welcome_emails', JSON.stringify(list))
  } catch (e) {}

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('apphub_welcome_email_sent', { detail: emailPayload }))
  }

  try {
    fetchWithTimeout(`${API_BASE}/api/send-welcome-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(emailPayload),
    }, 5000).catch(() => {})
  } catch (e) {}

  return emailPayload
}

// Registrar nueva cuenta de usuario en Firestore + Render Cloud y caché local
export const registerUser = async (email, password, displayName = '') => {
  const trimmedEmail = (email || '').trim().toLowerCase()
  if (!trimmedEmail) {
    throw new Error('Por favor, introduce un correo electrónico válido')
  }

  const docId = getAccountDocId(trimmedEmail)

  const [renderRes, firestoreRes] = await Promise.allSettled([
    fetchWithTimeout(`${API_BASE}/api/user/data?email=${encodeURIComponent(trimmedEmail)}`, {}, 6000),
    db ? getDoc(doc(db, 'shared_calendars', docId)) : Promise.resolve(null),
  ])

  let renderAcc = null
  if (renderRes.status === 'fulfilled' && renderRes.value?.ok) {
    try {
      const data = await renderRes.value.json()
      if (data?.user) renderAcc = data.user
    } catch (e) {}
  }
  const firestoreAcc = firestoreRes.status === 'fulfilled' && firestoreRes.value?.exists?.() ? firestoreRes.value.data() : null
  const existingCloud = pickFresherAccount(renderAcc, firestoreAcc)

  const accounts = getAllAccounts()
  const existingLocal = accounts.find((a) => a.email && a.email.toLowerCase() === trimmedEmail)
  const existing = existingCloud || existingLocal

  if (existing) {
    if (existing.password && existing.password !== password) {
      throw new Error('Ya existe una cuenta registrada con ese correo. Inicia sesión con tu contraseña.')
    }
    return loginUser(trimmedEmail, password || existing.password)
  }

  // Si es una cuenta 100% nueva:
  const defaultCalendars = [
    {
      id: 'cal-default',
      name: 'Personal & General',
      color: '#3b82f6',
      dot: 'bg-blue-500',
      sharedFrom: [],
      isDefault: true,
      syncUrl: '',
    },
    {
      id: 'cal-university',
      name: 'Universidad & Estudios',
      color: '#8b5cf6',
      dot: 'bg-purple-500',
      sharedFrom: [],
      syncUrl: '',
    },
    {
      id: 'cal-health',
      name: 'Salud & Deporte',
      color: '#10b981',
      dot: 'bg-emerald-500',
      sharedFrom: [],
      syncUrl: '',
    },
    {
      id: 'cal-work',
      name: 'Trabajo & Proyectos',
      color: '#f59e0b',
      dot: 'bg-amber-500',
      sharedFrom: [],
      syncUrl: '',
    },
  ]

  const newUser = {
    uid: 'user-' + Date.now(),
    displayName: displayName.trim() || trimmedEmail.split('@')[0],
    email: trimmedEmail,
    password: password || '123456',
    plan: 'Pro',
    focusStatus: 'Deep Work Block',
    location: 'Málaga, ES',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    calendars: defaultCalendars,
    tasks: [],
  }

  // Guardar en Render + Firestore y esperar confirmación antes de continuar
  await Promise.allSettled([
    fetchWithTimeout(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newUser),
    }, 6000),
    db ? setDoc(doc(db, 'shared_calendars', docId), newUser) : Promise.resolve(),
  ])

  // Guardar en la caché local y aislar espacios de la nueva cuenta
  const cleanList = accounts.filter((a) => a.email && a.email.toLowerCase() !== trimmedEmail)
  cleanList.push(newUser)
  saveAllAccounts(cleanList)

  try {
    localStorage.setItem('app_global_tasks', JSON.stringify([]))
    localStorage.setItem(`studenthub_tasks_${newUser.uid}`, JSON.stringify([]))
    localStorage.setItem(`studenthub_calendars_${newUser.uid}`, JSON.stringify(defaultCalendars))
    localStorage.removeItem('app_shared_roles')
  } catch (e) {}

  localStorage.setItem('studenthub_is_authenticated', 'true')
  setActiveUser(newUser)

  sendWelcomeEmail(newUser).catch(() => {})

  return newUser
}

const randomSixDigitCode = () => {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1)
    crypto.getRandomValues(arr)
    return String(100000 + (arr[0] % 900000))
  }
  return String(Math.floor(100000 + Math.random() * 900000))
}

// Solicitar código de 6 dígitos para recuperar una cuenta por correo
export const requestPasswordReset = async (email) => {
  const trimmedEmail = (email || '').trim().toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
    throw new Error('Escribe un correo válido')
  }
  const docId = getAccountDocId(trimmedEmail)

  try {
    const res = await fetchWithTimeout(`${API_BASE}/api/auth/request-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: trimmedEmail }),
    }, 6000)
    const ct = res.headers.get('content-type') || ''
    if (ct.includes('application/json')) {
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.success) {
        return { delivery: data.delivery || 'fallback', previewCode: data.previewCode || null }
      }
      if (res.status === 400) {
        throw new Error(data.error || 'No se pudo generar el código')
      }
    }
  } catch (e) {
    if (e.message && !/abort|network|fetch/i.test(e.message) && /No se pudo generar/.test(e.message)) throw e
  }

  // Respaldo vía Firestore + caché local
  let target = null
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'shared_calendars', docId))
      if (snap.exists()) target = snap.data()
    } catch (e) {}
  }
  if (!target) {
    const accounts = getAllAccounts()
    target = accounts.find((a) => a.email && a.email.toLowerCase() === trimmedEmail) || null
  }
  if (!target) {
    throw new Error('No existe ninguna cuenta registrada con ese correo electrónico.')
  }

  const code = randomSixDigitCode()
  const pending = { code, expiresAt: Date.now() + 15 * 60 * 1000, attempts: 0 }
  try { localStorage.setItem(`studenthub_reset_${docId}`, JSON.stringify(pending)) } catch (e) {}
  if (db) {
    await setDoc(doc(db, 'shared_calendars', docId), { recoveryPending: pending }, { merge: true }).catch(() => {})
  }
  return { delivery: 'fallback', previewCode: code }
}

// Verificar código de recuperación, cambiar la contraseña e iniciar sesión
export const confirmPasswordReset = async (email, code, newPassword) => {
  const trimmedEmail = (email || '').trim().toLowerCase()
  const cleanCode = String(code || '').trim()
  if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) throw new Error('Escribe un correo válido')
  if (!/^\d{6}$/.test(cleanCode)) throw new Error('Introduce el código de 6 dígitos')
  if (!newPassword || String(newPassword).length < 6) {
    throw new Error('La nueva contraseña debe tener al menos 6 caracteres')
  }

  const docId = getAccountDocId(trimmedEmail)
  let handledByServer = false

  try {
    const res = await fetchWithTimeout(`${API_BASE}/api/auth/confirm-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: trimmedEmail, code: cleanCode, newPassword }),
    }, 6000)
    const ct = res.headers.get('content-type') || ''
    if (ct.includes('application/json')) {
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.success) {
        handledByServer = true
      } else if (res.status === 400 || res.status === 429) {
        throw new Error(data.error || 'No se pudo verificar el código')
      }
    }
  } catch (e) {
    if (e.message && /Código|caducado|Demasiados|Revisa/.test(e.message)) throw e
  }

  if (!handledByServer) {
    let cloudData = null
    if (db) {
      try {
        const snap = await getDoc(doc(db, 'shared_calendars', docId))
        if (snap.exists()) cloudData = snap.data()
      } catch (e) {}
    }
    let localPending = null
    try { localPending = JSON.parse(localStorage.getItem(`studenthub_reset_${docId}`) || 'null') } catch (e) {}
    const entry = cloudData?.recoveryPending || localPending
    if (!entry || !entry.code || Date.now() > Number(entry.expiresAt || 0)) {
      try { localStorage.removeItem(`studenthub_reset_${docId}`) } catch (e) {}
      throw new Error('El código ha caducado o no es válido. Pide uno nuevo.')
    }
    if ((entry.attempts || 0) >= 5) {
      throw new Error('Demasiados intentos. Solicita un código nuevo.')
    }
    if (cleanCode !== String(entry.code)) {
      const nextEntry = { ...entry, attempts: (entry.attempts || 0) + 1 }
      try { localStorage.setItem(`studenthub_reset_${docId}`, JSON.stringify(nextEntry)) } catch (e) {}
      if (db) setDoc(doc(db, 'shared_calendars', docId), { recoveryPending: nextEntry }, { merge: true }).catch(() => {})
      throw new Error('Código incorrecto. Compruébalo e inténtalo de nuevo.')
    }

    const updatedFields = { password: String(newPassword), recoveryPending: null, updatedAt: new Date().toISOString() }
    await Promise.allSettled([
      db ? setDoc(doc(db, 'shared_calendars', docId), updatedFields, { merge: true }) : Promise.resolve(),
      fetchWithTimeout(`${API_BASE}/api/user/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password: String(newPassword) }),
      }, 6000),
    ])
  }

  try { localStorage.removeItem(`studenthub_reset_${docId}`) } catch (e) {}
  const accounts = getAllAccounts()
  const idx = accounts.findIndex((a) => a.email && a.email.toLowerCase() === trimmedEmail)
  if (idx >= 0) {
    accounts[idx].password = String(newPassword)
    accounts[idx].updatedAt = new Date().toISOString()
    saveAllAccounts(accounts)
  }

  return loginUser(trimmedEmail, String(newPassword))
}

// Cambiar de cuenta activa con 1 click
export const switchAccount = (uid) => {
  if (uid === 'guest') {
    return logoutUser()
  }
  const accounts = getAllAccounts()
  const target = accounts.find((a) => a.uid === uid)
  if (target) {
    localStorage.setItem('studenthub_is_authenticated', 'true')
    // Restaurar tareas en app_global_tasks
    if (target.tasks && Array.isArray(target.tasks)) {
      try {
        localStorage.setItem('app_global_tasks', JSON.stringify(target.tasks))
        localStorage.setItem(`studenthub_tasks_${target.uid}`, JSON.stringify(target.tasks))
        window.dispatchEvent(new CustomEvent('global_tasks_updated', { detail: target.tasks }))
      } catch (e) {}
    }
    return setActiveUser(target)
  }
  return logoutUser()
}

// Eliminar una cuenta guardada en el dispositivo y en la nube
export const deleteAccount = async (uid) => {
  const current = getCurrentUser()
  let accounts = getAllAccounts()
  const target = accounts.find((a) => a.uid === uid) || (current?.uid === uid ? current : null)
  accounts = accounts.filter((a) => a.uid !== uid && (!target?.email || a.email?.toLowerCase() !== target.email.toLowerCase()))
  saveAllAccounts(accounts)

  try {
    localStorage.removeItem(`studenthub_tasks_${uid}`)
    localStorage.removeItem(`studenthub_calendars_${uid}`)
    localStorage.removeItem(`hub_prefs_${uid}`)
  } catch (e) {}

  const targetEmail = target?.email
  if (targetEmail) {
    const docId = getAccountDocId(targetEmail)
    await Promise.allSettled([
      db ? deleteDoc(doc(db, 'shared_calendars', docId)) : Promise.resolve(),
      fetchWithTimeout(`${API_BASE}/api/auth/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail }),
      }, 6000),
    ])
  }

  if (current.uid === uid) {
    await logoutUser()
  } else {
    window.dispatchEvent(new Event('studenthub_auth_changed'))
  }
}

// Actualizar datos del perfil activo en local y en la nube
export const updateUserProfileData = async (data) => {
  const current = getCurrentUser()
  const accounts = getAllAccounts()
  const index = accounts.findIndex((a) => a.uid === current.uid || (current.email && a.email?.toLowerCase() === current.email.toLowerCase()))

  const updated = { ...current, ...data, updatedAt: new Date().toISOString() }

  if (index >= 0) {
    accounts[index] = updated
  } else if (!isGuestUser(current)) {
    accounts.push(updated)
  }
  saveAllAccounts(accounts)

  setActiveUser(updated)

  // Sincronizar en Firestore y Render Cloud
  if (current.email) {
    const docId = getAccountDocId(current.email)
    await Promise.allSettled([
      db ? setDoc(doc(db, 'shared_calendars', docId), updated, { merge: true }) : Promise.resolve(),
      fetchWithTimeout(`${API_BASE}/api/user/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: current.email,
          uid: updated.uid,
          displayName: updated.displayName,
        }),
      }, 6000),
    ])
  }

  return updated
}

// Cerrar sesión
export const logoutUser = async () => {
  localStorage.setItem('studenthub_is_authenticated', 'false')
  localStorage.removeItem('app_global_tasks')
  localStorage.removeItem('app_shared_roles')
  return setActiveUser(GUEST_USER)
}

// Obtener tareas del usuario actual
export const getUserTasks = (user = getCurrentUser()) => {
  try {
    if (isGuestUser(user)) {
      const rawGuest = localStorage.getItem('studenthub_guest_tasks')
      if (rawGuest !== null) {
        const parsed = JSON.parse(rawGuest)
        if (Array.isArray(parsed)) return parsed
      }
      return []
    }
    const accounts = getAllAccounts()
    const found = accounts.find((a) => a.uid === user.uid)
    if (found && Array.isArray(found.tasks) && found.tasks.length > 0) {
      return found.tasks
    }
    const rawLocal = localStorage.getItem(`studenthub_tasks_${user.uid}`)
    if (rawLocal !== null) {
      const parsed = JSON.parse(rawLocal)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
    // Fallback a app_global_tasks
    const rawGlobal = localStorage.getItem('app_global_tasks')
    if (rawGlobal !== null) {
      const parsed = JSON.parse(rawGlobal)
      if (Array.isArray(parsed)) return parsed
    }
  } catch (e) {
    console.warn('Error leyendo tareas de usuario:', e)
  }
  return []
}

// Guardar tareas en la partición del usuario
export const saveUserTasks = (tasks, user = getCurrentUser()) => {
  try {
    if (isGuestUser(user)) {
      localStorage.setItem('studenthub_guest_tasks', JSON.stringify(tasks))
      return
    }
    localStorage.setItem(`studenthub_tasks_${user.uid}`, JSON.stringify(tasks))
    const accounts = getAllAccounts()
    const idx = accounts.findIndex((a) => a.uid === user.uid)
    if (idx >= 0) {
      accounts[idx].tasks = tasks
      saveAllAccounts(accounts)
    }
  } catch (e) {
    console.warn('Error guardando tareas de usuario:', e)
  }
}

// Calendarios por defecto del sistema
export const DEFAULT_USER_CALENDARS = [
  {
    id: 'cal-default',
    name: 'Personal & General',
    color: '#3b82f6',
    dot: 'bg-blue-500',
    sharedFrom: [],
    isDefault: true,
    syncUrl: '',
  },
  {
    id: 'cal-university',
    name: 'Universidad & Estudios',
    color: '#8b5cf6',
    dot: 'bg-purple-500',
    sharedFrom: [],
    syncUrl: '',
  },
  {
    id: 'cal-health',
    name: 'Salud & Deporte',
    color: '#10b981',
    dot: 'bg-emerald-500',
    sharedFrom: [],
    syncUrl: '',
  },
  {
    id: 'cal-work',
    name: 'Trabajo & Proyectos',
    color: '#f59e0b',
    dot: 'bg-amber-500',
    sharedFrom: [],
    syncUrl: '',
  },
]

// Obtener calendarios del usuario actual
export const getUserCalendars = (user = getCurrentUser()) => {
  try {
    if (isGuestUser(user)) {
      const rawGuest = localStorage.getItem('studenthub_guest_calendars')
      if (rawGuest !== null) {
        const parsed = JSON.parse(rawGuest)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
      return DEFAULT_USER_CALENDARS
    }

    // 1. Prioridad: datos sincronizados en caché de usuario desde la nube
    const rawLocal = localStorage.getItem(`studenthub_calendars_${user.uid}`)
    if (rawLocal !== null) {
      const parsed = JSON.parse(rawLocal)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }

    // 2. Registro local de cuentas
    const accounts = getAllAccounts()
    const found = accounts.find((a) => a.uid === user.uid)
    if (found && Array.isArray(found.calendars) && found.calendars.length > 0) {
      return found.calendars
    }
  } catch (e) {
    console.warn('Error leyendo calendarios de usuario:', e)
  }
  return DEFAULT_USER_CALENDARS
}

// Guardar calendarios de forma aislada por usuario
export const saveUserCalendars = (calendars, user = getCurrentUser()) => {
  try {
    if (isGuestUser(user)) {
      localStorage.setItem('studenthub_guest_calendars', JSON.stringify(calendars))
      return
    }
    localStorage.setItem(`studenthub_calendars_${user.uid}`, JSON.stringify(calendars))
    const accounts = getAllAccounts()
    const idx = accounts.findIndex((a) => a.uid === user.uid)
    if (idx >= 0) {
      accounts[idx].calendars = calendars
      saveAllAccounts(accounts)
    }
  } catch (e) {
    console.warn('Error guardando calendarios de usuario:', e)
  }
}

// Sincronizar tareas del usuario activo con la nube (Server Cloud + Firestore)
export const syncTasksToCloud = async (tasks) => {
  try {
    const current = getCurrentUser()
    if (!current || isGuestUser(current) || !current.email) return

    // 1. Guardar en caché local
    const accounts = getAllAccounts()
    const idx = accounts.findIndex((a) => a.uid === current.uid)
    if (idx >= 0) {
      accounts[idx].tasks = tasks
      saveAllAccounts(accounts)
    }

    // 2. Sincronizar con el Server Cloud de AppHub (tiempo real multidispositivo inmune a cuotas)
    fetchWithTimeout(`${API_BASE}/api/user/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: current.email,
        tasks,
        replaceTasks: true,
      }),
    }, 6000).catch(() => {})

    // 3. Respaldo secundario en Firestore en la nube
    if (db) {
      const docId = getAccountDocId(current.email)
      setDoc(
        doc(db, 'shared_calendars', docId),
        { tasks, updatedAt: new Date().toISOString() },
        { merge: true }
      ).catch(() => {})
    }
  } catch (e) {
    console.warn('Error sincronizando tareas en la nube:', e)
  }
}

// Sincronizar calendarios del usuario activo con la nube (Server Cloud + Firestore)
export const syncCalendarsToCloud = async (calendars) => {
  try {
    const current = getCurrentUser()
    if (!current || isGuestUser(current) || !current.email) return

    // 1. Guardar en caché local
    const accounts = getAllAccounts()
    const idx = accounts.findIndex((a) => a.uid === current.uid)
    if (idx >= 0) {
      accounts[idx].calendars = calendars
      saveAllAccounts(accounts)
    }

    // 2. Sincronizar con el Server Cloud de AppHub
    fetch(`${API_BASE}/api/user/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: current.email,
        calendars,
      }),
    }).catch(() => {})

    // 3. Respaldo secundario en Firestore
    if (db) {
      const docId = getAccountDocId(current.email)
      setDoc(
        doc(db, 'shared_calendars', docId),
        { calendars, updatedAt: new Date().toISOString() },
        { merge: true }
      ).catch(() => {})
    }
  } catch (e) {
    console.warn('Error sincronizando calendarios en la nube:', e)
  }
}

// Sincronizar roles y clasificaciones personalizadas del usuario activo con la nube
export const syncRolesToCloud = async (roles) => {
  try {
    const current = getCurrentUser()
    if (!current || isGuestUser(current) || !current.email) return

    // 1. Guardar en caché local
    const accounts = getAllAccounts()
    const idx = accounts.findIndex((a) => a.uid === current.uid)
    if (idx >= 0) {
      accounts[idx].roles = roles
      accounts[idx].categories = roles
      saveAllAccounts(accounts)
    }

    // 2. Sincronizar con el Server Cloud de AppHub
    fetch(`${API_BASE}/api/user/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: current.email,
        roles,
        categories: roles,
      }),
    }).catch(() => {})

    // 3. Respaldo secundario en Firestore
    if (db) {
      const docId = getAccountDocId(current.email)
      setDoc(
        doc(db, 'shared_calendars', docId),
        { roles, categories: roles, updatedAt: new Date().toISOString() },
        { merge: true }
      ).catch(() => {})
    }
  } catch (e) {
    console.warn('Error sincronizando roles en la nube:', e)
  }
}

// Cargar datos remotos del usuario activo desde la nube (Render + Firestore en paralelo)
export const loadUserDataFromCloud = async () => {
  try {
    const current = getCurrentUser()
    if (!current || isGuestUser(current) || !current.email) return null

    const docId = getAccountDocId(current.email)
    const [renderRes, firestoreRes] = await Promise.allSettled([
      fetchWithTimeout(`${API_BASE}/api/user/data?email=${encodeURIComponent(current.email)}`, {}, 6000),
      db ? getDoc(doc(db, 'shared_calendars', docId)) : Promise.resolve(null),
    ])

    let renderAcc = null
    if (renderRes.status === 'fulfilled' && renderRes.value?.ok) {
      try {
        const result = await renderRes.value.json()
        if (result?.user) renderAcc = result.user
      } catch (e) {}
    }
    const firestoreAcc = firestoreRes.status === 'fulfilled' && firestoreRes.value?.exists?.() ? firestoreRes.value.data() : null
    const cloudData = pickFresherAccount(renderAcc, firestoreAcc)

    if (cloudData) {
      if (cloudData.tasks && Array.isArray(cloudData.tasks)) {
        localStorage.setItem('app_global_tasks', JSON.stringify(cloudData.tasks))
        localStorage.setItem(`studenthub_tasks_${current.uid}`, JSON.stringify(cloudData.tasks))
      }
      if (cloudData.calendars && Array.isArray(cloudData.calendars) && cloudData.calendars.length > 0) {
        localStorage.setItem(`studenthub_calendars_${current.uid}`, JSON.stringify(cloudData.calendars))
        const accounts = getAllAccounts()
        const idx = accounts.findIndex((a) => a.uid === current.uid)
        if (idx >= 0) {
          accounts[idx].calendars = cloudData.calendars
          saveAllAccounts(accounts)
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('studenthub_calendars_updated', { detail: cloudData.calendars }))
        }
      }
      const loadedRoles = cloudData.roles || cloudData.categories
      if (loadedRoles && Array.isArray(loadedRoles) && loadedRoles.length > 0) {
        localStorage.setItem('app_shared_roles', JSON.stringify(loadedRoles))
        const accounts = getAllAccounts()
        const idx = accounts.findIndex((a) => a.uid === current.uid)
        if (idx >= 0) {
          accounts[idx].roles = loadedRoles
          accounts[idx].categories = loadedRoles
          saveAllAccounts(accounts)
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('shared_roles_updated', { detail: loadedRoles }))
        }
      }
      return {
        tasks: cloudData.tasks || null,
        calendars: cloudData.calendars || null,
        roles: loadedRoles || null,
        hubPrefs: cloudData.hubPrefs || null,
      }
    }

    // Fallback local
    const accounts = getAllAccounts()
    const found = accounts.find((a) => a.uid === current.uid)
    if (found) {
      return {
        tasks: found.tasks || null,
        calendars: found.calendars || null,
        roles: found.roles || found.categories || null,
        hubPrefs: found.hubPrefs || null,
      }
    }
  } catch (e) {
    console.warn('Error cargando datos de usuario desde la nube:', e)
  }
  return null
}

// Suscripción en tiempo real a cambios en cualquier dispositivo (Web <-> Móvil <-> Desktop)
export const subscribeToUserCloudData = (user, onUpdate) => {
  if (!user || isGuestUser(user) || !user.email) return () => {}

  let unsubFirestore = () => {}
  let eventSource = null
  let isClosed = false

  // 1. Canal Server-Sent Events en tiempo real (<50ms multidispositivo)
  try {
    if (typeof window !== 'undefined' && typeof window.EventSource !== 'undefined') {
      const sseUrl = `${API_BASE}/api/user/stream?email=${encodeURIComponent(user.email)}`
      eventSource = new EventSource(sseUrl)
      eventSource.onmessage = (event) => {
        if (isClosed) return
        try {
          const data = JSON.parse(event.data)
          if (data?.type === 'user_cloud_sync' && data.user) {
            const cloudUser = data.user
            let hasChanged = false
            if (cloudUser.tasks && Array.isArray(cloudUser.tasks)) {
              const currentTasksJson = localStorage.getItem('app_global_tasks') || ''
              const incomingTasksJson = JSON.stringify(cloudUser.tasks)
              if (currentTasksJson !== incomingTasksJson) {
                hasChanged = true
                localStorage.setItem('app_global_tasks', incomingTasksJson)
                localStorage.setItem(`studenthub_tasks_${user.uid}`, incomingTasksJson)
              }
            }
            if (cloudUser.calendars && Array.isArray(cloudUser.calendars) && cloudUser.calendars.length > 0) {
              const currentCalJson = localStorage.getItem(`studenthub_calendars_${user.uid}`) || ''
              const incomingCalJson = JSON.stringify(cloudUser.calendars)
              if (currentCalJson !== incomingCalJson) {
                hasChanged = true
                localStorage.setItem(`studenthub_calendars_${user.uid}`, incomingCalJson)
                const accounts = getAllAccounts()
                const idx = accounts.findIndex((a) => a.uid === user.uid)
                if (idx >= 0) {
                  accounts[idx].calendars = cloudUser.calendars
                  saveAllAccounts(accounts)
                }
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('studenthub_calendars_updated', { detail: cloudUser.calendars }))
                }
              }
            }
            const incomingRoles = cloudUser.roles || cloudUser.categories
            if (incomingRoles && Array.isArray(incomingRoles) && incomingRoles.length > 0) {
              const currentRolesJson = localStorage.getItem('app_shared_roles') || ''
              const incomingRolesJson = JSON.stringify(incomingRoles)
              if (currentRolesJson !== incomingRolesJson) {
                hasChanged = true
                localStorage.setItem('app_shared_roles', incomingRolesJson)
                const accounts = getAllAccounts()
                const idx = accounts.findIndex((a) => a.uid === user.uid)
                if (idx >= 0) {
                  accounts[idx].roles = incomingRoles
                  accounts[idx].categories = incomingRoles
                  saveAllAccounts(accounts)
                }
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('shared_roles_updated', { detail: incomingRoles }))
                }
              }
            }
            if (hasChanged && typeof onUpdate === 'function') {
              onUpdate({
                tasks: cloudUser.tasks || null,
                calendars: cloudUser.calendars || null,
                roles: incomingRoles || null,
              })
            }
          }
        } catch (e) {}
      }
    }
  } catch (e) {}

  // 2. Respaldo secundario en Firestore onSnapshot
  try {
    if (db) {
      const docId = getAccountDocId(user.email)
      unsubFirestore = onSnapshot(
        doc(db, 'shared_calendars', docId),
        (snap) => {
          if (isClosed) return
          if (snap.exists()) {
            const cloudData = snap.data() || {}
            let hasChanged = false
            if (cloudData.tasks && Array.isArray(cloudData.tasks)) {
              const currentTasksJson = localStorage.getItem('app_global_tasks') || ''
              const incomingTasksJson = JSON.stringify(cloudData.tasks)
              if (currentTasksJson !== incomingTasksJson) {
                hasChanged = true
                localStorage.setItem('app_global_tasks', incomingTasksJson)
                localStorage.setItem(`studenthub_tasks_${user.uid}`, incomingTasksJson)
              }
            }
            if (cloudData.calendars && Array.isArray(cloudData.calendars) && cloudData.calendars.length > 0) {
              const currentCalJson = localStorage.getItem(`studenthub_calendars_${user.uid}`) || ''
              const incomingCalJson = JSON.stringify(cloudData.calendars)
              if (currentCalJson !== incomingCalJson) {
                hasChanged = true
                localStorage.setItem(`studenthub_calendars_${user.uid}`, incomingCalJson)
                const accounts = getAllAccounts()
                const idx = accounts.findIndex((a) => a.uid === user.uid)
                if (idx >= 0) {
                  accounts[idx].calendars = cloudData.calendars
                  saveAllAccounts(accounts)
                }
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('studenthub_calendars_updated', { detail: cloudData.calendars }))
                }
              }
            }
            const incomingRoles = cloudData.roles || cloudData.categories
            if (incomingRoles && Array.isArray(incomingRoles) && incomingRoles.length > 0) {
              const currentRolesJson = localStorage.getItem('app_shared_roles') || ''
              const incomingRolesJson = JSON.stringify(incomingRoles)
              if (currentRolesJson !== incomingRolesJson) {
                hasChanged = true
                localStorage.setItem('app_shared_roles', incomingRolesJson)
                const accounts = getAllAccounts()
                const idx = accounts.findIndex((a) => a.uid === user.uid)
                if (idx >= 0) {
                  accounts[idx].roles = incomingRoles
                  accounts[idx].categories = incomingRoles
                  saveAllAccounts(accounts)
                }
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('shared_roles_updated', { detail: incomingRoles }))
                }
              }
            }
            if (hasChanged && typeof onUpdate === 'function') {
              onUpdate({
                tasks: cloudData.tasks || null,
                calendars: cloudData.calendars || null,
                roles: incomingRoles || null,
              })
            }
          }
        },
        (err) => {}
      )
    }
  } catch (err) {}

  return () => {
    isClosed = true
    if (eventSource) {
      try {
        eventSource.close()
      } catch (e) {}
      eventSource = null
    }
    if (typeof unsubFirestore === 'function') {
      try {
        unsubFirestore()
      } catch (e) {}
    }
  }
}

// Auto-migración en segundo plano: sube a Firestore cualquier cuenta que estuviera guardada previamente solo en este dispositivo
// y fusiona tareas para que no se pierdan
export const syncLocalAccountsToCloud = async () => {
  try {
    if (!db || typeof window === 'undefined') return
    const localAccounts = getAllAccounts()
    for (const acc of localAccounts) {
      if (acc && acc.email && acc.uid && acc.uid !== 'guest' && acc.uid !== 'user-jorge') {
        const docId = getAccountDocId(acc.email)
        const snap = await getDoc(doc(db, 'shared_calendars', docId))
        if (!snap.exists()) {
          console.log('[Cloud Auth Migration]: Subiendo cuenta previa a Firestore Cloud:', acc.email)
          await setDoc(doc(db, 'shared_calendars', docId), acc)
        } else {
          // Si ya existe en la nube, asegurar que las tareas locales se fusionen y no se pierdan
          const cloudData = snap.data()
          const combined = [...(cloudData.tasks || []), ...(acc.tasks || [])]
          const taskMap = new Map()
          combined.forEach((t) => { if (t && t.id) taskMap.set(String(t.id), t) })
          if (taskMap.size > (cloudData.tasks || []).length) {
            console.log('[Cloud Auth Migration]: Sincronizando tareas locales adicionales a Firestore:', acc.email)
            await setDoc(doc(db, 'shared_calendars', docId), { tasks: Array.from(taskMap.values()) }, { merge: true })
          }
        }
      }
    }
  } catch (e) {
    console.warn('[Cloud Auth Migration Error]:', e.message)
  }
}

// Disparar auto-migración tras el arranque
if (typeof window !== 'undefined') {
  setTimeout(() => {
    syncLocalAccountsToCloud().catch(() => {})
  }, 1500)
}
