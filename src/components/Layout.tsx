import { NavLink, Outlet } from 'react-router'
import { useAuth, useProfile } from '../auth/context'
import { ROLE_LABEL, type Role } from '../lib/types'

const LINKS: { to: string; label: string; roles: Role[] }[] = [
  { to: '/status', label: '지점 현황', roles: ['owner', 'manager'] },
  { to: '/checklist', label: '체크리스트', roles: ['owner', 'manager', 'staff'] },
  { to: '/orders/new', label: '발주 요청', roles: ['owner', 'manager', 'staff'] },
  { to: '/orders', label: '발주 내역', roles: ['owner', 'manager', 'staff'] },
  { to: '/sales', label: '매출 보고', roles: ['owner', 'manager', 'staff'] },
  { to: '/admin', label: '관리', roles: ['owner'] },
]

export function AppHeader() {
  const { profile, signOut } = useAuth()
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <span className="app-name">지점관리 (시범용)</span>
        <span className="mock-tag">목업</span>
        {profile && (
          <button type="button" className="header-btn" onClick={signOut}>
            로그아웃
          </button>
        )}
      </div>
    </header>
  )
}

export function Layout() {
  const profile = useProfile()
  const links = LINKS.filter((l) => l.roles.includes(profile.role))
  return (
    <>
      <AppHeader />
      <div className="who">
        {profile.display_name} · {ROLE_LABEL[profile.role]}
        {profile.stores?.name ? ` · ${profile.stores.name}` : ''}
      </div>
      <nav className="app-nav" aria-label="메뉴">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
            {l.label}
          </NavLink>
        ))}
      </nav>
      <main className="page">
        <Outlet />
      </main>
    </>
  )
}
