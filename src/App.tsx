import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import { useAuth, useProfile } from './auth/context'
import { AppHeader, Layout } from './components/Layout'
import { ErrorBox, Forbidden, Loading } from './components/States'
import { homePath } from './lib/routes'
import type { Role } from './lib/types'
import { AdminPage } from './pages/AdminPage'
import { ChecklistPage } from './pages/ChecklistPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OrderNewPage } from './pages/OrderNewPage'
import { OrdersPage } from './pages/OrdersPage'
import { PendingPage } from './pages/PendingPage'
import { SalesPage } from './pages/SalesPage'
import { StatusPage } from './pages/StatusPage'

function RequireActive() {
  const { loading, signedIn, profile, profileError, reloadProfile } = useAuth()
  if (loading) {
    return (
      <>
        <AppHeader />
        <main className="page">
          <Loading />
        </main>
      </>
    )
  }
  if (!signedIn) return <Navigate to="/login" replace />
  if (profileError || !profile) {
    return (
      <>
        <AppHeader />
        <main className="page">
          <ErrorBox error={profileError} onRetry={reloadProfile} />
        </main>
      </>
    )
  }
  if (!profile.is_active) return <PendingPage />
  return <Outlet />
}

function RoleGate({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const profile = useProfile()
  return roles.includes(profile.role) ? children : <Forbidden />
}

function Home() {
  const profile = useProfile()
  return <Navigate to={homePath(profile.role)} replace />
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RequireActive />}>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="checklist" element={<ChecklistPage />} />
            <Route path="orders/new" element={<OrderNewPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="sales" element={<SalesPage />} />
            <Route
              path="status"
              element={
                <RoleGate roles={['owner', 'manager']}>
                  <StatusPage />
                </RoleGate>
              }
            />
            <Route
              path="admin"
              element={
                <RoleGate roles={['owner']}>
                  <AdminPage />
                </RoleGate>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
