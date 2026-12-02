import { Link } from 'react-router-dom'
import { useApp } from '../../lib/store.jsx'
import { Stat, Icon, AlertRow } from '../../components/ui.jsx'
import { buildStockBlocks } from '../../lib/calc.js'
import { fdate, fmt } from '../../lib/util.js'

export default function Overview() {
  const { data, model, alerts, can, profile, demo, api } = useApp()
  const period = data.periods[0]?.name || 'All'
  const { total } = buildStockBlocks(data.fgs_stock, { period })
  const cs = model.containerRows
  const next = cs.filter((c) => c.status !== 'loaded' && (c.actual_load_date || c.expected_load_date)).sort((a, b) => (a.actual_load_date || a.expected_load_date).localeCompare(b.actual_load_date || b.expected_load_date)).slice(0, 5)
  const noDate = cs.filter((c) => c.status === 'done' && !c.actual_load_date).length
  const quick = [['stock', 'Edit FGS Stock', 'box', can('stock.edit')], ['loading', 'Loading plan', 'truck', can('loading.edit')], ['containers', 'Containers & dates', 'container', can('container.manage')], ['users', 'Users & permissions', 'users', can('users.manage')]].filter((x) => x[3])
  return (
    <>
      <div className="page-head"><div><h1>Hello, {profile?.full_name?.split(' ')[0] || 'there'}</h1><p>Everything you change here appears on the public site instantly.</p></div></div>
      {demo && <div className="alert tomorrow"><Icon name="info" size={20} /><div className="grow"><b>Demo mode</b><span>You are using sample data stored only in this browser. <button className="btn sm" onClick={() => api.reset()}>Reset demo data</button></span></div></div>}
      {can('notifications.view') && alerts.map((a) => <AlertRow key={a.id} a={a} />)}
      {can('notifications.view') && noDate > 0 && <div className="alert tomorrow"><Icon name="calendar" size={20} /><div className="grow"><b>{noDate} "Plan Done" container(s) have no actual loading date</b><span>Set the actual date so the 1-day-before reminder works. <Link to="/admin/containers" style={{ textDecoration: 'underline' }}>Open containers</Link></span></div></div>}
      <div className="grid g-kpi" style={{ marginTop: 14 }}>
        <Stat label={`In store (${period})`} value={total.store} icon="box" tone="cyan" sub={`${total.cbm.toFixed(1)} CBM`} />
        <Stat label="To produce" value={total.bal} icon="chart" tone="amber" />
        <Stat label="Pending containers" value={cs.filter((c) => c.status !== 'loaded').length} icon="clock" tone="rose" />
        <Stat label="Loaded containers" value={cs.filter((c) => c.status === 'loaded').length} icon="check" tone="green" />
      </div>
      <div className="grid g-2" style={{ marginTop: 18 }}>
        <div className="card"><h3>Next loadings</h3>
          {!next.length && <p className="muted">No dates set. Open Containers and set expected / actual dates.</p>}
          {next.map((c) => <div key={c.id} className="row" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}><b style={{ width: 80 }}>{c.code}</b><span className="grow muted">{c.customer} - {fmt(c.qty)} pcs</span><span className="tag info">{fdate(c.actual_load_date || c.expected_load_date)}</span></div>)}
        </div>
        <div className="card"><h3>Quick actions</h3><div className="grid" style={{ gap: 8 }}>
          {quick.map(([to, l, ic]) => <Link key={to} to={'/admin/' + to} className="btn" style={{ justifyContent: 'flex-start' }}><Icon name={ic} size={16} />{l}</Link>)}
          <Link to="/" className="btn" style={{ justifyContent: 'flex-start' }}><Icon name="eye" size={16} />View the public site</Link></div></div>
      </div>
    </>
  )
}
