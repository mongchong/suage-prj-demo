import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Profile } from '../lib/types'

export interface AuthValue {
  /** 세션을 확인하는 중 */
  loading: boolean
  session: Session | null
  profile: Profile | null
  profileError: unknown
  /** 직접 로그아웃하지 않았는데 세션이 끝났을 때 true */
  expired: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  reloadProfile: () => void
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('AuthProvider 안에서만 쓸 수 있습니다')
  return value
}

/** 활성 상태의 프로필이 있어야 쓰는 화면에서 사용한다. */
export function useProfile(): Profile {
  const { profile } = useAuth()
  if (!profile) throw new Error('프로필이 없습니다')
  return profile
}
