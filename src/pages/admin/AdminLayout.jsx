import { lazy, Suspense } from 'react'
import { NavLink, Route, Routes, Navigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useApp } from '../../lib/store.jsx'
import { Icon, Empty } from '../../components/ui.jsx'

const Overview = lazy(() => import('./AdminOverview.jsx'))
const AdminStock = lazy(() => import('./AdminStock.jsx'))
const AdminLoading = lazy(() => import('./AdminLoading.jsx'))
const AdminContainers = lazy(() => import('./AdminContainers.jsx'))
const AdminUsers = lazy(() => import('./AdminUsers.jsx'))
const AdminSettings = lazy(() => import('./AdminSettings.jsx'))
const AdminAudit = lazy(() => import('./AdminAudit.jsx'))

export default function AdminLayout() {
  const { can, alerts, profile, demo } = useApp()
  const items = [
    ['', 'Overview', 'home', true, 'Main'],
    ['stock', 'FGS Stock', 'box', can('stock.edit') || can('incomplete.manage'), 'Data'],
    ['loading', 'Loading Plan', 'truck', can('loading.edit'), 'Data'],
    ['containers', 'Containers', 'container', can('container.manage') || can('container.finalize'), 'Data'],
    ['users', 'Users & Roles', 'users', can('users.manage') || can('roles.manage'), 'System'],
    ['settings', 'Settings', 'settings', can('settings.manage'), 'System'],
    ['audit', 'Activity Log', 'list', can('audit.view'), 'System'],
  ].filter((x) => x[3])
  let last = ''
  return (
    <div className="admin">
      <aside className="side">
        {items.map(([to, label, ic, , grp]) => {
          const h = grp !== last ? <h6 key={'h' + grp}>{grp}</h6> : null; last = grp
          return [h, (
            <NavLink key={to} to={'/admin' + (to ? '/' + to : '')} end={to === ''} className={({ isActive }) => (isActive ? 'active' : '')}>
              <Icon name={ic} size={17} />{label}{to === 'containers' && alerts.length > 0 && can('notifications.view') && <span className="count">{alerts.length}</span>}
            </NavLink>
          )]
        })}
        <div className="sm-note" style={{ padding: '18px 12px' }}>Signed in as<br /><b style={{ color: 'var(--text)' }}>{profile?.full_name || profile?.email}</b><br />{profile?.role}{demo && ' (demo)'}</div>
      </aside>
      <main className="admin-main">
        <Suspense fallback={<div className="skeleton" style={{ height: 200, borderRadius: 16 }} />}>
          <Routes>
            <Route index element={<Overview />} />
            <Route path="stock" element={can('stock.edit') || can('incomplete.manage') ? <AdminStock /> : <Denied />} />
            <Route path="loading" element={can('loading.edit') ? <AdminLoading /> : <Denied />} />
            <Route path="containers" element={can('container.manage') || can('container.finalize') ? <AdminContainers /> : <Denied />} />
            <Route path="users" element={can('users.manage') || can('roles.manage') ? <AdminUsers /> : <Denied />} />
            <Route path="settings" element={can('settings.manage') ? <AdminSettings /> : <Denied />} />
            <Route path="audit" element={can('audit.view') ? <AdminAudit /> : <Denied />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  )
}
const Denied = () => <Empty icon="lock" title="Not allowed">Your account does not have this function. Ask an administrator.</Empty>
