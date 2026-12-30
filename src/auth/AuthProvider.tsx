import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { run, supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'
import { AuthContext, type AuthValue } from './context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [sessionLoading, setSessionLoading] = useState(true)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState<unknown>(null)
  const [expired, setExpired] = useState(false)
  const [profileTick, setProfileTick] = useState(0)
  const signingOut = useRef(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setSessionLoading(false)
    })
    // 이 콜백 안에서는 다른 supabase 호출을 기다리지 않는다
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      setSessionLoading(false)
      if (event === 'SIGNED_OUT') {
        if (!signingOut.current) setExpired(true)
        signingOut.current = false
      }
      if (event === 'SIGNED_IN') setExpired(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id ?? null

  useEffect(() => {
    if (!userId) {
      setProfile(null)
      setProfileError(null)
      return
    }
    let alive = true
    setProfileLoading(true)
    setProfileError(null)
    run<Profile>(
      supabase.from('profiles').select('id, display_name, role, store_id, is_active, stores(name)').eq('id', userId).single(),
    ).then(
      (p) => {
        if (!alive) return
        setProfile(p)
        setProfileLoading(false)
      },
      (e) => {
        if (!alive) return
        setProfile(null)
        setProfileError(e)
        setProfileLoading(false)
      },
    )
    return () => {
      alive = false
    }
  }, [userId, profileTick])

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }, [])

  const signOut = useCallback(async () => {
    signingOut.current = true
    setExpired(false)
    await supabase.auth.signOut()
  }, [])

  const reloadProfile = useCallback(() => setProfileTick((t) => t + 1), [])

  const value = useMemo<AuthValue>(
    () => ({
      loading: sessionLoading || (!!userId && profileLoading && !profile),
      session,
      profile,
      profileError,
      expired,
      signIn,
      signOut,
      reloadProfile,
    }),
    [sessionLoading, userId, profileLoading, profile, session, profileError, expired, signIn, signOut, reloadProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
