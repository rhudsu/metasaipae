import { createContext, useContext, useEffect, useState } from 'react'
import { DEMO, supabase } from './lib/supabase'
import { DEMO_KEY, getProfile } from './lib/apiDemo'
import { clearCache, readCache, writeCache } from './lib/cache'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    if (DEMO) return setSession({ user: { id: 'me' } })
    const stored = storedSession()
    if (stored) setSession(stored)
    supabase.auth
      .getSession()
      .then(({ data, error }) => setSession(data.session ?? (error || navigator.onLine === false ? storedSession() : null)))
      .catch(() => setSession(storedSession()))
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      if (!s && e !== 'SIGNED_OUT' && navigator.onLine === false) return
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id

  async function reloadProfile() {
    if (!userId) return setProfile(null)
    const cached = readCache(`me:${userId}`)
    if (cached) setProfile(cached)
    try {
      const data = DEMO ? await getProfile(userId) : (await supabase.from('profiles').select('*').eq('id', userId).single()).data
      if (data) {
        setProfile(data)
        writeCache(`me:${userId}`, data)
      }
    } catch {}
  }

  useEffect(() => {
    reloadProfile()
  }, [userId])

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    reloadProfile,
    patchProfile: (fields) =>
      setProfile((p) => {
        const next = { ...p, ...fields }
        if (userId) writeCache(`me:${userId}`, next)
        return next
      }),
    signInGoogle: () =>
      supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } }),
    signInEmail: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    signUpEmail: (name, email, password) =>
      supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name }, emailRedirectTo: window.location.origin },
      }),
    signOut: () => {
      clearCache()
      return DEMO ? resetDemo() : supabase.auth.signOut()
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function storedSession() {
  try {
    const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k))
    const s = key && JSON.parse(localStorage.getItem(key))
    return s?.user ? s : null
  } catch {
    return null
  }
}

function resetDemo() {
  try { localStorage.removeItem(DEMO_KEY) } catch {}
  window.location.reload()
}

export const useAuth = () => useContext(AuthContext)
