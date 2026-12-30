import { useState } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from '../auth/context'
import { AppHeader } from '../components/Layout'
import { ErrorBox, Loading } from '../components/States'
import { api } from '../lib/data'
import { errorMessage } from '../lib/errors'
import { ROLE_LABEL } from '../lib/types'
import { useAsync } from '../lib/useAsync'

/** 목업 로그인: 예시 계정을 골라 들어간다. 실제 버전에서는 이메일과 비밀번호로 바뀐다. */
export function LoginPage() {
  const { signedIn, signIn } = useAuth()
  const accounts = useAsync(() => api.demoAccounts(), [])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (signedIn) return <Navigate to="/" replace />

  async function enter(userId: string) {
    setBusy(userId)
    setError(null)
    try {
      await signIn(userId)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(null)
    }
  }

  function reset() {
    if (!window.confirm('예시 데이터를 처음 상태로 되돌릴까요? 이 브라우저에서 입력한 내용이 지워집니다.')) return
    api.reset()
    accounts.reload()
  }

  return (
    <>
      <AppHeader />
      <main className="page page-narrow">
        <h1>예시 계정으로 들어가기</h1>
        <p className="notice">
          화면을 눌러 보기 위한 목업입니다. 모든 데이터는 가상이며 이 브라우저에만 저장됩니다. 실제 버전에서는 이메일과
          비밀번호로 로그인합니다.
        </p>
        {accounts.error ? (
          <ErrorBox error={accounts.error} onRetry={accounts.reload} />
        ) : !accounts.data ? (
          <Loading />
        ) : (
          <ul className="account-list">
            {accounts.data.map((a) => (
              <li key={a.id}>
                <button type="button" className="account-btn" disabled={busy !== null} onClick={() => void enter(a.id)}>
                  <strong>{a.display_name}</strong>
                  <span>
                    {a.is_active ? ROLE_LABEL[a.role] : '승인 대기'}
                    {a.storeName ? ` · ${a.storeName}` : a.role === 'owner' && a.is_active ? ' · 모든 매장' : ''}
                  </span>
                  <small>{a.email}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p className="notice notice-error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-block" onClick={reset}>
          예시 데이터 처음으로 되돌리기
        </button>
      </main>
    </>
  )
}
