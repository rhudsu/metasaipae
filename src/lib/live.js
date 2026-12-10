import { useEffect, useRef } from 'react'
import { DEMO, supabase } from './supabase'

const TABLES = ['checkins', 'goals']

export function useLive(userId, onChange) {
  const cb = useRef(onChange)
  cb.current = onChange

  useEffect(() => {
    if (!userId) return
    let timer
    const fire = () => {
      clearTimeout(timer)
      timer = setTimeout(() => cb.current?.(), 300)
    }
    const onVisible = () => document.visibilityState === 'visible' && fire()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', fire)
    window.addEventListener('metas-live', fire)

    let channel
    if (!DEMO) {
      channel = supabase.channel(`live-${userId}-${Math.random().toString(36).slice(2)}`)
      for (const table of TABLES) channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` }, fire)
      channel.subscribe()
    }

    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', fire)
      window.removeEventListener('metas-live', fire)
      if (channel) supabase.removeChannel(channel)
    }
  }, [userId])
}
