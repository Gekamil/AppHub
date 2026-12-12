import { initializeApp, getApps, getApp } from 'firebase/app'
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore'
import { getAuth, connectAuthEmulator } from 'firebase/auth'

export const firebaseConfig = {
  apiKey: "AIzaSyACDRKCK8O50w1FIoYhBMgqsM9yYUzX-io",
  authDomain: "apphub-662ff.firebaseapp.com",
  projectId: import.meta.env?.MODE === 'emu' ? "demo-hub" : "apphub-662ff",
  storageBucket: "apphub-662ff.firebasestorage.app",
  messagingSenderId: "674118426958",
  appId: "1:674118426958:web:2c4afc7b11219c360efe1f",
  measurementId: "G-EWQ8PRXWYX"
}

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig)
export const db = getFirestore(app)
export const auth = getAuth(app)
auth.languageCode = 'es'

// pruebas en local sin tocar las cuentas reales: npx vite --mode emu (ver firebase.json)
if (import.meta.env?.MODE === 'emu') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, location.hostname, +location.port) // Vite lo reenvía al emulador
}
