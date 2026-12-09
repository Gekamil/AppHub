import { useEffect, useRef, useState } from 'react'
import { getCurrentUser, isGuestUser, loginUser, registerUser, GUEST_USER } from '../services/firebase'
import { mountHub, mark } from './engine'
import './hub.css'

// El navegador ofrece instalar la app (PWA); lo guardamos para el botón de Ajustes
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__hubInstall = e })
}

const GUEST_FLAG = 'hub_guest_mode'

function Logo({ size = 56 }) {
  return <span style={{ display: 'inline-flex' }} dangerouslySetInnerHTML={{ __html: mark(size) }} />
}

function Login({ onDone }) {
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setErr('Escribe un correo válido')
    if (pass.length < 6) return setErr('La contraseña debe tener al menos 6 caracteres')
    if (mode === 'register' && !name.trim()) return setErr('Escribe tu nombre')
    setBusy(true)
    try {
      if (mode === 'login') await loginUser(email, pass)
      else {
        await registerUser(email, pass, name.trim())
        if (isGuestUser(getCurrentUser())) await loginUser(email, pass)
      }
      localStorage.removeItem(GUEST_FLAG)
      onDone(getCurrentUser())
    } catch (ex) {
      setErr(ex?.message || 'No se pudo completar. Inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  const guest = () => { localStorage.setItem(GUEST_FLAG, '1'); onDone(GUEST_USER) }

  return (
    <div className="host login-host">
      <main className="login">
        <div className="login-brand"><Logo size={64} /><h1>StudentHub</h1><p>Tu agenda, tus tareas y tus noticias en un solo sitio.</p></div>
        <form className="login-card" onSubmit={submit} noValidate>
          <div className="cbg" role="group" aria-label="Acceso">
            <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => { setMode('login'); setErr('') }}>Iniciar sesión</button>
            <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => { setMode('register'); setErr('') }}>Crear cuenta</button>
          </div>
          {mode === 'register' && (
            <label className="ffield sm"><span>Nombre</span><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Cómo quieres que te llamemos" /></label>
          )}
          <label className="ffield sm"><span>Correo</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" placeholder="tu@correo.com" /></label>
          <label className="ffield sm"><span>Contraseña</span><input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="Al menos 6 caracteres" /></label>
          {err && <p className="err-t" role="alert">{err}</p>}
          <button className="filled login-go" disabled={busy}>{busy ? 'Un momento…' : mode === 'login' ? 'Entrar' : 'Crear cuenta'}</button>
          <button type="button" className="txtb login-guest" onClick={guest}>Seguir sin cuenta</button>
        </form>
        <p className="login-note">Con cuenta, tus calendarios se sincronizan entre el móvil y el ordenador.</p>
      </main>
    </div>
  )
}

export default function HubApp() {
  const [user, setUser] = useState(() => {
    const u = getCurrentUser()
    if (!isGuestUser(u)) return u
    return localStorage.getItem(GUEST_FLAG) ? GUEST_USER : null
  })
  const hostRef = useRef(null)

  useEffect(() => {
    if (!user || !hostRef.current) return
    return mountHub(hostRef.current, {
      user,
      onLogout: () => { localStorage.removeItem(GUEST_FLAG); setUser(null) },
    })
  }, [user])

  if (!user) return <Login onDone={setUser} />
  return <div className="host hub-root" ref={hostRef} />
}
