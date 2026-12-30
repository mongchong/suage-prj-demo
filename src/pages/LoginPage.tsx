import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from '../auth/context'
import { AppHeader } from '../components/Layout'
import { errorMessage } from '../lib/errors'

export function LoginPage() {
  const { session, signIn, expired } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (session) return <Navigate to="/" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(email.trim(), password)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <>
      <AppHeader />
      <main className="page page-narrow">
        <h1>로그인</h1>
        {expired && <p className="notice">로그인이 만료되었습니다. 다시 로그인해 주세요.</p>}
        <form className="stack" onSubmit={submit}>
          <label className="field">
            <span>이메일</span>
            <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span>비밀번호</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p className="notice notice-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? '로그인하는 중…' : '로그인'}
          </button>
        </form>
        <p className="sub">계정은 사장님이 만들어 드립니다. 회원가입은 받지 않습니다.</p>
      </main>
    </>
  )
}
