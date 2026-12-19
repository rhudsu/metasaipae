import { useBackend, load } from '../src/common/kv.js'

export function fakeStorage(initial = {}) {
  const data = { ...initial }
  const s = {
    data,
    get({ key, success }) {
      setTimeout(() => success(data[key] || ''), 0)
    },
    set({ key, value, complete }) {
      if (value === '') delete data[key]
      else data[key] = value
      setTimeout(() => complete && complete(), 0)
    },
    delete({ key, complete }) {
      delete data[key]
      setTimeout(() => complete && complete(), 0)
    }
  }
  return s
}

export async function freshStore(values = {}) {
  const s = fakeStorage(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, JSON.stringify(v)])))
  useBackend(s)
  await load()
  return s
}

export function fakeInterconnect() {
  const sent = []
  const conn = {
    send(o) {
      sent.push(o)
    }
  }
  return { sent, conn, module: { instance: () => conn } }
}

export const todayStr = () => {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
