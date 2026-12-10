import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '../..')

let viteServer = null
async function getVite() {
  if (!viteServer) {
    viteServer = await createServer({
      root,
      logLevel: 'silent',
      server: { middlewareMode: true },
      appType: 'custom',
    })
  }
  return viteServer
}

function setupBrowserGlobals() {
  const store = new Map()
  global.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  }
  global.window = {
    location: { origin: 'http://localhost:5173' },
    dispatchEvent: () => true,
  }
  global.matchMedia = () => ({ matches: false, addEventListener: () => {} })
  return store
}

after(async () => {
  if (viteServer) await viteServer.close()
})

describe('StudentHub Redesign: Input Focus, Sync Reset & Calendario Upgrades', () => {
  it('hub.css clears inner focus-visible outline on .ffield, .qa-in, and .hub-in inputs while preserving outer focus-within ring', () => {
    const css = fs.readFileSync(path.join(root, 'src/hub/hub.css'), 'utf8')
    assert.match(
      css,
      /\.host \.ffield input:focus-visible,\.host \.ffield textarea:focus-visible,\.host \.qa-in:focus-visible,\.host \.hub-in input:focus-visible\{outline:none\}/
    )
    assert.match(css, /\.ffield:focus-within\{[^}]*border-color:var\(--p\)[^}]*box-shadow:/)
    assert.match(css, /\.hub-in input:focus\{[^}]*border-color:var\(--p\)[^}]*box-shadow:/)
    assert.match(css, /\.md\.sel \.n\{[^}]*background:/)
    assert.match(css, /\.wlat\{display:flex;[^}]*scroll-snap-type:x mandatory/)
    assert.match(css, /\.week-all\{display:grid/)
  })

  it('packWeekTiles assigns side-by-side columns cleanly for overlapping events', async () => {
    setupBrowserGlobals()
    const vite = await getVite()
    const { packWeekTiles } = await vite.ssrLoadModule('/src/hub/engine.js')

    const nonOverlap = packWeekTiles([
      { id: 'a', s: 9, e: 10 },
      { id: 'b', s: 11, e: 12 },
    ])
    assert.deepStrictEqual(
      nonOverlap.map((p) => ({ id: p.x.id, col: p.col, cols: p.cols })),
      [
        { id: 'a', col: 0, cols: 1 },
        { id: 'b', col: 0, cols: 1 },
      ]
    )

    const overlap3 = packWeekTiles([
      { id: 'a', s: 10, e: 12 },
      { id: 'b', s: 10.5, e: 11.5 },
      { id: 'c', s: 11, e: 13 },
    ])
    assert.strictEqual(overlap3.length, 3)
    assert.ok(overlap3.every((p) => p.cols === 3))
    assert.deepStrictEqual(
      overlap3.map((p) => p.col),
      [0, 1, 2]
    )

    const staggered = packWeekTiles([
      { id: 'a', s: 9, e: 11 },
      { id: 'b', s: 10, e: 12 },
      { id: 'c', s: 11, e: 12.5 },
    ])
    assert.ok(staggered.every((p) => p.cols === 2))
    assert.strictEqual(staggered.find((p) => p.x.id === 'c').col, 0)
  })

  it('store.js exports resetSync and engine.js mounts/cleans sync across sessions', async () => {
    setupBrowserGlobals()
    const vite = await getVite()
    const storeMod = await vite.ssrLoadModule('/src/hub/store.js')
    assert.strictEqual(typeof storeMod.resetSync, 'function')

    const sample = {
      items: [],
      cals: [{ id: 'own', n: 'Personal', h: 'violet', ty: 'own' }],
      roles: [{ id: 'p', n: 'Personal', s: 'Personal', h: 'violet', kw: 'personal' }],
      hidden: [],
      theme: 'system',
      accent: 'violeta',
      font: 'Lexend',
      notif: { before: true, mins: '10 min' },
      wa: { linked: false, brief: true },
      topics: [],
      interest: {},
      saved: [],
      read: [],
      hiddenNews: [],
      rated: {},
      coachHub: false,
    }
    storeMod.persist(sample, { uid: 'u1', email: 'u1@example.com' })
    assert.doesNotThrow(() => storeMod.resetSync())

    const engineSrc = fs.readFileSync(path.join(root, 'src/hub/engine.js'), 'utf8')
    assert.match(engineSrc, /export function mountHub[\s\S]*resetSync\(\)/)
    assert.match(engineSrc, /return \(\)=>\{resetSync\(\);stopCloud\(\)/)
  })

  it('engine.js wires mobile lateral week mode, calendar visibility menu, slot add, and all-day row without emojis', () => {
    const engineSrc = fs.readFileSync(path.join(root, 'src/hub/engine.js'), 'utf8')
    assert.match(engineSrc, /function weekLateral\(\)/)
    assert.match(engineSrc, /function weekMobile\(\)/)
    assert.match(engineSrc, /function calMenu\(el\)/)
    assert.match(engineSrc, /case 'wmob':/)
    assert.match(engineSrc, /case 'addday':/)
    assert.match(engineSrc, /case 'slotadd':/)
    assert.match(engineSrc, /case 'calmenu':/)
    assert.match(engineSrc, /e\.target\.closest\('\.li\.swipe,\.wlat'\)/)
    assert.match(engineSrc, /'menu','rolemenu','calmenu','qpick'/)

    for (const file of ['src/hub/engine.js', 'src/hub/store.js', 'src/hub/HubApp.jsx', 'src/hub/hub.css']) {
      const txt = fs.readFileSync(path.join(root, file), 'utf8')
      assert.strictEqual(/[\u{1F300}-\u{1FAFF}]/u.test(txt), false, `Found emoji in ${file}`)
    }
  })

  it('Tu dia rail height and blocks are taller cleanly', () => {
    const css = fs.readFileSync(path.join(root, 'src/hub/hub.css'), 'utf8')
    const engineSrc = fs.readFileSync(path.join(root, 'src/hub/engine.js'), 'utf8')
    assert.match(css, /\.blk\{position:absolute;height:84px;/)
    assert.match(css, /\.blk\{height:72px;border-radius:14px/)
    assert.match(engineSrc, /\(desk\(\)\?42:44\)\+Math\.max\(1,lanes\.length\)\*\(desk\(\)\?84:96\)/)
  })

  it('Account isolation, duplicate email password guard, logout cleanup, and Render sync deletion contract hold', async () => {
    const store = setupBrowserGlobals()
    global.CustomEvent = class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail } }
    global.Event = class Event { constructor(type) { this.type = type } }
    const origFetch = global.fetch
    global.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) })

    try {
      const vite = await getVite()
      const fb = await vite.ssrLoadModule('/src/services/firebase.js')

      // Two local accounts must remain isolated even if app_global_tasks has data from user A
      store.set('studenthub_accounts_database', JSON.stringify([
        { uid: 'user-a', email: 'a@example.com', password: 'secretA', displayName: 'User A', tasks: [{ id: 't-a', title: 'Task A' }] },
        { uid: 'user-b', email: 'b@example.com', password: 'secretB', displayName: 'User B', tasks: [] },
      ]))
      store.set('app_global_tasks', JSON.stringify([{ id: 't-a', title: 'Task A' }]))
      store.set('app_shared_roles', JSON.stringify([{ id: 'custom', name: 'Custom' }]))

      const accounts = fb.getAllAccounts()
      const accB = accounts.find((a) => a.email === 'b@example.com')
      assert.strictEqual(accB.tasks.length, 0, 'Account B must never inherit app_global_tasks from Account A')

      // Duplicate registration with wrong password must reject instead of overwriting password
      await assert.rejects(
        () => fb.registerUser('a@example.com', 'wrongpass', 'Attacker'),
        /Ya existe una cuenta registrada con ese correo/
      )

      // Wrong password on loginUser must reject
      await assert.rejects(
        () => fb.loginUser('a@example.com', 'wrongpass'),
        /Contraseña incorrecta/
      )

      // Successful loginUser loads User A and clears on logoutUser
      const loggedA = await fb.loginUser('a@example.com', 'secretA')
      assert.strictEqual(loggedA.email, 'a@example.com')
      assert.strictEqual(store.get('studenthub_is_authenticated'), 'true')

      await fb.logoutUser()
      assert.strictEqual(store.get('studenthub_is_authenticated'), 'false')
      assert.strictEqual(store.has('app_global_tasks'), false)
      assert.strictEqual(store.has('app_shared_roles'), false)

      const bridgeSrc = fs.readFileSync(path.join(root, 'server/whatsapp-bridge.js'), 'utf8')
      assert.match(bridgeSrc, /payload\.replaceTasks !== true/)
      assert.match(bridgeSrc, /pathname === '\/api\/auth\/delete'/)
      assert.match(bridgeSrc, /pathname === '\/api\/auth\/request-reset'/)
      assert.match(bridgeSrc, /pathname === '\/api\/auth\/confirm-reset'/)

      // Password recovery flow: reject unknown email, generate 6-digit code, reject wrong code, reset & login with new password
      await assert.rejects(
        () => fb.requestPasswordReset('missing@example.com'),
        /No existe ninguna cuenta registrada/
      )
      const reqReset = await fb.requestPasswordReset('b@example.com')
      assert.ok(/^\d{6}$/.test(reqReset.previewCode || ''), 'Must generate a 6-digit recovery code')

      await assert.rejects(
        () => fb.confirmPasswordReset('b@example.com', '000000', 'newpassB1'),
        /Código incorrecto/
      )

      const recovered = await fb.confirmPasswordReset('b@example.com', reqReset.previewCode, 'newpassB1')
      assert.strictEqual(recovered.email, 'b@example.com')
      assert.strictEqual(recovered.password, 'newpassB1')
      assert.strictEqual(store.get('studenthub_is_authenticated'), 'true')

      const hubAppSrc = fs.readFileSync(path.join(root, 'src/hub/HubApp.jsx'), 'utf8')
      assert.match(hubAppSrc, /¿Has olvidado tu contraseña\?/)
      assert.match(hubAppSrc, /Repetir nueva contraseña/)
      assert.match(hubAppSrc, /Las contraseñas no coinciden/)
    } finally {
      global.fetch = origFetch
    }
  })

  it('parseICS expands RRULE weekly events cleanly and S.hidden / view animations are wired', async () => {
    setupBrowserGlobals()
    const vite = await getVite()
    const { parseICS } = await vite.ssrLoadModule('/src/hub/engine.js')
    const { applyRemote } = await vite.ssrLoadModule('/src/hub/store.js')

    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'DTSTART:20261207T090000',
      'DTEND:20261207T103000',
      'SUMMARY:Algoritmos',
      'LOCATION:Aula 1.2',
      'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4',
      'EXDATE:20261209T090000',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    const evs = parseICS(ics)
    assert.strictEqual(evs.length, 3, 'COUNT=4 minus 1 EXDATE yields 3 recurring occurrences')
    assert.deepStrictEqual(
      evs.map((e) => e.day),
      ['2026-12-07', '2026-12-14', '2026-12-16']
    )
    assert.strictEqual(evs[0].s, 9)
    assert.strictEqual(evs[0].e, 10.5)

    // applyRemote normalizes S.hidden and prunes stale IDs
    const mockS = {
      items: [],
      roles: [{ id: 'University', name: 'Universidad' }],
      cals: [{ id: 'cal-default', n: 'Personal' }, { id: 'cal-university', n: 'Universidad' }],
      hidden: [],
    }
    applyRemote(mockS, {
      tasks: [{ id: 't1', title: 'Lab', date: '2026-12-10', hubIcon: 'flask' }],
      prefs: { hidden: ['cal-university', 'stale-deleted-cal', 'cal-university'] },
    })
    assert.strictEqual(mockS.items[0].ico, 'flask')
    assert.deepStrictEqual(mockS.hidden, ['cal-university'])

    const css = fs.readFileSync(path.join(root, 'src/hub/hub.css'), 'utf8')
    const eng = fs.readFileSync(path.join(root, 'src/hub/engine.js'), 'utf8')
    assert.match(css, /\.calbody\.go-l,\.tasks-body\.go-l,\.day-anim\.go-l/)
    assert.match(css, /\.cal-chip\.warn/)
    assert.match(eng, /case 'unhide':/)
    assert.match(eng, /\[data-tvswipe\]/)
    assert.match(eng, /order=\['dia','semana','mes'\]/)
    assert.match(eng, /order=\['list','all','board'\]/)
    assert.match(eng, /case 'delcal':askDelete\('cal'/)
    assert.match(eng, /case 'cfopt':/)
    assert.match(eng, /case 'cfgo':/)
    assert.match(css, /\.cf-opts\{/)

    // Flicker & ping-pong sync prevention invariants
    assert.doesNotMatch(css, /\.tile\{[^}]*animation:/)
    assert.match(css, /\.tile\.new\{animation:pop/)
    assert.match(eng, /if\(!w\|\|w===lastW\)return/)
    const storeSrc = fs.readFileSync(path.join(root, 'src/hub/store.js'), 'utf8')
    const fbSrc = fs.readFileSync(path.join(root, 'src/services/firebase.js'), 'utf8')
    assert.match(storeSrc, /suppressUntil/)
    assert.match(storeSrc, /syncStateToCloud/)
    assert.match(fbSrc, /hasPendingWrites/)
    assert.match(fbSrc, /lastLocalSyncMs/)

    // Static calendar header controls left-anchored with fixed title slot
    assert.match(eng, /<header class="calh"><h1>\$\{title\}<\/h1>\$\{seg\('d-only'\)\}\$\{nav\('d-only'\)\}<span class="sp"><\/span>/)
    assert.match(eng, /class="txtb cal-today \$\{d\}"/)
    assert.match(css, /\.calh h1\{font-size:26px;flex:0 0 244px;min-width:0\}/)
    assert.match(css, /\.cal-today:disabled/)

    // Custom icon picker, ICS email cleanup & sidebar fold stagger polish
    assert.match(eng, /PICK_ICONS=\[/)
    assert.match(eng, /x\.ico&&P\[x\.ico\]/)
    assert.match(eng, /href="mailto:/)
    assert.match(css, /\.pop \.ic-auto\.sel svg\{margin:0\}/)
    assert.match(css, /\.qa-del\{/)
    assert.match(css, /\.tico\{/)
    assert.match(css, /\.rfold\.fold>div>\*/)
  })
})
