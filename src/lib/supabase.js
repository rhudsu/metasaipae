import { createClient } from '@supabase/supabase-js'

export const DEMO = import.meta.env.MODE === 'demo'

const URL = import.meta.env.VITE_SUPABASE_URL || 'https://wfzxuwsvzcrmsaqokbix.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_mp_8iWa9tXrRGVg42jq-Rw_JO1pKtUT'

export const supabase = createClient(URL, KEY)
