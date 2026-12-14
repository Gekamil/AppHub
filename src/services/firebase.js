// Servicio de Base de Datos y Autenticacion Persistente en la Nube para StudentHub
// Las cuentas viven en Firebase Auth (contraseña cifrada) y los datos en Firestore, en un documento que solo
// puede abrir su dueño (ver firestore.rules). El servidor de Render ya no recibe ni cuentas ni tareas.

import { db, auth } from './firebaseConfig.js'
import { BIG, pack, unpack, put } from '../hub/pack.js'
import { doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, deleteField, runTransaction, enableNetwork, disableNetwork, collection, getDocs, Bytes } from 'firebase/firestore'
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth'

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

// Firebase Authentication guarda la contraseña cifrada y envía el correo real de recuperación.
// La contraseña en claro de una cuenta antigua solo se usa una vez: al entrar se pasa a Firebase Auth y se borra.
const AUTH_OFF = ['auth/operation-not-allowed', 'auth/configuration-not-found', 'auth/admin-restricted-operation']
const authSignIn = async (email, pass) => { // 'ok' | 'bad' | 'off' | 'net'
  try { await signInWithEmailAndPassword(auth, email, pass); return 'ok' } catch (e) {
    const c = e?.code || ''
    if (AUTH_OFF.includes(c)) return 'off'
    if (c === 'auth/too-many-requests') throw new Error('Demasiados intentos seguidos. Espera unos minutos o recupera tu contraseña.')
    if (c === 'auth/invalid-credential' || c === 'auth/wrong-password' || c === 'auth/user-not-found' || c === 'auth/invalid-login-credentials') return 'bad'
    return 'net'
  }
}
const authCreate = async (email, pass) => { // 'ok' | 'exists' | 'weak' | 'off' | 'net'
  try { await createUserWithEmailAndPassword(auth, email, pass); return 'ok' } catch (e) {
    const c = e?.code || ''
    if (c === 'auth/email-already-in-use') return 'exists'
    if (c === 'auth/weak-password') return 'weak'
    if (AUTH_OFF.includes(c)) return 'off'
    return 'net'
  }
}
const WRONG_PASS = 'Contraseña incorrecta. Por favor, revisa las mayúsculas y minúsculas.'
const NO_NET = 'No hay conexión con el servicio de cuentas. Comprueba internet e inténtalo de nuevo.'
const accountRef = (email) => doc(db, 'shared_calendars', getAccountDocId(email))
// fotos y archivos de los apuntes: un documento por trozo, en la cuenta de su dueño
const PART = 900 * 1024
// con un código en vez de un usuario, los archivos de un área compartida
const filesOf = (user) => typeof user === 'string' ? collection(db, 'shared_calendars', user, 'files') : collection(accountRef(user.email), 'files')
export async function putFile(user, id, bytes, type) {
  const n = Math.max(1, Math.ceil(bytes.length / PART))
  // el primero va el último: si existe, están todos
  for (let i = n - 1; i >= 0; i--) await setDoc(doc(filesOf(user), `${id}_${i}`), { n, type, data: Bytes.fromUint8Array(bytes.subarray(i * PART, (i + 1) * PART)) })
}
export async function getFile(user, id) {
  const part = async (i) => (await getDoc(doc(filesOf(user), `${id}_${i}`))).data()
  const a = await part(0)
  if (!a) return null
  const all = [a, ...(await Promise.all(Array.from({ length: a.n - 1 }, (_, i) => part(i + 1))))].map((p) => p.data.toUint8Array())
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0))
  let at = 0
  for (const p of all) { out.set(p, at); at += p.length }
  return out
}
export async function dropFile(user, id) {
  const a = (await getDoc(doc(filesOf(user), id + '_0'))).data()
  for (let i = (a?.n || 0) - 1; i >= 0; i--) await deleteDoc(doc(filesOf(user), `${id}_${i}`))
}
const clean = (o) => JSON.parse(JSON.stringify(o)) // Firestore no admite undefined
const isDenied = (e) => e?.code === 'permission-denied'
// campos de las cuentas antiguas que no deben seguir existiendo
const FORGET = () => ({ password: deleteField(), recoveryPending: deleteField(), claim: deleteField() })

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

// Las tareas, los calendarios y los ajustes ya están en su propia clave: repetirlos en la cuenta llenaba el espacio del móvil
const OWN_KEY = { tasks: 'studenthub_tasks_', calendars: 'studenthub_calendars_', hubPrefs: 'hub_prefs_', meta: 'hub_meta_' }
const slim = ({ password, recoveryPending, categories, legacy, ...a }) => {
  for (const k in OWN_KEY) if (localStorage.getItem(OWN_KEY[k] + a.uid) !== null) delete a[k]
  return a
}

// Guardar lista de cuentas en la caché local
const saveAllAccounts = (accounts) => {
  try {
    put(ACCOUNTS_DB_KEY, JSON.stringify(accounts.map(slim)))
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
  put(ACTIVE_USER_KEY, JSON.stringify(isGuestUser(user) ? user : slim(user)))
  window.dispatchEvent(new Event('studenthub_auth_changed'))
  return user
}

// Cuenta antigua (contraseña guardada en su documento): se demuestra que se conoce y pasa a Firebase Auth.
// La comprobación la hacen las reglas de Firestore: `claim` tiene que coincidir con la contraseña guardada.
const claimLegacy = async (email, password) => {
  let legacy = null
  try {
    const snap = await getDoc(accountRef(email))
    if (!snap.exists()) throw new Error('No existe ninguna cuenta con ese correo. Comprueba que esté bien escrito o pulsa en Crear cuenta.')
    legacy = snap.data()
  } catch (e) {
    if (!isDenied(e)) throw e?.code ? new Error(NO_NET) : e
  }
  if (legacy && (legacy.authMigrated || (legacy.password && legacy.password !== password))) throw new Error(WRONG_PASS)
  const c = await authCreate(email, password)
  if (c === 'exists') throw new Error(WRONG_PASS)
  if (c === 'weak') throw new Error('Tu contraseña es demasiado corta. Usa "¿Has olvidado tu contraseña?" para crear una nueva.')
  if (c !== 'ok') throw new Error(NO_NET)
  try {
    await updateDoc(accountRef(email), { claim: password, ownerUid: auth.currentUser.uid })
    await updateDoc(accountRef(email), { authMigrated: true, ...FORGET() })
  } catch (e) {
    await auth.currentUser?.delete().catch(() => {}) // no era su contraseña: no dejar una cuenta a medias
    throw new Error(isDenied(e) ? WRONG_PASS : NO_NET)
  }
}

// Deja lista la sesión en este dispositivo. Si ya había datos de esta cuenta aquí se conservan: al abrir se fusionan con la nube.
const openSession = (account) => {
  const email = account.email.toLowerCase()
  const local = getAllAccounts().find((a) => a.email === email)
  const { password, claim, recoveryPending, meta, ...rest } = account
  const user = { ...rest, uid: local?.uid || account.uid, displayName: account.displayName || local?.displayName || email.split('@')[0], authMigrated: true }
  if (local) { user.tasks = local.tasks; user.calendars = local.calendars } else {
    try {
      put(`studenthub_tasks_${user.uid}`, JSON.stringify(user.tasks || []))
      put(`studenthub_calendars_${user.uid}`, JSON.stringify(user.calendars?.length ? user.calendars : DEFAULT_USER_CALENDARS))
      if (user.hubPrefs) put(`hub_prefs_${user.uid}`, JSON.stringify(user.hubPrefs))
      if (meta) put(`hub_meta_${user.uid}`, meta)
    } catch (e) {}
  }
  const roles = [local?.roles, account.roles, account.categories].find((r) => Array.isArray(r) && r.length)
  try { roles ? localStorage.setItem('app_shared_roles', JSON.stringify(roles)) : localStorage.removeItem('app_shared_roles') } catch (e) {}
  saveAllAccounts([...getAllAccounts().filter((a) => a.email !== email), user])
  localStorage.setItem('studenthub_is_authenticated', 'true')
  return setActiveUser(user)
}

export const loginUser = async (email, password) => {
  const mail = (email || '').trim().toLowerCase()
  if (!mail) throw new Error('Por favor, introduce tu correo electrónico')
  if (!password) throw new Error('Escribe tu contraseña')
  const state = await authSignIn(mail, password)
  if (state === 'bad') await claimLegacy(mail, password)
  else if (state !== 'ok') throw new Error(NO_NET)
  let account = null
  try {
    const snap = await getDoc(accountRef(mail))
    if (snap.exists()) account = await unpack(snap.data())
  } catch (e) {
    await signOut(auth).catch(() => {})
    throw new Error(isDenied(e) ? 'Hay que confirmar que este correo es tuyo. Pulsa en "¿Has olvidado tu contraseña?" y sigue el enlace del correo.' : NO_NET)
  }
  if (!account) return createAccountDoc(mail, '')
  if (account.ownerUid !== auth.currentUser.uid || account.password) {
    await updateDoc(accountRef(mail), { ownerUid: auth.currentUser.uid, authMigrated: true, ...FORGET() }).catch(() => {})
  }
  return openSession({ ...account, email: mail })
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

  return emailPayload
}

const createAccountDoc = async (email, displayName) => {
  const now = new Date().toISOString()
  const account = {
    uid: 'user-' + Date.now(), ownerUid: auth.currentUser.uid, authMigrated: true, email,
    displayName: displayName.trim() || email.split('@')[0], createdAt: now, updatedAt: now,
    calendars: DEFAULT_USER_CALENDARS, tasks: [],
  }
  await setDoc(accountRef(email), account)
  return openSession(account)
}

export const registerUser = async (email, password, displayName = '') => {
  const mail = (email || '').trim().toLowerCase()
  if (!mail) throw new Error('Por favor, introduce un correo electrónico válido')
  const taken = 'Ya existe una cuenta con ese correo. Inicia sesión con tu contraseña.'
  // una cuenta antigua que aún no ha pasado a Firebase Auth también cuenta como existente
  try { if ((await getDoc(accountRef(mail))).exists()) throw new Error(taken) } catch (e) { if (isDenied(e)) throw new Error(taken); throw e?.code ? new Error(NO_NET) : e }
  const created = await authCreate(mail, password)
  if (created === 'exists') throw new Error(taken)
  if (created === 'weak') throw new Error('La contraseña debe tener al menos 6 caracteres')
  if (created !== 'ok') throw new Error(NO_NET)
  const user = await createAccountDoc(mail, displayName)
  sendWelcomeEmail(user).catch(() => {})
  return user
}

// Recuperar contraseña: Firebase envía un correo real con un enlace para elegir una contraseña nueva.
// Una cuenta antigua que aún no está en Firebase Auth se crea ahí con una contraseña aleatoria que nadie conoce;
// el enlace del correo es la única forma de ponerle una nueva.
export const requestPasswordReset = async (email) => {
  const trimmedEmail = (email || '').trim().toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) throw new Error('Escribe un correo válido')
  const OFF = 'La recuperación por correo todavía no está activada. Inténtalo más tarde.'

  let legacy = null
  try { const snap = await getDoc(accountRef(trimmedEmail)); if (snap.exists()) legacy = snap.data() } catch (e) { if (isDenied(e)) legacy = {} }
  if (legacy && !legacy.authMigrated) {
    const rnd = new Uint32Array(6)
    crypto.getRandomValues(rnd)
    const c = await authCreate(trimmedEmail, Array.from(rnd, (n) => n.toString(36)).join('') + 'Aa1')
    if (c === 'off') throw new Error(OFF)
    if (c === 'ok') await signOut(auth).catch(() => {})
  }
  try {
    await sendPasswordResetEmail(auth, trimmedEmail)
  } catch (e) {
    const c = e?.code || ''
    if (AUTH_OFF.includes(c)) throw new Error(OFF)
    if (c === 'auth/invalid-email') throw new Error('Escribe un correo válido')
    if (c === 'auth/too-many-requests') throw new Error('Has pedido varios correos seguidos. Espera unos minutos.')
    if (c !== 'auth/user-not-found') throw new Error('No se pudo enviar el correo. Revisa tu conexión e inténtalo de nuevo.')
  }
  return { delivery: 'email' }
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
  const accounts = getAllAccounts()
  const target = accounts.find((a) => a.uid === uid) || (current?.uid === uid ? current : null)
  // primero la nube (si falla, no se borra nada de aquí): el documento necesita la sesión, el usuario va después
  if (target?.email) {
    if (!(await hasCloudSession(target))) throw new Error('Vuelve a iniciar sesión antes de eliminar la cuenta')
    // en segundo plano no valdría: sin la cuenta ya no hay permiso para borrar los archivos
    for (const d of (await getDocs(filesOf(target)).catch(() => null))?.docs || []) await deleteDoc(d.ref)
    await deleteDoc(accountRef(target.email))
    await auth.currentUser.delete().catch(() => {})
  }
  saveAllAccounts(accounts.filter((a) => a.uid !== uid && a.email !== target?.email))
  for (const k of ['studenthub_tasks_', 'studenthub_calendars_', 'hub_prefs_', 'hub_meta_', 'hub_autobackups_']) localStorage.removeItem(k + uid)
  if (current.uid === uid) await logoutUser()
  else window.dispatchEvent(new Event('studenthub_auth_changed'))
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

  if (current.email && !isGuestUser(current)) await updateDoc(accountRef(current.email), clean({ ...data, updatedAt: updated.updatedAt }))

  return updated
}

// Cerrar sesión
export const logoutUser = async () => {
  signOut(auth).catch(() => {})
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
      if (Array.isArray(parsed)) return parsed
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
      put('studenthub_guest_tasks', JSON.stringify(tasks))
      return
    }
    put(`studenthub_tasks_${user.uid}`, JSON.stringify(tasks))
    const accounts = getAllAccounts()
    const idx = accounts.findIndex((a) => a.uid === user.uid)
    if (idx >= 0) {
      accounts[idx].tasks = tasks
      saveAllAccounts(accounts)
    }
  } catch (e) {
    console.warn('Error guardando tareas de usuario:', e)
    throw e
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
      put('studenthub_guest_calendars', JSON.stringify(calendars))
      return
    }
    put(`studenthub_calendars_${user.uid}`, JSON.stringify(calendars))
    const accounts = getAllAccounts()
    const idx = accounts.findIndex((a) => a.uid === user.uid)
    if (idx >= 0) {
      accounts[idx].calendars = calendars
      saveAllAccounts(accounts)
    }
  } catch (e) {
    console.warn('Error guardando calendarios de usuario:', e)
    throw e
  }
}

export const saveUserRoles = (roles, user) => {
  localStorage.setItem('app_shared_roles', JSON.stringify(roles))
  if (!isGuestUser(user)) saveAllAccounts(getAllAccounts().map((a) => (a.uid === user.uid ? { ...a, roles } : a)))
}

/* ---------- datos en la nube ---------- */
// ¿hay una sesión de verdad (Firebase Auth) para este usuario? Las sesiones antiguas tienen que volver a entrar.
export const hasCloudSession = async (user) => {
  if (isGuestUser(user)) return false
  await auth.authStateReady()
  return auth.currentUser?.email?.toLowerCase() === user.email.toLowerCase()
}
// Lee el documento, deja que `change` decida qué escribir y lo guarda sin pisar lo que otro dispositivo guarde a la vez
export const updateCloudDoc = (id, change) => runTransaction(db, async (tx) => {
  const ref = doc(db, 'shared_calendars', id), snap = await tx.get(ref)
  const next = change(snap.exists() ? snap.data() : null)
  if (next) { const d = clean(next); tx.set(ref, d, { mergeFields: Object.keys(d) }) }
})
export const updateCloudAccount = (user, change) => runTransaction(db, async (tx) => {
  const ref = accountRef(user.email), snap = await tx.get(ref), cur = snap.exists() ? await unpack(snap.data()) : null, next = change(cur || {})
  if (!next) return
  const d = {
    z: Bytes.fromUint8Array(await pack(next)), email: user.email.toLowerCase(), ownerUid: auth.currentUser.uid, authMigrated: true, updatedAt: new Date().toISOString(),
    ...(cur ? Object.fromEntries(BIG.map((k) => [k, deleteField()])) : { uid: user.uid, displayName: user.displayName || '' }),
  }
  tx.set(ref, d, { mergeFields: Object.keys(d) })
})
export const watchCloudDoc = (id, onData, onError) => onSnapshot(doc(db, 'shared_calendars', id), (s) => { if (s.exists() && !s.metadata.hasPendingWrites) onData(s.data()) }, onError || (() => {}))
export const watchCloudAccount = (user, onData, onError) => watchCloudDoc(getAccountDocId(user.email), (d) => unpack(d).then(onData).catch((e) => { console.warn('No se pudo leer la nube:', e); onError?.(e) }), onError)
// Tras suspender el móvil o el ordenador la conexión puede quedarse muerta sin avisar: se corta y se abre otra
export const reconnectCloud = () => disableNetwork(db).finally(() => enableNetwork(db)).catch(() => {})
export const authReady = () => auth.authStateReady()
// el permiso para usar el Drive de esta persona, cifrado por el servidor. Sin `v` lo lee; con null lo olvida
export async function driveKey(user, v) {
  const ref = doc(filesOf(user), 'drive')
  if (v === undefined) return (await getDoc(ref)).data()?.k
  return v ? setDoc(ref, { k: v }) : deleteDoc(ref)
}
export const idToken = () => auth.currentUser?.getIdToken() ?? Promise.resolve('')
