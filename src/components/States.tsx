import type { ReactNode } from 'react'
import { useAuth } from '../auth/context'
import { errorMessage, isExpiredError } from '../lib/errors'

export function Loading({ label = '불러오는 중…' }: { label?: string }) {
  return (
    <p className="state" role="status" aria-live="polite">
      {label}
    </p>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="state state-empty">{children}</p>
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { signOut } = useAuth()
  const expired = isExpiredError(error)
  return (
    <div className="notice notice-error" role="alert">
      <p>{errorMessage(error)}</p>
      {expired ? (
        <button type="button" className="btn" onClick={() => void signOut()}>
          다시 로그인
        </button>
      ) : (
        onRetry && (
          <button type="button" className="btn" onClick={onRetry}>
            다시 시도
          </button>
        )
      )}
    </div>
  )
}

export function Forbidden() {
  return (
    <div className="notice">
      <p>이 화면을 볼 권한이 없습니다.</p>
    </div>
  )
}

export function Flash({ message, tone = 'ok' }: { message: string | null; tone?: 'ok' | 'error' }) {
  if (!message) return null
  return (
    <p className={`notice ${tone === 'ok' ? 'notice-ok' : 'notice-error'}`} role={tone === 'ok' ? 'status' : 'alert'}>
      {message}
    </p>
  )
}
