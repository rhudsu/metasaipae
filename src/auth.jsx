import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { DEMO, supabase, wroteRecently } from './lib/supabase'
import { adoptAppearance, appearanceNewer, currentAppearance } from './lib/theme'
import { announceSync } from './lib/live'
import { DEMO_KEY, getProfile, updateProfile as updateDemoProfile } from './lib/apiDemo'
import { clearCache, readCache, writeCache } from './lib/cache'

const AuthContext = createContext(null)
const RESET_PATH = '/nova-senha'
const startsRecovering = () => !DEMO && (window.location.pathname === RESET_PATH || /type=recovery/.test(window.location.hash))

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(null)
  const [recovering, setRecovering] = useState(startsRecovering)

  useEffect(() => {
    if (DEMO) return setSession({ user: { id: 'me' } })
    const stored = storedSession()
    if (stored) setSession(stored)
    supabase.auth
      .getSession()
      .then(({ data, error }) => setSession(data.session ?? (error || navigator.onLine === false ? storedSession() : null)))
      .catch(() => setSession(storedSession()))
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === 'PASSWORD_RECOVERY') setRecovering(true)
      if (!s && e !== 'SIGNED_OUT' && navigator.onLine === false) return
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id

  const latest = useRef(null)
  latest.current = profile

  function adopt(data) {
    const changed = adoptAppearance(data.prefs?.appearance)
    setProfile(data)
    writeCache(`me:${userId}`, data)
    if (appearanceNewer(data.prefs?.appearance)) saveAppearance(data)
    return changed
  }

  async function saveAppearance(base = latest.current) {
    if (!userId || !base) return
    const prefs = { ...(base.prefs || {}), appearance: currentAppearance() }
    setProfile((p) => {
      const next = { ...(p || base), prefs }
      writeCache(`me:${userId}`, next)
      return next
    })
    try {
      if (DEMO) await updateDemoProfile(userId, { prefs })
      else await supabase.from('profiles').update({ prefs }).eq('id', userId)
    } catch {}
  }

  async function reloadProfile() {
    if (!userId) return setProfile(null)
    const cached = readCache(`me:${userId}`)
    if (cached) setProfile(cached)
    try {
      const data = DEMO ? await getProfile(userId) : (await supabase.from('profiles').select('*').eq('id', userId).single()).data
      if (data) return adopt(data)
    } catch {}
    return false
  }

  useEffect(() => {
    reloadProfile()
    if (!userId) return
    const remote = () => {
      const show = !wroteRecently()
      reloadProfile().then((changed) => changed && show && announceSync())
    }
    const onVisible = () => document.visibilityState === 'visible' && reloadProfile()
    window.addEventListener('metas-live', remote)
    document.addEventListener('visibilitychange', onVisible)
    const channel = DEMO
      ? null
      : supabase
          .channel(`perfil-${userId}-${Math.random().toString(36).slice(2)}`)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` }, remote)
          .subscribe()
    return () => {
      window.removeEventListener('metas-live', remote)
      document.removeEventListener('visibilitychange', onVisible)
      if (channel) supabase.removeChannel(channel)
    }
  }, [userId])

  const user = session?.user ?? null
  const value = {
    session,
    user,
    needsName: !DEMO && user?.app_metadata?.provider === 'google' && !user?.user_metadata?.onboarded,
    finishSignup: async (name) => {
      if (DEMO) await updateDemoProfile(userId, { name })
      else {
        const { error: e } = await supabase.from('profiles').update({ name }).eq('id', userId)
        if (e) throw e
      }
      const { data, error } = DEMO ? { data: {} } : await supabase.auth.updateUser({ data: { onboarded: true, full_name: name } })
      if (error) throw error
      setProfile((p) => ({ ...p, name }))
      if (data?.user) setSession((s) => (s ? { ...s, user: data.user } : s))
    },
    profile,
    reloadProfile,
    saveAppearance: () => saveAppearance(),
    patchProfile: (fields) =>
      setProfile((p) => {
        const next = { ...p, ...fields }
        if (userId) writeCache(`me:${userId}`, next)
        return next
      }),
    signInGoogle: () =>
      supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } } }),
    signInEmail: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    emailTaken: async (email) => {
      if (DEMO) return false
      const { data, error } = await supabase.rpc('email_taken', { p_email: email })
      return error ? null : !!data
    },
    recovering,
    finishRecovery: () => {
      setRecovering(false)
      window.history.replaceState(null, '', '/')
    },
    sendReset: (email) =>
      DEMO ? Promise.resolve({ error: null }) : supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + RESET_PATH }),
    setPassword: (password) => (DEMO ? Promise.resolve({ error: null }) : supabase.auth.updateUser({ password })),
    checkPassword: (password) =>
      DEMO ? Promise.resolve({ error: password ? null : { message: 'Invalid login credentials' } }) : supabase.auth.signInWithPassword({ email: session?.user?.email, password }),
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
