import { useState } from 'react'
import { useApp } from '../../lib/store.jsx'
import { Icon, Cell } from '../../components/ui.jsx'

function ListEditor({ title, table, keyField, hint }) {
  const { data, db } = useApp(); const [v, setV] = useState('')
  const items = data[table]
  const add = async () => { const name = v.trim(); if (!name || items.some((i) => i.name.toLowerCase() === name.toLowerCase())) return; try { await db.insert(table, { name, sort: Math.max(0, ...items.map((i) => i.sort)) + 1 }, 'Added'); setV('') } catch { /* toast */ } }
  const del = (i) => { if (window.confirm(`Remove "${i.name}" from the list? Existing rows keep their value.`)) db.remove(table, i[keyField], 'Removed') }
  return (
    <div className="card"><h3>{title}</h3>{hint && <p className="sm-note" style={{ marginTop: -6 }}>{hint}</p>}
      <div className="chips">{items.map((i) => <span key={i[keyField]} className="chip">{i.name}<button onClick={() => del(i)} title="Remove"><Icon name="x" size={13} /></button></span>)}</div>
      <div className="row" style={{ marginTop: 12 }}><input className="input" placeholder={`Add ${title.toLowerCase().replace(/s$/, '')}...`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /><button className="btn" onClick={add}><Icon name="plus" size={15} />Add</button></div>
    </div>
  )
}

export default function AdminSettings() {
  const { settings, data, db } = useApp(); const [nt, setNt] = useState({ code: '', label: '', capacity_cbm: 60 })
  const addType = async () => { if (!nt.code.trim()) return; try { await db.insert('container_types', { code: nt.code.trim().toUpperCase(), label: nt.label || nt.code, capacity_cbm: Number(nt.capacity_cbm) || 0, inner_l: 12000, inner_w: 2330, inner_h: 2350, sort: data.container_types.length + 1 }, 'Container type added'); setNt({ code: '', label: '', capacity_cbm: 60 }) } catch { /* toast */ } }
  const delType = (t) => { if (window.confirm(`Delete container type ${t.code}?`)) db.remove('container_types', t.code, 'Deleted') }
  const upd = (t, patch) => db.update('container_types', t.code, patch)
  return (
    <>
      <div className="page-head"><div><h1>Settings</h1><p>Lists used by the dropdowns, container sizes and who may view the site.</p></div></div>
      <div className="grid g-2">
        <div className="card">
          <h3>Public access</h3>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button className={'switch ' + (settings.public_view ? 'on' : '')} onClick={() => db.update('app_settings', 1, { public_view: !settings.public_view }, settings.public_view ? 'Site is now private - login required' : 'Site is now public')} />
            <div><b>{settings.public_view ? 'Anyone with the link can view the site' : 'Only signed-in users can view the site'}</b><div className="sm-note">Viewing only - nobody can change data without the right permission. Turn this off to hide all data from the public.</div></div>
          </div>
          <div className="hr" />
          <div className="form" style={{ gridTemplateColumns: '1fr' }}><label className="field"><span>Site / company name</span><Cell value={settings.company_name} className="input" onCommit={(v) => db.update('app_settings', 1, { company_name: v || 'FGS Live' }, 'Name saved')} /></label></div>
        </div>
        <ListEditor title="Customers" table="customers" keyField="id" hint="Shown in the dropdowns when you add stock, orders and containers." />
        <ListEditor title="Sizes" table="sizes" keyField="name" />
        <ListEditor title="Periods" table="periods" keyField="name" hint="Used by FGS Stock (for example 2025-26)." />
      </div>
      <div className="card flush" style={{ marginTop: 14 }}>
        <div style={{ padding: '16px 18px 0' }}><h3>Container types</h3><p className="sm-note" style={{ marginTop: -6 }}>"Capacity" is the practical CBM you load (used for utilisation %). Inner size in mm is used by the calculator.</p></div>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th className="l">Code</th><th className="l">Name</th><th>Capacity CBM</th><th>Inner L mm</th><th>Inner W mm</th><th>Inner H mm</th><th /></tr></thead>
          <tbody>{data.container_types.map((t) => (
            <tr key={t.code}><td><b>{t.code}</b></td><td><Cell value={t.label} w={200} onCommit={(v) => upd(t, { label: v })} /></td>
              <td><Cell type="number" step="0.1" value={t.capacity_cbm} w={90} onCommit={(v) => upd(t, { capacity_cbm: v })} /></td><td><Cell type="number" value={t.inner_l} w={90} onCommit={(v) => upd(t, { inner_l: v })} /></td><td><Cell type="number" value={t.inner_w} w={90} onCommit={(v) => upd(t, { inner_w: v })} /></td><td><Cell type="number" value={t.inner_h} w={90} onCommit={(v) => upd(t, { inner_h: v })} /></td>
              <td><button className="btn icon ghost sm danger" onClick={() => delType(t)}><Icon name="trash" size={14} /></button></td></tr>))}
            <tr><td><input className="input" style={{ width: 90 }} placeholder="Code" value={nt.code} onChange={(e) => setNt({ ...nt, code: e.target.value })} /></td><td><input className="input" placeholder="Name" value={nt.label} onChange={(e) => setNt({ ...nt, label: e.target.value })} /></td><td><input className="input" type="number" style={{ width: 90 }} value={nt.capacity_cbm} onChange={(e) => setNt({ ...nt, capacity_cbm: e.target.value })} /></td><td colSpan={3} /><td><button className="btn sm" onClick={addType}><Icon name="plus" size={14} />Add</button></td></tr>
          </tbody></table></div>
      </div>
    </>
  )
}
