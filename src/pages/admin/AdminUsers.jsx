import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../../lib/store.jsx'
import { Icon, Modal, Field, PermPicker, Segmented, Empty } from '../../components/ui.jsx'
import { ALL_PERMS } from '../../lib/perms.js'

const genPw = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint32Array(12)), (n) => a[n % a.length]).join('') }

export default function AdminUsers() {
  const { can, db } = useApp()
  const [tab, setTab] = useState(can('users.manage') ? 'users' : 'roles')
  const [users, setUsers] = useState([]), [roles, setRoles] = useState([]), [loading, setLoading] = useState(true)
  const load = useCallback(async () => { try { const [u, r] = await Promise.all([db.list('profiles'), db.list('roles')]); setUsers(u); setRoles(r) } finally { setLoading(false) } }, [db])
  useEffect(() => { load() }, [load])
  return (
    <>
      <div className="page-head"><div><h1>Users &amp; Roles</h1><p>Create logins, pick a role, then tick exactly which functions each person may use.</p></div></div>
      <div className="toolbar"><Segmented value={tab} onChange={setTab} options={[can('users.manage') && { value: 'users', label: `Users (${users.length})` }, can('roles.manage') && { value: 'roles', label: 'Role templates' }].filter(Boolean)} /></div>
      {loading ? <div className="skeleton" style={{ height: 160, borderRadius: 16 }} /> : tab === 'users' ? <Users users={users} roles={roles} reload={load} /> : <Roles roles={roles} reload={load} />}
    </>
  )
}

function Users({ users, roles, reload }) {
  const { callAdmin, toast, profile, session } = useApp()
  const [edit, setEdit] = useState(null)   // null | 'new' | user
  const toggle = async (u) => { try { await callAdmin({ action: 'update', id: u.id, active: !u.active }); toast(u.active ? 'User disabled' : 'User enabled'); reload() } catch (e) { toast(e.message, 'err') } }
  const del = async (u) => { if (!window.confirm(`Delete the login of ${u.email}? This cannot be undone.`)) return; try { await callAdmin({ action: 'delete', id: u.id }); toast('User deleted'); reload() } catch (e) { toast(e.message, 'err') } }
  const label = (n) => roles.find((r) => r.name === n)?.label || n
  return (
    <>
      <div className="toolbar"><span className="grow" /><button className="btn primary" onClick={() => setEdit('new')}><Icon name="plus" size={16} />New user</button></div>
      <div className="card flush"><div className="tbl-wrap">
        <table className="tbl"><thead><tr><th className="l">User</th><th>Role</th><th>Functions</th><th>Active</th><th className="l">Actions</th></tr></thead>
          <tbody>{users.map((u) => (
            <tr key={u.id}>
              <td><b>{u.full_name || '-'}</b><div className="sm-note">{u.email}</div></td><td className="c"><span className={'tag ' + (u.role === 'admin' ? 'info' : '')}>{label(u.role)}</span></td>
              <td className="c">{u.role === 'admin' ? 'All' : `${(u.permissions || []).length} of ${ALL_PERMS.length}`}</td>
              <td className="c"><button className={'switch ' + (u.active ? 'on' : '')} onClick={() => toggle(u)} disabled={u.id === (session?.user?.id || profile?.id)} title={u.active ? 'Click to disable' : 'Click to enable'} /></td>
              <td><div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><button className="btn sm" onClick={() => setEdit(u)}><Icon name="edit" size={14} />Edit</button>{u.id !== (session?.user?.id || profile?.id) && <button className="btn sm icon ghost danger" onClick={() => del(u)}><Icon name="trash" size={15} /></button>}</div></td>
            </tr>))}</tbody></table>
        {!users.length && <Empty icon="users" title="No users yet">Create the first one.</Empty>}
      </div></div>
      {edit && <UserModal user={edit === 'new' ? null : edit} roles={roles} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload() }} />}
    </>
  )
}

function UserModal({ user, roles, onClose, onSaved }) {
  const { callAdmin, toast, profile } = useApp()
  const [f, setF] = useState({ full_name: user?.full_name || '', email: user?.email || '', password: user ? '' : genPw(), role: user?.role || 'viewer', permissions: user?.permissions || [] })
  const [busy, setBusy] = useState(false)
  const isAdminRole = f.role === 'admin'
  const mine = profile?.role === 'admin'
  const pickRole = (name) => { const r = roles.find((x) => x.name === name); setF((x) => ({ ...x, role: name, permissions: name === 'admin' ? [] : r?.permissions || [] })) }
  const save = async () => {
    setBusy(true)
    try {
      if (user) await callAdmin({ action: 'update', id: user.id, full_name: f.full_name, role: f.role, permissions: isAdminRole ? [] : f.permissions, ...(f.password ? { password: f.password } : {}) })
      else await callAdmin({ action: 'create', email: f.email, password: f.password, full_name: f.full_name, role: f.role, permissions: isAdminRole ? [] : f.permissions })
      toast(user ? 'User updated' : `User created - share the password with ${f.email}`); onSaved()
    } catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} wide title={user ? `Edit ${user.email}` : 'New user'} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={busy || (!user && (!f.email || f.password.length < 8))}>{busy ? <span className="spin" /> : user ? 'Save changes' : 'Create user'}</button></>}>
      <div className="form">
        <Field label="Full name"><input className="input" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
        <Field label="Email (login)"><input className="input" type="email" value={f.email} disabled={!!user} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={user ? 'New password (leave empty to keep)' : 'Password (min 8 characters)'}>
          <div className="row" style={{ flexWrap: 'nowrap' }}><input className="input" style={{ flex: 1 }} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><button type="button" className="btn" onClick={() => setF({ ...f, password: genPw() })}><Icon name="refresh" size={15} />Generate</button></div></Field>
        <Field label="Role template" hint="Picking a role ticks its default functions - you can still change them below">
          <select className="select" value={f.role} onChange={(e) => pickRole(e.target.value)}>{roles.filter((r) => mine || r.name !== 'admin').map((r) => <option key={r.name} value={r.name}>{r.label}</option>)}</select></Field>
      </div>
      <div className="hr" />
      <h4 style={{ marginBottom: 8 }}>Functions this user can use</h4>
      {isAdminRole ? <p className="muted">Administrators can use every function.</p> : <PermPicker value={f.permissions} onChange={(permissions) => setF({ ...f, permissions })} />}
    </Modal>
  )
}

function Roles({ roles, reload }) {
  const { db, toast } = useApp(); const [sel, setSel] = useState(roles.find((r) => r.name !== 'admin')?.name); const [perms, setPerms] = useState(null); const [add, setAdd] = useState(false)
  const role = roles.find((r) => r.name === sel)
  useEffect(() => setPerms(role ? role.permissions || [] : null), [sel, roles]) // eslint-disable-line
  const save = async () => { try { await db.update('roles', role.name, { permissions: perms }, 'Role template saved'); reload() } catch { /* toast */ } }
  const del = async () => { if (window.confirm(`Delete role template "${role.label}"? Users with this role move to Viewer.`)) { try { await db.remove('roles', role.name, 'Role deleted'); setSel('viewer'); reload() } catch { /* toast */ } } }
  return (
    <div className="grid" style={{ gridTemplateColumns: 'minmax(220px,300px) 1fr', alignItems: 'start' }}>
      <div className="card"><h3>Roles</h3>
        {roles.map((r) => <button key={r.name} className={'btn ' + (sel === r.name ? 'primary' : 'ghost')} style={{ display: 'flex', width: '100%', justifyContent: 'flex-start', marginBottom: 6 }} onClick={() => setSel(r.name)}>{r.label}</button>)}
        <button className="btn" style={{ width: '100%' }} onClick={() => setAdd(true)}><Icon name="plus" size={15} />New role</button></div>
      <div className="card">
        {!role ? <Empty icon="users" title="Pick a role">Choose a role on the left.</Empty> : <>
          <div className="row"><h3 className="grow" style={{ margin: 0 }}>{role.label}</h3>{!role.is_system && <button className="btn sm danger" onClick={del}><Icon name="trash" size={14} />Delete</button>}</div>
          <p className="muted">{role.description}. These ticks are the <b>starting point</b> when you give someone this role; each user can still be adjusted individually.</p>
          {role.name === 'admin' ? <p>Administrators always have every function.</p> : <><PermPicker value={perms || []} onChange={setPerms} /><div className="row" style={{ marginTop: 14 }}><button className="btn primary" onClick={save}>Save role template</button></div></>}
        </>}
      </div>
      <NewRole open={add} onClose={() => setAdd(false)} onDone={(n) => { setAdd(false); reload(); setSel(n) }} />
    </div>
  )
}
function NewRole({ open, onClose, onDone }) {
  const { db } = useApp(); const [label, setLabel] = useState(''), [desc, setDesc] = useState('')
  const go = async () => { const name = label.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_'); try { await db.insert('roles', { name, label, description: desc, permissions: ['dashboard.view'], is_system: false }, 'Role created'); setLabel(''); setDesc(''); onDone(name) } catch { /* toast */ } }
  return <Modal open={open} onClose={onClose} title="New role template" footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!label} onClick={go}>Create</button></>}>
    <div className="form" style={{ gridTemplateColumns: '1fr' }}><Field label="Role name"><input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Warehouse Supervisor" /></Field><Field label="Short description"><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} /></Field></div></Modal>
}
