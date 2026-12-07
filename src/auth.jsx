import { createContext, useContext, useEffect, useState } from 'react'
import { DEMO, supabase } from './lib/supabase'
import { DEMO_KEY, getProfile } from './lib/apiDemo'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    if (DEMO) return setSession({ user: { id: 'me' } })
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id

  async function reloadProfile() {
    if (!userId) return setProfile(null)
    if (DEMO) return setProfile(await getProfile(userId))
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single()
    setProfile(data)
  }

  useEffect(() => {
    reloadProfile()
  }, [userId])

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    reloadProfile,
    signInGoogle: () =>
      supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } }),
    signInEmail: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    signUpEmail: (name, email, password) =>
      supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name }, emailRedirectTo: window.location.origin },
      }),
    signOut: () => (DEMO ? resetDemo() : supabase.auth.signOut()),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function resetDemo() {
  try { localStorage.removeItem(DEMO_KEY) } catch {}
  window.location.reload()
}

export const useAuth = () => useContext(AuthContext)
