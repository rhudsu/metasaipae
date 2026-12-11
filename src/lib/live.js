import { useEffect, useRef } from 'react'
import { DEMO, supabase, wroteRecently } from './supabase'

const TABLES = ['checkins', 'goals']

export const announceSync = () => window.dispatchEvent(new Event('metas-synced'))

export function useLive(userId, onChange) {
  const cb = useRef(onChange)
  cb.current = onChange

  useEffect(() => {
    if (!userId) return
    let timer
    let remote = false
    const fire = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const show = remote
        remote = false
        Promise.resolve(cb.current?.()).finally(() => show && announceSync())
      }, 300)
    }
    const fromOther = () => {
      if (!wroteRecently()) remote = true
      fire()
    }
    const onVisible = () => document.visibilityState === 'visible' && fire()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', fire)
    window.addEventListener('metas-live', fromOther)

    let channel
    if (!DEMO) {
      channel = supabase.channel(`live-${userId}-${Math.random().toString(36).slice(2)}`)
      for (const table of TABLES) channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` }, fromOther)
      channel.subscribe()
    }

    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', fire)
      window.removeEventListener('metas-live', fromOther)
      if (channel) supabase.removeChannel(channel)
    }
  }, [userId])
}
