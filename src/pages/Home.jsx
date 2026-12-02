import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useApp } from '../lib/store.jsx'
import { Icon, Stat, StatusBadge, Progress } from '../components/ui.jsx'
import { buildStockBlocks } from '../lib/calc.js'
import { fdate, fmt, pct } from '../lib/util.js'

export default function Home() {
  const { data, model, settings, can } = useApp()
  const period = data.periods[0]?.name || 'All'
  const { total } = buildStockBlocks(data.fgs_stock, { period })
  const cs = model.containerRows
  const loaded = cs.filter((c) => c.status === 'loaded'), pending = cs.filter((c) => c.status !== 'loaded')
  const upcoming = pending.filter((c) => c.actual_load_date || c.expected_load_date).sort((a, b) => (a.actual_load_date || a.expected_load_date).localeCompare(b.actual_load_date || b.expected_load_date)).slice(0, 6)
  const links = [['/stock', 'FGS Stock', 'Live stock register - ordered, shipped, in store', 'box'], ['/loading', 'Loading Summary', 'Customer-wise loading plan & container status', 'truck'], ['/containers', 'Containers', 'Loaded & pending containers, download in Excel / PDF', 'container'], ['/calculator', 'Loading Calculator', 'CBM, carton packing and 90% plan', 'calc']]
  return (
    <div className="page">
      <motion.div className="hero" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}>
        <h1>{settings.company_name}<br />Stock &amp; Loading, live.</h1>
        <p>Every number on this site comes straight from the admin dashboard and updates the moment something changes - no refresh needed. Download any view as Excel or PDF.</p>
        <div className="row"><Link to="/stock" className="btn primary"><Icon name="box" size={16} />Open FGS Stock</Link><Link to="/containers" className="btn"><Icon name="container" size={16} />Containers</Link>{can('dashboard.view') && <Link to="/admin" className="btn"><Icon name="shield" size={16} />Admin</Link>}</div>
      </motion.div>
      <div className="sp" />
      <h3 style={{ margin: '4px 0 10px' }}>FGS Stock - {period}</h3>
      <div className="grid g-kpi">
        <Stat label="Ordered" value={total.ord} icon="list" sub={`${fmt(buildStockBlocks(data.fgs_stock, { period }).count)} order lines`} />
        <Stat label="Shipped" value={total.ship} icon="truck" tone="green" sub={`${pct(total.ship, total.ord)}% of ordered`} />
        <Stat label="In store" value={total.store} icon="box" tone="cyan" sub={`${total.cbm.toFixed(1)} CBM`} />
        <Stat label="To produce" value={total.bal} icon="chart" tone="amber" sub="ordered - shipped - in store" />
      </div>
      <h3 style={{ margin: '22px 0 10px' }}>Containers</h3>
      <div className="grid g-kpi">
        <Stat label="Total containers" value={cs.length} icon="container" />
        <Stat label="Loaded" value={loaded.length} icon="check" tone="green" sub={`${fmt(loaded.reduce((s, c) => s + c.qty, 0))} pcs`} />
        <Stat label="Pending" value={pending.length} icon="clock" tone="amber" sub={`${fmt(pending.reduce((s, c) => s + c.qty, 0))} pcs planned`} />
        <Stat label="Pending CBM" value={pending.reduce((s, c) => s + c.cbm, 0)} decimals={1} icon="chart" tone="rose" />
      </div>
      <div className="grid g-2" style={{ marginTop: 22 }}>
        <div className="card">
          <h3>Upcoming loading</h3>
          {upcoming.length === 0 && <p className="muted">No loading dates set yet.</p>}
          {upcoming.map((c) => (
            <Link to="/containers" key={c.id} className="row" style={{ padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
              <b style={{ width: 82 }}>{c.code}</b><span className="grow muted">{c.customer} - {fmt(c.qty)} pcs</span>
              <span className="tag info">{c.actual_load_date ? 'Actual ' + fdate(c.actual_load_date) : 'Expected ' + fdate(c.expected_load_date)}</span><StatusBadge status={c.status} />
            </Link>
          ))}
        </div>
        <div className="card">
          <h3>Customers in loading</h3>
          {model.customers.map((c) => (
            <Link to={`/loading/${encodeURIComponent(c.name)}`} key={c.name} style={{ display: 'block', padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="row"><b className="grow">{c.name}</b><span className="muted">{fmt(c.alloc)} / {fmt(c.order)} pcs planned</span></div><Progress value={pct(c.alloc, c.order)} />
            </Link>
          ))}
        </div>
      </div>
      <div className="grid g-3" style={{ marginTop: 22 }}>
        {links.map(([to, t, d, ic], i) => (
          <motion.div key={to} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}>
            <Link to={to} className="linkcard"><span className="ico"><Icon name={ic} size={22} /></span><div><b>{t}</b><span>{d}</span></div></Link>
          </motion.div>
        ))}
      </div>
    </div>
  )
}
