import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../lib/data'
import type { Profile } from '../lib/types'
import { AuthContext, type AuthValue } from './context'

/** 목업: 비밀번호 없이 예시 계정을 골라 들어간다. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(() => api.hasSession())
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(signedIn)
  const [profileError, setProfileError] = useState<unknown>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!signedIn) return
    let alive = true
    api.currentProfile().then(
      (p) => {
        if (!alive) return
        setProfile(p)
        setProfileError(null)
        setLoading(false)
        if (!p) setSignedIn(false)
      },
      (e) => {
        if (!alive) return
        setProfileError(e)
        setLoading(false)
      },
    )
    return () => {
      alive = false
    }
  }, [signedIn, tick])

  const signIn = useCallback(async (userId: string) => {
    await api.signIn(userId)
    setLoading(true)
    setSignedIn(true)
    setTick((t) => t + 1)
  }, [])

  const signOut = useCallback(() => {
    api.signOut()
    setSignedIn(false)
    setProfile(null)
  }, [])

  const reloadProfile = useCallback(() => setTick((t) => t + 1), [])

  const value = useMemo<AuthValue>(
    () => ({ loading, signedIn, profile, profileError, signIn, signOut, reloadProfile }),
    [loading, signedIn, profile, profileError, signIn, signOut, reloadProfile],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
