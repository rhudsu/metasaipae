import { useEffect } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { CircleCheckBig, Images, UserRound, UsersRound } from 'lucide-react'
import { useAuth } from './auth'
import { DEMO } from './lib/supabase'
import Login from './pages/Login'
import Welcome from './pages/Welcome'
import Legal from './pages/Legal'
import NewPassword from './pages/NewPassword'
import Today from './pages/Today'
import GoalForm from './pages/GoalForm'
import GoalDetail from './pages/GoalDetail'
import Feed from './pages/Feed'
import Groups from './pages/Groups'
import GroupDetail from './pages/GroupDetail'
import Invite from './pages/Invite'
import ConnectWidgets from './pages/ConnectWidgets'
import Profile from './pages/Profile'
import ProjectForm from './pages/ProjectForm'
import ProjectDetail from './pages/ProjectDetail'
import People from './pages/People'
import InstallApp from './components/InstallApp'
import SyncStatus from './components/SyncStatus'
import Toasts from './components/Toasts'
import TimerPill from './components/TimerPill'
import Settings from './pages/Settings'
import Organize from './pages/Organize'
import ProfileEdit from './pages/ProfileEdit'

const PENDING_INVITE = 'convite-pendente'
// Só nesta aba: o código dos widgets vale 10 minutos.
const PENDING_WIDGETS = 'widgets-pendente'

export default function App() {
  const { session, user, recovering, needsName } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const code = localStorage.getItem(PENDING_INVITE)
    if (user && code) {
      localStorage.removeItem(PENDING_INVITE)
      navigate(`/convite/${code}`)
    }
    const widgets = sessionStorage.getItem(PENDING_WIDGETS)
    if (user && widgets) {
      sessionStorage.removeItem(PENDING_WIDGETS)
      navigate(`/conectar?codigo=${widgets}`, { replace: true })
    }
  }, [user])

  if (session === undefined) return <div className="center muted" aria-busy="true">Carregando…</div>

  const legal = location.pathname.match(/^\/(privacidade|termos)\/?$/)
  if (legal) return <Legal kind={legal[1]} />

  if (recovering) return <NewPassword />

  if (!user) {
    const m = location.pathname.match(/^\/convite\/(\w+)/)
    if (m) localStorage.setItem(PENDING_INVITE, m[1])
    const widgets = location.pathname === '/conectar' && new URLSearchParams(location.search).get('codigo')
    if (/^\d{6}$/.test(widgets || '')) sessionStorage.setItem(PENDING_WIDGETS, widgets)
    return <Login invited={!!m} />
  }

  if (needsName || (DEMO && location.pathname === '/boas-vindas')) return <Welcome />

  return (
    <div className="app">
      {DEMO && <div className="demo-bar">Demonstração · dados de exemplo</div>}
      <SyncStatus />
      <Toasts />
      <TimerPill />
      <main className="page">
        {!DEMO && <InstallApp />}
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/meta/nova" element={<GoalForm key="nova" />} />
          <Route path="/meta/:id" element={<GoalDetail />} />
          <Route path="/meta/:id/editar" element={<GoalForm key="editar" />} />
          <Route path="/projeto/novo" element={<ProjectForm key="novo" />} />
          <Route path="/projeto/:id" element={<ProjectDetail />} />
          <Route path="/projeto/:id/editar" element={<ProjectForm key="editar" />} />
          <Route path="/feed" element={<Feed />} />
          <Route path="/pessoas" element={<People />} />
          <Route path="/grupos" element={<Groups />} />
          <Route path="/grupo/:id" element={<GroupDetail />} />
          <Route path="/grupo/:groupId/nova-meta" element={<GoalForm key={`grupo${location.search}`} />} />
          <Route path="/convite/:code" element={<Invite />} />
          <Route path="/conectar" element={<ConnectWidgets />} />
          <Route path="/perfil/editar" element={<ProfileEdit />} />
          <Route path="/perfil/:id" element={<Profile />} />
          <Route path="/configuracoes" element={<Settings />} />
          <Route path="/organizar" element={<Organize />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
      <nav className="tabbar" aria-label="Navegação principal">
        <NavLink to="/" end>
          <CircleCheckBig size={22} aria-hidden="true" />Hoje
        </NavLink>
        <NavLink to="/feed">
          <Images size={22} aria-hidden="true" />Feed
        </NavLink>
        <NavLink to="/grupos">
          <UsersRound size={22} aria-hidden="true" />Grupos
        </NavLink>
        <NavLink to={`/perfil/${user.id}`}>
          <UserRound size={22} aria-hidden="true" />Perfil
        </NavLink>
      </nav>
    </div>
  )
}
