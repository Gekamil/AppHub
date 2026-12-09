import { useEffect, useRef, useState } from 'react'
import { getCurrentUser, isGuestUser, loginUser, registerUser, requestPasswordReset, confirmPasswordReset, GUEST_USER } from '../services/firebase'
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
  const [pass2, setPass2] = useState('')
  const [recStep, setRecStep] = useState(1)
  const [recCode, setRecCode] = useState('')
  const [recDelivery, setRecDelivery] = useState('')
  const [previewCode, setPreviewCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const openRecover = () => {
    setMode('recover')
    setRecStep(1)
    setRecCode('')
    setPass('')
    setPass2('')
    setRecDelivery('')
    setPreviewCode('')
    setErr('')
  }

  const sendCode = async () => {
    setErr('')
    const cleanEmail = email.trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return setErr('Escribe un correo válido')
    setBusy(true)
    try {
      const res = await requestPasswordReset(cleanEmail)
      setRecDelivery(res.delivery)
      setPreviewCode(res.previewCode || '')
      setRecStep(2)
    } catch (ex) {
      setErr(ex?.message || 'No se pudo enviar el código. Inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    const cleanEmail = email.trim().toLowerCase()
    if (mode === 'recover') {
      if (recStep === 1) return sendCode()
      if (!/^\d{6}$/.test(recCode.trim())) return setErr('Introduce el código de 6 dígitos')
      if (pass.length < 6) return setErr('La nueva contraseña debe tener al menos 6 caracteres')
      if (pass !== pass2) return setErr('Las contraseñas no coinciden')
      setBusy(true)
      try {
        const nextUser = await confirmPasswordReset(cleanEmail, recCode.trim(), pass)
        localStorage.removeItem(GUEST_FLAG)
        onDone(nextUser || getCurrentUser())
      } catch (ex) {
        setErr(ex?.message || 'No se pudo cambiar la contraseña.')
        setBusy(false)
      }
      return
    }

    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return setErr('Escribe un correo válido')
    if (pass.length < 6) return setErr('La contraseña debe tener al menos 6 caracteres')
    if (mode === 'register' && !name.trim()) return setErr('Escribe tu nombre')
    setBusy(true)
    try {
      const nextUser = mode === 'login'
        ? await loginUser(cleanEmail, pass)
        : await registerUser(cleanEmail, pass, name.trim())
      localStorage.removeItem(GUEST_FLAG)
      onDone(nextUser || getCurrentUser())
    } catch (ex) {
      setErr(ex?.message || 'No se pudo completar. Inténtalo de nuevo.')
      setBusy(false)
    }
  }

  const guest = () => { localStorage.setItem(GUEST_FLAG, '1'); onDone(GUEST_USER) }

  return (
    <div className="host login-host">
      <main className="login">
        <div className="login-brand"><Logo size={64} /><h1>StudentHub</h1><p>Tu agenda, tus tareas y tus noticias en un solo sitio.</p></div>
        <form className="login-card" onSubmit={submit} noValidate>
          {mode !== 'recover' ? (
            <div className="cbg" role="group" aria-label="Acceso">
              <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => { setMode('login'); setErr('') }}>Iniciar sesión</button>
              <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => { setMode('register'); setErr('') }}>Crear cuenta</button>
            </div>
          ) : (
            <div className="login-rec-h">
              <button type="button" className="txtb" onClick={() => { setMode('login'); setErr('') }}>Volver</button>
              <h2>Recuperar cuenta</h2>
            </div>
          )}

          {mode === 'recover' ? (
            recStep === 1 ? (
              <>
                <p className="login-sub">Introduce tu correo para recibir un código de 6 dígitos y elegir una nueva contraseña.</p>
                <label className="ffield sm"><span>Correo</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" placeholder="tu@correo.com" /></label>
                {err && <p className="err-t" role="alert">{err}</p>}
                <button key="btn-rec-send" type="submit" className="filled login-go" disabled={busy}>{busy ? 'Enviando…' : 'Enviar código'}</button>
              </>
            ) : (
              <>
                <div className="login-info" role="status">
                  {recDelivery === 'email' ? (
                    <p>Hemos enviado un código de 6 dígitos a <b>{email.trim().toLowerCase()}</b>. Revisa tu bandeja o carpeta de spam.</p>
                  ) : (
                    <>
                      <p>Código de verificación temporal para <b>{email.trim().toLowerCase()}</b> (válido 15 min):</p>
                      {previewCode && <strong className="login-code" data-testid="recovery-code">{previewCode}</strong>}
                    </>
                  )}
                </div>
                <label className="ffield sm"><span>Código de verificación</span><input value={recCode} onChange={(e) => setRecCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="Código de 6 dígitos" /></label>
                <label className="ffield sm"><span>Nueva contraseña</span><input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" placeholder="Al menos 6 caracteres" /></label>
                <label className="ffield sm"><span>Repetir nueva contraseña</span><input type="password" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" placeholder="Repite la nueva contraseña" /></label>
                {err && <p className="err-t" role="alert">{err}</p>}
                <button key="btn-rec-save" type="submit" className="filled login-go" disabled={busy}>{busy ? 'Guardando…' : 'Cambiar contraseña'}</button>
                <div className="login-links">
                  <button type="button" className="txtb" disabled={busy} onClick={sendCode}>Reenviar código</button>
                  <button type="button" className="txtb" disabled={busy} onClick={() => { setRecStep(1); setErr(''); setPreviewCode(''); setRecCode('') }}>Cambiar correo</button>
                </div>
              </>
            )
          ) : (
            <>
              {mode === 'register' && (
                <label className="ffield sm"><span>Nombre</span><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Cómo quieres que te llamemos" /></label>
              )}
              <label className="ffield sm"><span>Correo</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" placeholder="tu@correo.com" /></label>
              <label className="ffield sm"><span>Contraseña</span><input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="Al menos 6 caracteres" /></label>
              {mode === 'login' && (
                <button key="btn-forgot" type="button" className="txtb login-forgot" onClick={openRecover}>¿Has olvidado tu contraseña?</button>
              )}
              {err && <p className="err-t" role="alert">{err}</p>}
              <button key="btn-login-submit" type="submit" className="filled login-go" disabled={busy}>{busy ? 'Un momento…' : mode === 'login' ? 'Entrar' : 'Crear cuenta'}</button>
              <button type="button" className="txtb login-guest" onClick={guest}>Seguir sin cuenta</button>
            </>
          )}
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
