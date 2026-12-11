import { createClient } from '@supabase/supabase-js'

export const DEMO = import.meta.env.MODE === 'demo'

const URL = import.meta.env.VITE_SUPABASE_URL || 'https://wfzxuwsvzcrmsaqokbix.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_mp_8iWa9tXrRGVg42jq-Rw_JO1pKtUT'

let lastWrite = 0
export const wroteRecently = (ms = 4000) => Date.now() - lastWrite < ms

async function tracked(input, init) {
  const write = !!init?.method && !['GET', 'HEAD'].includes(init.method.toUpperCase())
  if (write) lastWrite = Date.now()
  try {
    return await fetch(input, init)
  } finally {
    if (write) lastWrite = Date.now()
  }
}

export const supabase = createClient(URL, KEY, { global: { fetch: tracked } })
