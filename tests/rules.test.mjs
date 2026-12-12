// Reglas de Firestore contra el emulador: npx firebase-tools emulators:exec --project demo-hub --only auth,firestore "node --test tests/"
import test from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, deleteField } from 'firebase/firestore'

const BASE = 'http://127.0.0.1:8085/v1/projects/demo-hub/databases/(default)/documents/shared_calendars'
const str = (o) => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v }])) })
const admin = (id, o) => fetch(`${BASE}/${id}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify(str(o)) })
let n = 0
const client = () => {
  const app = initializeApp({ apiKey: 'x', projectId: 'demo-hub' }, 'c' + n++), auth = getAuth(app), db = getFirestore(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8085)
  return { auth, db, ref: (id, ...r) => doc(db, 'shared_calendars', id, ...r), signUp: (m) => createUserWithEmailAndPassword(auth, m, 'secreta1') }
}
const denied = (p) => assert.rejects(p, (e) => e.code === 'permission-denied')
const tag = Date.now(), mail = (x) => `${x}.${tag}@t.es`, id = (m) => 'account_' + m.replace(/[^a-z0-9_-]/g, '_')

test('sin sesión no se lee ninguna cuenta, ni la lista, ni la sesión de WhatsApp', async () => {
  const m = mail('ana'), c = client()
  await admin(id(m), { email: m, password: 'vieja123' }); await admin('baileys_auth_backup', { files: 'x' })
  await denied(getDoc(c.ref(id(m)))); await denied(getDoc(c.ref('baileys_auth_backup'))); await denied(getDocs(collection(c.db, 'shared_calendars')))
  await denied(setDoc(c.ref(id(m)), { email: m, password: 'otra' }, { merge: true }))
})
test('cuenta antigua: solo entra quien sabe la contraseña', async () => {
  const m = mail('luis'), c = client(); await admin(id(m), { email: m, password: 'vieja123', tasks: 'mis datos' })
  const u = (await c.signUp(m)).user
  await denied(getDoc(c.ref(id(m))))
  await denied(updateDoc(c.ref(id(m)), { claim: 'mala', ownerUid: u.uid }))
  await denied(updateDoc(c.ref(id(m)), { ownerUid: u.uid }))
  await denied(updateDoc(c.ref(id(m)), { claim: 'vieja123', ownerUid: u.uid, tasks: '' }))
  await updateDoc(c.ref(id(m)), { claim: 'vieja123', ownerUid: u.uid })
  await updateDoc(c.ref(id(m)), { authMigrated: true, password: deleteField(), claim: deleteField() })
  const d = (await getDoc(c.ref(id(m)))).data()
  assert.equal(d.tasks, 'mis datos'); assert.ok(!('password' in d) && !('claim' in d))
})
test('otra persona no puede leer, cambiar, borrar ni quedarse con una cuenta', async () => {
  const m = mail('eva'), a = client(), b = client(), u = (await a.signUp(m)).user
  await setDoc(a.ref(id(m)), { email: m, ownerUid: u.uid, authMigrated: true }); await setDoc(a.ref(id(m), 'files', 'f1'), { d: 'foto' })
  const v = (await b.signUp(mail('malo'))).user
  await denied(getDoc(b.ref(id(m)))); await denied(updateDoc(b.ref(id(m)), { ownerUid: v.uid })); await denied(deleteDoc(b.ref(id(m)))); await denied(getDoc(b.ref(id(m), 'files', 'f1')))
  await denied(setDoc(b.ref(id(mail('otro'))), { email: mail('otro'), ownerUid: v.uid }))
  await denied(updateDoc(a.ref(id(m)), { ownerUid: v.uid }))
  assert.equal((await getDoc(a.ref(id(m), 'files', 'f1'))).data().d, 'foto')
  assert.ok(!(await getDoc(b.ref(id(mail('nadie'))))).exists())
})
test('un calendario compartido se abre y se edita con su código', async () => {
  const a = client(), b = client(), k = 'HUB-CAL-AB23-CD45'
  await setDoc(a.ref(k), { events: [] }); await updateDoc(b.ref(k), { events: [1] }); assert.deepEqual((await getDoc(a.ref(k))).data().events, [1])
})
