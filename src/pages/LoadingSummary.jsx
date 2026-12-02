import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useApp } from '../lib/store.jsx'
import { Icon, Stat, StatusBadge, Progress, DownloadBtn, Empty } from '../components/ui.jsx'
import { customerBundle } from '../lib/exporters.js'
import { cartonText } from '../lib/calc.js'
import { fdate, fmt, fmtDash, fmt2, pct, cls } from '../lib/util.js'

const dateOf = (c) => (c.status === 'loaded' ? c.final_load_date : c.actual_load_date || c.expected_load_date)
const dateLabel = (c) => (c.status === 'loaded' ? 'Loaded' : c.actual_load_date ? 'Actual' : c.expected_load_date ? 'Expected' : '')

export default function LoadingSummary() {
  const { model } = useApp(); const { customer } = useParams(); const nav = useNavigate()
  const names = model.customers.map((c) => c.name)
  const name = customer ? decodeURIComponent(customer) : null
  const full = (fmtx) => () => import('../lib/exporters.js').then((m) => (fmtx === 'xlsx' ? m.buildLoadingXlsx(model, names, { full: true }) : m.buildLoadingPdf(model, names)))
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Loading Summary{name ? ` - ${name}` : ''}</h1><p>{name ? 'Order lines, quantity in every container and container status.' : 'Customer-wise loading plan. Pick a customer to see the details.'}</p></div>
        <div className="row">
          {name && <><DownloadBtn label={`${name} Excel`} icon="file" kind="primary" build={() => import('../lib/exporters.js').then((m) => m.buildLoadingXlsx(model, [name]))} /><DownloadBtn label={`${name} PDF`} build={() => import('../lib/exporters.js').then((m) => m.buildLoadingPdf(model, [name]))} /></>}
          <DownloadBtn label="Full - all customers Excel" icon="file" kind={name ? 'ghost' : 'primary'} build={full('xlsx')} disabled={!names.length} />
          <DownloadBtn label="Full PDF" build={full('pdf')} disabled={!names.length} />
        </div>
      </div>
      <div className="toolbar">
        <div className="seg"><button className={cls(!name && 'on')} onClick={() => nav('/loading')}><span>Overview</span></button>
          {names.map((n) => <button key={n} className={cls(name === n && 'on')} onClick={() => nav('/loading/' + encodeURIComponent(n))}><span>{n}</span></button>)}</div>
      </div>
      {!names.length && <Empty icon="truck" title="No loading plan yet">Add order lines and containers from the admin dashboard.</Empty>}
      {!name ? (
        <div className="grid g-3">
          {model.customers.map((c, i) => (
            <motion.div key={c.name} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Link to={'/loading/' + encodeURIComponent(c.name)} className="ccard">
                <div className="row"><h4 className="grow">{c.name}</h4><span className="tag">{c.lines} lines</span></div>
                <div className="kv"><div><b>{fmt(c.order)}</b><span>Ordered</span></div><div><b>{fmt(c.alloc)}</b><span>In plan</span></div><div><b>{fmt(c.bal)}</b><span>Balance</span></div></div>
                <Progress value={pct(c.alloc, c.order)} />
                <div className="row" style={{ marginTop: 10 }}>
                  <span className="badge s-loaded"><i />{c.containers.loaded} loaded</span><span className="badge s-done"><i />{c.containers.done} done</span><span className="badge s-planned"><i />{c.containers.planned} planned</span>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      ) : <Detail name={name} />}
    </div>
  )
}

function Detail({ name }) {
  const { model } = useApp()
  const b = useMemo(() => customerBundle(model, name), [model, name])
  const s = b.s
  const colTot = b.containers.map((c) => b.orders.reduce((x, o) => x + b.qtyOf(o, c), 0))
  if (!b.orders.length && !b.containers.length) return <Empty icon="search" title="Customer not found">No loading data for {name}.</Empty>
  return (
    <>
      <div className="grid g-kpi">
        <Stat label="Order qty" value={s.order} icon="list" sub={`${s.lines} lines`} />
        <Stat label="Planned in containers" value={s.alloc} icon="container" tone="cyan" sub={`${pct(s.alloc, s.order)}% of order`} />
        <Stat label="Loaded" value={s.loaded} icon="check" tone="green" sub={`${s.containers.loaded} containers`} />
        <Stat label="Pending" value={s.pending} icon="clock" tone="amber" sub={`${s.containers.done + s.containers.planned} containers`} />
        <Stat label="Balance" value={s.bal} icon="chart" tone="rose" sub="order - planned" />
      </div>
      <div className="sp" />
      <div className="card flush">
        <div className="tbl-wrap tall">
          <table className="tbl">
            <thead>
              <tr><th className="l stk" rowSpan={3}>PC / Seq</th><th className="l" rowSpan={3}>Model</th><th rowSpan={3}>Color</th><th rowSpan={3}>Size</th><th rowSpan={3}>Carton</th><th rowSpan={3}>CBM/Bk</th><th rowSpan={3}>Order</th><th rowSpan={3}>Plan</th><th rowSpan={3}>In FGS</th><th rowSpan={3}>Alloc.</th><th rowSpan={3}>Balance</th>
                {b.containers.map((c) => <th key={c.id} style={{ background: 'var(--primary)', minWidth: 84 }}>{c.code}</th>)}</tr>
              <tr>{b.containers.map((c) => <th key={c.id} style={{ top: 34, background: 'var(--card2)', padding: 4 }}><StatusBadge status={c.status} /></th>)}</tr>
              <tr>{b.containers.map((c) => <th key={c.id} style={{ top: 66, background: 'var(--card2)', color: 'var(--muted)', fontSize: 11 }}>{dateOf(c) ? `${dateLabel(c)} ${fdate(dateOf(c)).slice(0, 6)}` : '-'}</th>)}</tr>
            </thead>
            <tbody>
              {b.orders.map((o) => (
                <tr key={o.id}>
                  <td className="stk"><b>{o.pc_no}</b> <span className="muted">#{o.seq}</span></td><td>{o.model}</td><td className="c">{o.color}</td><td className="c">{o.size}</td><td className="c muted">{cartonText(o)}</td><td className="n">{o.cbm_per_bike.toFixed(3)}</td>
                  <td className="n">{fmtDash(o.order_qty)}</td><td className="n">{fmtDash(o.plan_qty)}</td><td className="n">{fmtDash(o.qty_in_fgs)}</td><td className="n"><b>{fmtDash(o.alloc)}</b></td><td className={cls('n', o.bal_total < 0 ? 'neg' : o.bal_total === 0 ? 'pos' : '')}>{fmtDash(o.bal_total)}</td>
                  {b.containers.map((c) => { const q = b.qtyOf(o, c); return <td key={c.id} className="c" style={q ? { fontWeight: 800, background: c.status === 'loaded' ? 'color-mix(in srgb,var(--ok) 14%,var(--card))' : 'color-mix(in srgb,var(--primary) 9%,var(--card))' } : undefined}>{q || ''}</td> })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td className="stk">TOTAL</td><td colSpan={5} /><td className="n">{fmt(s.order)}</td><td className="n">{fmt(s.plan)}</td><td /><td className="n">{fmt(s.alloc)}</td><td className="n">{fmt(s.bal)}</td>{colTot.map((q, i) => <td key={i} className="c">{fmt(q)}</td>)}</tr>
              <tr><td className="stk">CBM</td><td colSpan={9} /><td className="n">{fmt2(s.cbm)}</td>{b.containers.map((c) => <td key={c.id} className="c">{c.cbm.toFixed(1)}</td>)}</tr>
            </tfoot>
          </table>
        </div>
      </div>
      <h3 style={{ margin: '22px 0 10px' }}>Containers</h3>
      <div className="grid g-3">
        {b.containers.map((c) => (
          <div className="ctn" key={c.id}>
            <div className="ctn-head"><h4 className="grow">{c.code}</h4><span className="tag">{c.type_code}</span><StatusBadge status={c.status} /></div>
            <div className="dates"><div><span>Expected</span><b>{fdate(c.expected_load_date) || '-'}</b></div><div><span>Actual</span><b>{fdate(c.actual_load_date) || '-'}</b></div><div><span>Final</span><b>{fdate(c.final_load_date) || '-'}</b></div></div>
            <div className="row"><b>{fmt(c.qty)} pcs</b><span className="muted">{c.cbm.toFixed(2)} CBM</span><span className="grow" /><span className="muted">{Math.round(c.util)}%</span></div><Progress value={c.util} />
          </div>
        ))}
      </div>
    </>
  )
}
