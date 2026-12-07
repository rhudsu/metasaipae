import { DEMO } from './supabase'

export function ask(msg) {
  return DEMO || window.confirm(msg)
}
