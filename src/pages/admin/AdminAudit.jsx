import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../../lib/store.jsx'
import { supabase } from '../../lib/supabase.js'
import { Empty } from '../../components/ui.jsx'

const SKIP = new Set(['updated_at', 'updated_by', 'to_produce', 'cbm_per_bike', 'loaded_at'])
const TABLE_LABEL = { fgs_stock: 'FGS Stock', incomplete_bikes: 'Incomplete bikes', loading_orders: 'Loading line', containers: 'Container', container_items: 'Container qty', app_settings: 'Settings', roles: 'Role' }
function summary(r) {
  const n = r.new_data || {}, o = r.old_data || {}; const who = n.code || n.model || n.customer || o.code || o.model || o.customer || (r.table_name === 'container_items' ? `container ${n.container_id ?? o.container_id}, line ${n.order_id ?? o.order_id}` : '') || ''
  if (r.op === 'UPDATE') { const ch = Object.keys(n).filter((k) => !SKIP.has(k) && JSON.stringify(n[k]) !== JSON.stringify(o[k])); return `${who}: ` + ch.map((k) => `${k} ${o[k] ?? '-'} -> ${n[k] ?? '-'}`).join(', ') }
  return `${r.op === 'INSERT' ? 'Added' : 'Deleted'} ${who}${r.table_name === 'container_items' ? ` qty ${n.qty ?? o.qty}` : ''}`
}
export default function AdminAudit() {
  const { api } = useApp(); const [rows, setRows] = useState([]), [loading, setLoading] = useState(true), [q, setQ] = useState(''), [t, setT] = useState('All')
  useEffect(() => {
    (async () => {
      try {
        if (api.mode === 'demo') setRows(await api.list('audit_log'))
        else { const { data } = await supabase.from('audit_log').select('*').order('at', { ascending: false }).limit(400); setRows(data || []) }
      } finally { setLoading(false) }
    })()
  }, [api])
  const list = useMemo(() => rows.filter((r) => (t === 'All' || r.table_name === t) && (!q || (r.user_email + summary(r)).toLowerCase().includes(q.toLowerCase()))), [rows, q, t])
  return (
    <>
      <div className="page-head"><div><h1>Activity Log</h1><p>The last 400 changes - who did what, and when.</p></div></div>
      <div className="toolbar"><select className="select" value={t} onChange={(e) => setT(e.target.value)}><option value="All">All areas</option>{Object.entries(TABLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><input className="input" placeholder="Search user or text..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="card flush"><div className="tbl-wrap tall"><table className="tbl"><thead><tr><th className="l">When</th><th className="l">Who</th><th className="l">Area</th><th className="l">What changed</th></tr></thead>
        <tbody>{list.map((r) => <tr key={r.id}><td>{new Date(r.at).toLocaleString()}</td><td>{r.user_email}</td><td><span className="tag">{TABLE_LABEL[r.table_name] || r.table_name}</span></td><td className="wrap">{summary(r)}</td></tr>)}</tbody></table>
        {!loading && !list.length && <Empty icon="list" title="Nothing logged yet">Changes made from the admin dashboard appear here.</Empty>}</div></div>
    </>
  )
}
