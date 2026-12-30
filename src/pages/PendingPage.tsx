import { useAuth } from '../auth/context'
import { AppHeader } from '../components/Layout'

export function PendingPage() {
  const { profile, reloadProfile } = useAuth()
  return (
    <>
      <AppHeader />
      <main className="page page-narrow">
        <h1>사장님 승인을 기다리고 있습니다</h1>
        <p>
          {profile?.display_name ? `${profile.display_name}님, ` : ''}사장님이 매장과 역할을 정해 주시면 사용할 수 있습니다.
        </p>
        <button type="button" className="btn" onClick={reloadProfile}>
          다시 확인
        </button>
      </main>
    </>
  )
}
