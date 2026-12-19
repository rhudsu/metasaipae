// Roda o app.js e as páginas de um .rpk já descompactado com módulos falsos do sistema,
// para pegar erros de empacotamento (como "exports is not defined") antes de ir para a pulseira.
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'

const dir = resolve(process.argv[2] || '')
const files = ['app.js', ...readdirSync(join(dir, 'pages')).map((p) => join('pages', p, 'index.js'))].filter((f) => existsSync(join(dir, f)))

const ok = (o) => o && o.success && o.success('')
const mods = {
  'system.storage': { get: ok, set: ok, delete: ok, clear: ok },
  'system.interconnect': { instance: () => ({ send() {}, getReadyState() {} }) },
  'system.router': { push() {}, back() {}, replace() {} },
  'system.vibrator': { vibrate() {} },
}
globalThis.$app_require$ = (name) => {
  const m = mods[name.replace('@app-module/', '')]
  if (!m) throw new Error('módulo desconhecido: ' + name)
  return m
}

const tmp = mkdtempSync(join(tmpdir(), 'rpk-'))
let failed = 0
for (const f of files) {
  const src = readFileSync(join(dir, f), 'utf8')
  const loose = /require\("\.\.?\//.test(src)
  const copy = join(tmp, f.replace(/[\\/]/g, '_') + '.mjs')
  writeFileSync(copy, src)
  try {
    if (loose) throw new Error('require relativo sem resolver')
    const out = {}
    ;(await import(pathToFileURL(copy).href)).default(globalThis, globalThis, globalThis, out, () => {})
    if (out.entry) out.entry({})
    if (out.default && out.default.onCreate) out.default.onCreate.call(out.default)
    console.log('ok   ', f)
  } catch (e) {
    failed++
    console.log('ERRO ', f, '-', e.message)
  }
}
process.exit(failed ? 1 : 0)
