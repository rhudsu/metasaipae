// Monta a prévia interativa do relógio: um HTML só, com o código das páginas rodando no navegador.
// Uso: node preview/build.mjs [saída.html]   (padrão: preview/dist/index.html)
// Sem dependências: cada módulo vira uma função (import/export trocados por require/exports).
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const out = process.argv[2] ? resolve(process.argv[2]) : join(here, 'dist', 'index.html')
const PAGES = ['page/home/index.page', 'page/goal/index.page', 'page/pair/index.page', 'page/feed/index.page']
const ASSETS = join(root, 'assets', 'default.s')

const modules = new Map()
const idOf = (spec, from) => {
  if (spec.startsWith('@zos/')) return 'preview/zos'
  if (spec.startsWith('@zeppos/zml')) return 'preview/zml'
  if (spec.startsWith('.')) return join(dirname(from), spec).replace(/\\/g, '/').replace(/\.js$/, '')
  throw new Error(`módulo desconhecido: ${spec} (em ${from})`)
}

function load(id) {
  if (modules.has(id)) return
  modules.set(id, null)
  let src = readFileSync(join(root, id + '.js'), 'utf8')
  const deps = []
  const names = []
  src = src.replace(/import\s+(?:\*\s+as\s+(\w+)|\{([^}]*)\})\s+from\s+['"]([^'"]+)['"]/g, (_, ns, list, spec) => {
    const dep = idOf(spec, id)
    deps.push(dep)
    if (ns) return `const ${ns} = require(${JSON.stringify(dep)})`
    const binds = list.split(',').map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/\s+as\s+/, ': '))
    return `const { ${binds.join(', ')} } = require(${JSON.stringify(dep)})`
  })
  src = src.replace(/export\s+\{([^}]*)\}/g, (_, list) => {
    names.push(...list.split(',').map((s) => s.trim()).filter(Boolean))
    return ''
  })
  src = src.replace(/export\s+(const|let|var)\s+\{([^}]*)\}/g, (_, kw, list) => {
    for (const part of list.split(',')) {
      const n = part.split(':').pop().trim()
      if (n) names.push(n)
    }
    return `${kw} {${list}}`
  })
  src = src.replace(/export\s+(async\s+function|function|class|const|let|var)\s+(\w+)/g, (_, kw, n) => {
    names.push(n)
    return `${kw} ${n}`
  })
  if (/\bexport\b\s/.test(src.replace(/\/\/.*$/gm, ''))) throw new Error(`export não tratado em ${id}`)
  src += `\nObject.assign(exports, { ${names.join(', ')} })\n`
  modules.set(id, src)
  deps.forEach(load)
}
PAGES.forEach(load)

const assets = {}
const walk = (dir, rel = '') => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) walk(join(dir, e.name), rel + e.name + '/')
    else if (e.name.endsWith('.png')) assets[rel + e.name] = 'data:image/png;base64,' + readFileSync(join(dir, e.name)).toString('base64')
  }
}
walk(ASSETS)

let bundle = 'const __defs = {}, __cache = {}\n'
bundle += `window.__sim.assets = ${JSON.stringify(assets)}\n`
bundle += 'const require = (id) => { if (!__cache[id]) { const exports = {}; __cache[id] = exports; __defs[id](exports) } return __cache[id] }\n'
for (const [id, src] of modules) bundle += `__defs[${JSON.stringify(id)}] = (exports) => {\n${src}\n}\n`
for (const p of PAGES) bundle += `window.__sim.loading = ${JSON.stringify(p)}; require(${JSON.stringify(p)})\n`

const html = readFileSync(join(here, 'harness.html'), 'utf8').replace('/*PAGES*/', () => `{\n${bundle}\n}`)
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, html)
console.log(`prévia: ${out} (${modules.size} módulos)`)
