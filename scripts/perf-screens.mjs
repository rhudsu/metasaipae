import { execSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { buildDemo } from './lib.mjs'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'

const LATENCY = 500
const BUNDLE_KB = 450
const CACHED_MS = 400
const SCREENS = [
  { name: 'Hoje', hash: '#/', rounds: 2 },
  { name: 'Feed', hash: '#/feed', rounds: 2 },
  { name: 'Grupos', hash: '#/grupos', rounds: 1 },
  { name: 'Grupo', hash: '#/grupo/grp1', rounds: 3 },
  { name: 'Meta', hash: '#/meta/g4', rounds: 1 },
  { name: 'Projeto', hash: '#/projeto/pr1', rounds: 1 },
  { name: 'Perfil', hash: '#/perfil/me', rounds: 1 },
  { name: 'Pessoas', hash: '#/pessoas', rounds: 1 },
]

const run = (cmd) => execSync(cmd, { stdio: ['ignore', 'ignore', 'inherit'] })
const failures = []

run('npx vite build')
const js = readdirSync('dist/assets').filter((f) => f.endsWith('.js'))
const gz = js.reduce((n, f) => n + gzipSync(readFileSync(join('dist/assets', f))).length, 0) / 1024
console.log(`\nJavaScript do app (gzip): ${gz.toFixed(0)} KB (limite ${BUNDLE_KB} KB)`)
if (gz > BUNDLE_KB) failures.push(`JavaScript passou de ${BUNDLE_KB} KB`)

const site = buildDemo()
const base = site.url

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.addInitScript((lat) => { globalThis.__demoLatency = lat; globalThis.__demoCalls = [] }, LATENCY)

async function visit(hash) {
  await page.evaluate((h) => { globalThis.__demoCalls = []; globalThis.__t0 = performance.now(); location.hash = h }, hash)
  const shown = await page.evaluate(() => new Promise((done) => {
    const check = () => {
      if (document.querySelector('main h1, .page-head h1') && !document.querySelector('[aria-busy="true"]')) done(performance.now() - globalThis.__t0)
      else requestAnimationFrame(check)
    }
    check()
  }))
  await page.waitForFunction(() => {
    const c = globalThis.__demoCalls
    if (c.some((x) => x.end === undefined)) return false
    const last = Math.max(globalThis.__t0, ...c.map((x) => x.end))
    return performance.now() - last > 200
  }, null, { polling: 50, timeout: 30000 })
  return page.evaluate(({ shown }) => {
    const calls = [...globalThis.__demoCalls].sort((a, b) => a.start - b.start)
    let rounds = 0, edge = -Infinity
    for (const c of calls) {
      if (c.start >= edge - 1) { rounds++; edge = c.end } else edge = Math.max(edge, c.end)
    }
    const end = calls.length ? Math.max(...calls.map((c) => c.end)) : globalThis.__t0
    return { shown, total: end - globalThis.__t0, calls: calls.length, rounds }
  }, { shown })
}

await page.goto(base)
await page.waitForSelector('.page-head h1')
await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mc1:')).forEach((k) => localStorage.removeItem(k)))

const rows = []
for (const s of SCREENS) {
  await visit(s.hash === '#/meta/nova' ? '#/' : '#/meta/nova')
  const first = await visit(s.hash)
  await visit('#/meta/nova')
  const again = await visit(s.hash)
  rows.push({
    tela: s.name,
    'consultas': first.calls,
    'rodadas': `${first.rounds} (máx ${s.rounds})`,
    '1ª vez pronta (ms)': Math.round(first.total),
    'com cache aparece (ms)': Math.round(again.shown),
  })
  if (first.rounds > s.rounds) failures.push(`${s.name}: ${first.rounds} rodadas de consulta em sequência (máximo ${s.rounds})`)
  if (again.shown > CACHED_MS) failures.push(`${s.name}: com cache levou ${Math.round(again.shown)} ms para aparecer (máximo ${CACHED_MS})`)
}

console.log(`\nTelas com ${LATENCY} ms por consulta (igual ao Supabase de produção):`)
console.table(rows)
if (errors.length) failures.push(`erros na página: ${errors.join(' | ')}`)
await browser.close()
site.close()

if (failures.length) {
  console.error('\nFALHOU:\n- ' + failures.join('\n- '))
  process.exit(1)
}
console.log('\nDesempenho dentro dos limites.')
