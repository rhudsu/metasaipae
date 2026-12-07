import { createClient } from '@supabase/supabase-js'

export const DEMO = import.meta.env.MODE === 'demo'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL || 'http://localhost',
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'demo'
)
