// Armazenamento da pulseira. O @system.storage só tem chamadas assíncronas e guarda texto,
// então cada tela relê tudo ao aparecer (load) e usa a cópia em memória.
// Cada página é um pacote separado (esta cópia não é dividida entre telas): antes de voltar
// para outra tela, espere flush() para ela já ler o que foi gravado.
const KEYS = ['today', 'queue', 'reacts', 'feed', 'feedSeen', 'prefs', 'timers', 'picks', 'pending']

const mem = {}
let backend = null
let loading = null
let saving = []
const dirty = {}

export function useBackend(b) {
  backend = b
  loading = null
  for (const k of Object.keys(mem)) delete mem[k]
}

function system() {
  if (!backend) backend = require('@system.storage')
  return backend
}

export function load() {
  if (loading) return loading
  const s = system()
  for (const k of Object.keys(dirty)) delete dirty[k]
  loading = flush().then(() => Promise.all(
    KEYS.map(
      (key) =>
        new Promise((resolve) => {
          s.get({
            key,
            default: '',
            success: (v) => {
              if (dirty[key]) return resolve()
              try {
                mem[key] = v ? JSON.parse(v) : undefined
              } catch (e) {
                mem[key] = undefined
              }
              resolve()
            },
            fail: () => resolve()
          })
        })
    )
  )).then(() => {
    loading = null
  })
  return loading
}

export function flush() {
  const list = saving
  saving = []
  return Promise.all(list)
}

function track(call) {
  saving.push(
    new Promise((resolve) => {
      const t = setTimeout(resolve, 1500)
      call(() => {
        clearTimeout(t)
        resolve()
      })
    })
  )
}

export function read(key, fallback) {
  const v = mem[key]
  return v === undefined || v === null ? fallback : v
}

export function write(key, value) {
  mem[key] = value
  dirty[key] = true
  track((done) => system().set({ key, value: value === undefined || value === null ? '' : JSON.stringify(value), complete: done }))
}

export function remove(key) {
  delete mem[key]
  dirty[key] = true
  track((done) => system().delete({ key, complete: done }))
}
