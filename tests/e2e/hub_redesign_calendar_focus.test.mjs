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
})
