export function ConfigMissing() {
  return (
    <main className="page page-narrow">
      <h1>설정이 필요합니다</h1>
      <p>
        VITE_SUPABASE_URL과 VITE_SUPABASE_PUBLISHABLE_KEY가 없습니다. 로컬은 .env.local, 배포는 Cloudflare 빌드
        변수에 넣어 주세요.
      </p>
    </main>
  )
}
