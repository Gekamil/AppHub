import { Suspense } from 'react'
import { createBrowserRouter, createHashRouter, RouterProvider, Navigate, useRouteError } from 'react-router-dom'
import UpdateNotification from './components/UpdateNotification'
import { lazyWithRetry, isChunkLoadError } from './utils/lazyWithRetry'
import HubApp from './hub/HubApp'

const LandingPage = lazyWithRetry(() => import('./pages/LandingPage'), 'LandingPage')

function RootErrorBoundary() {
  const error = useRouteError()
  if (error) console.error('[RootErrorBoundary]:', error)
  const isChunkError = isChunkLoadError(error)
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'Lexend, system-ui, sans-serif', textAlign: 'center' }}>
      <div style={{ maxWidth: 380 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>{isChunkError ? 'Hay una versión nueva de StudentHub' : 'Algo no ha ido bien'}</h2>
        <p style={{ fontSize: 15, opacity: 0.7, marginBottom: 18 }}>{isChunkError ? 'Recarga para usarla. Tus datos se conservan.' : 'Recarga la página para seguir. Tus datos se conservan.'}</p>
        <button onClick={() => { try { sessionStorage.clear() } catch (e) {} window.location.href = '/' }} style={{ height: 46, padding: '0 22px', borderRadius: 23, border: 'none', background: '#5b45d6', color: '#fff', fontSize: 15, cursor: 'pointer' }}>Recargar</button>
      </div>
    </div>
  )
}

const isElectronApp =
  typeof window !== 'undefined' &&
  (!!window.electronAPI?.isElectron || /Electron/i.test(navigator.userAgent || '') || window.location.protocol === 'file:')

const createRouter = isElectronApp ? createHashRouter : createBrowserRouter

const router = createRouter([
  { path: '/', element: <HubApp />, errorElement: <RootErrorBoundary /> },
  {
    path: '/landing',
    element: <Suspense fallback={null}><LandingPage /></Suspense>,
    errorElement: <RootErrorBoundary />,
  },
  // rutas de la versión anterior: todo vive ahora en la app principal
  { path: '*', element: <Navigate to="/" replace /> },
])

export default function App() {
  return (
    <>
      <RouterProvider router={router} />
      <UpdateNotification />
    </>
  )
}
