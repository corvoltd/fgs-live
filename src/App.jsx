import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useApp } from './lib/store.jsx'
import { Icon, Toasts, Empty, AlertRow } from './components/ui.jsx'
import { cls } from './lib/util.js'

const Home = lazy(() => import('./pages/Home.jsx'))
const FgsStock = lazy(() => import('./pages/FgsStock.jsx'))
const LoadingSummary = lazy(() => import('./pages/LoadingSummary.jsx'))
const Containers = lazy(() => import('./pages/Containers.jsx'))
const Calculator = lazy(() => import('./pages/Calculator.jsx'))
const Admin = lazy(() => import('./pages/admin/AdminLayout.jsx'))

const NAV = [['/', 'Home', 'home'], ['/stock', 'FGS Stock', 'box'], ['/loading', 'Loading Summary', 'truck'], ['/containers', 'Containers', 'container'], ['/calculator', 'Calculator', 'calc']]

function Fallback() {
  return <div className="page"><div className="skeleton" style={{ width: 220, height: 28 }} /><div className="sp" /><div className="grid g-kpi">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 96, borderRadius: 16 }} />)}</div></div>
}

function Bell() {
  const { alerts, can, isStaff } = useApp(); const [open, setOpen] = useState(false); const ref = useRef()
  useEffect(() => { const f = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f) }, [])
  if (!can('notifications.view')) return null
  const ask = () => typeof Notification !== 'undefined' && Notification.requestPermission().then(() => setOpen(false))
  return (
    <div className="bell" ref={ref}>
      <button className="btn icon ghost" onClick={() => setOpen((o) => !o)} title="Loading alerts"><Icon name="bell" />{alerts.length > 0 && <span className="dot">{alerts.length}</span>}</button>
      <AnimatePresence>
        {open && (
          <motion.div className="pop" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <h4 style={{ marginBottom: 8 }}>Loading preparation</h4>
            {alerts.length === 0 && <p className="muted" style={{ margin: '6px 0' }}>Nothing to prepare right now.</p>}
            {alerts.map((a) => <AlertRow key={a.id} a={a} />)}
            {isStaff && <Link to="/admin/containers" className="btn sm" onClick={() => setOpen(false)} style={{ marginTop: 6 }}>Open containers</Link>}
            {typeof Notification !== 'undefined' && Notification.permission !== 'granted' && <button className="btn sm" style={{ marginTop: 6, marginLeft: 6 }} onClick={ask}>Enable browser alerts</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
function TopBar() {
  const { settings, live, profile, session, demo, signOut, isStaff } = useApp()
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark'); const [menu, setMenu] = useState(false)
  const nav = useNavigate(); const loc = useLocation()
  useEffect(() => setMenu(false), [loc.pathname])
  const flip = () => { const t = dark ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('fgs_theme', t); setDark(!dark) }
  return (
    <header className="topbar">
      <div className="topbar-in">
        <Link to="/" className="brand"><span className="logo"><Icon name="container" size={19} /></span>{settings.company_name}</Link>
        <nav className={cls('nav', menu && 'open')}>
          {NAV.map(([to, label, ic]) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
              {({ isActive }) => (<>{isActive && <motion.span layoutId="navpill" className="pill-bg" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}<Icon name={ic} size={16} />{label}</>)}
            </NavLink>
          ))}
        </nav>
        <div className="top-right">
          <div className={cls('live', live && 'on')} title={live ? 'Connected - changes appear instantly' : 'Connecting...'}><i /><span>{demo ? 'Demo' : live ? 'Live' : 'Connecting'}</span></div>
          <Bell />
          <button className="btn icon ghost" onClick={flip} title="Light / dark"><Icon name={dark ? 'sun' : 'moon'} /></button>
          {isStaff && <Link to="/admin" className="btn primary sm"><Icon name="shield" size={15} />Admin</Link>}
          {session || demo ? (
            <button className="btn sm" onClick={() => { signOut(); nav('/') }} title={profile?.email}><Icon name="logout" size={15} />{demo ? 'Exit demo' : 'Sign out'}</button>
          ) : (
            <Link to="/login" className="btn sm">Sign in</Link>
          )}
          <button className="btn icon ghost burger" onClick={() => setMenu((m) => !m)}><Icon name="menu" /></button>
        </div>
      </div>
    </header>
  )
}

export function Login() {
  const { signIn, session, toast, settings } = useApp(); const nav = useNavigate()
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  useEffect(() => { if (session) nav('/admin', { replace: true }) }, [session, nav])
  const go = async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { await signIn(email.trim(), pw); toast('Welcome back') } catch (x) { setErr(x.message || 'Sign in failed') } finally { setBusy(false) } }
  return (
    <div className="login">
      <motion.form className="card" onSubmit={go} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <span className="logo" style={{ width: 46, height: 46 }}><Icon name="container" size={24} /></span>
        <h1>{settings.company_name}</h1><p className="muted" style={{ margin: '0 0 18px' }}>Sign in to the admin dashboard</p>
        <div className="form" style={{ gridTemplateColumns: '1fr' }}>
          <label className="field"><span>Email</span><input className="input" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="field"><span>Password</span><input className="input" type="password" required value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        </div>
        {err && <p style={{ color: 'var(--err)', fontWeight: 600 }}>{err}</p>}
        <button className="btn primary" style={{ width: '100%', marginTop: 16, padding: 11 }} disabled={busy}>{busy ? <span className="spin" /> : 'Sign in'}</button>
        <p className="sm-note center" style={{ marginTop: 14 }}><Link to="/">Back to the site</Link></p>
      </motion.form>
    </div>
  )
}

function Setup() {
  const { startDemo } = useApp()
  return (
    <div className="setup">
      <div className="hero"><h1>FGS Live is almost ready</h1><p>The site is running, but it is not connected to a Supabase database yet. Follow the step-by-step guide in <b>README.md</b> (Part 2 and Part 5), or look around right now in demo mode with your real FGS data.</p>
        <div className="row"><button className="btn primary" onClick={startDemo}><Icon name="zap" size={16} />Open demo mode</button></div></div>
      <div className="card" style={{ marginTop: 16 }}>
        <h3>What is missing?</h3>
        <p className="muted">Two settings: <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>. On GitHub they are added as repository Secrets; on your computer they go in a <code>.env</code> file. Demo mode keeps its changes only inside this browser.</p>
      </div>
    </div>
  )
}

function Gate({ children }) {
  const { hasBackend, demo, settings, session, ready, authReady } = useApp()
  if (!hasBackend && !demo) return <Setup />
  if (!authReady || !ready) return <Fallback />
  if (!settings.public_view && !session && !demo) return <Login />
  return children
}
function AdminGuard({ children }) {
  const { profile, session, demo, authReady, isStaff } = useApp()
  if (!authReady) return <Fallback />
  if (!session && !demo) return <Navigate to="/login" replace />
  if (!profile) return <Fallback />
  if (!isStaff) return <div className="page"><Empty icon="lock" title="No admin access">Your account does not have the "Open Admin Dashboard" function. Ask an administrator to switch it on.</Empty></div>
  return children
}

export default function App() {
  const loc = useLocation(); const { hasBackend, demo } = useApp()
  const top = loc.pathname.split('/')[1]
  return (
    <>
      {top !== 'login' && (hasBackend || demo) && <TopBar />}
      <Suspense fallback={<Fallback />}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={top === 'admin' ? 'admin' : loc.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
            <Routes location={loc}>
              <Route path="/login" element={<Login />} />
              <Route path="/admin/*" element={<AdminGuard><Admin /></AdminGuard>} />
              <Route path="/" element={<Gate><Home /></Gate>} />
              <Route path="/stock" element={<Gate><FgsStock /></Gate>} />
              <Route path="/loading" element={<Gate><LoadingSummary /></Gate>} />
              <Route path="/loading/:customer" element={<Gate><LoadingSummary /></Gate>} />
              <Route path="/containers" element={<Gate><Containers /></Gate>} />
              <Route path="/calculator" element={<Gate><Calculator /></Gate>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </Suspense>
      <Toasts />
    </>
  )
}
