import { useMemo, useState } from 'react'
import { useApp } from '../lib/store.jsx'
import { Icon, Segmented, DownloadBtn, Empty } from '../components/ui.jsx'
import { buildStockBlocks } from '../lib/calc.js'
import { fmt, fmtDash, fmt2, fmt2Dash } from '../lib/util.js'

export default function FgsStock() {
  const { data } = useApp()
  const [pickedPeriod, setPeriod] = useState(null), [customer, setCustomer] = useState('All'), [q, setQ] = useState('')
  const period = pickedPeriod ?? (data.periods[0]?.name || 'All')
  const view = useMemo(() => buildStockBlocks(data.fgs_stock, { period, customer, q }), [data.fgs_stock, period, customer, q])
  const custs = useMemo(() => [...new Set(data.fgs_stock.filter((r) => period === 'All' || r.period === period).map((r) => r.customer))], [data.fgs_stock, period])
  const exp = (fn) => () => import('../lib/exporters.js').then((m) => m[fn](view, { period, customer }))
  let lastPeriod = null
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>FGS Stock</h1><p>Orders vs shipped vs in store - {view.count} lines{q || customer !== 'All' ? ' (filtered)' : ''}. Updates live.</p></div>
        <div className="row"><DownloadBtn label="Excel" icon="file" kind="primary" build={exp('buildStockXlsx')} disabled={!view.count} /><DownloadBtn label="PDF" icon="download" build={exp('buildStockPdf')} disabled={!view.count} /></div>
      </div>
      <div className="toolbar">
        <Segmented value={period} onChange={(v) => { setPeriod(v); setCustomer('All') }} options={['All', ...data.periods.map((p) => p.name)]} />
        <select className="select" value={customer} onChange={(e) => setCustomer(e.target.value)}><option value="All">All customers</option>{custs.map((c) => <option key={c}>{c}</option>)}</select>
        <div className="search"><Icon name="search" size={15} /><input className="input" placeholder="Search model, SC, remarks..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <div className="card flush">
        <div className="tbl-wrap tall">
          <table className="tbl">
            <thead><tr><th className="l">Cust</th><th>Sc</th><th>Seq</th><th className="l">Model</th><th>Size</th><th>Ord Qty</th><th>Shipped Qty</th><th>Qty in Store</th><th>Balance to Produce</th><th>Approx CBM</th><th className="l">Remarks</th><th className="l">Remarks 2</th></tr></thead>
            <tbody>
              {view.blocks.map((b) => {
                const band = period === 'All' && b.period !== lastPeriod; lastPeriod = b.period
                return [
                  band && <tr key={'p' + b.key} className="band"><td colSpan={12}>PERIOD {b.period}</td></tr>,
                  ...b.rows.map((r, i) => (
                    <tr key={r.id}><td className="cust">{i === 0 ? r.customer : ''}</td><td className="c">{r.showSc ? r.sc : ''}</td><td className="c">{r.seq}</td><td>{r.model}</td><td className="c">{r.size}</td>
                      <td className="n">{fmtDash(r.ord_qty)}</td><td className="n">{fmtDash(r.shipped_qty)}</td><td className="n">{fmtDash(r.in_store_qty)}</td><td className={'n ' + (r.bal < 0 ? 'neg' : '')}>{fmtDash(r.bal)}</td><td className="n">{fmt2Dash(r.approx_cbm)}</td><td>{r.remarks}</td><td>{r.remarks2}</td></tr>
                  )),
                  <tr key={'s' + b.key} className="sub"><td /><td /><td /><td>Subtotal {b.customer}</td><td /><td className="n">{fmt(b.totals.ord)}</td><td className="n">{fmt(b.totals.ship)}</td><td className="n">{fmt(b.totals.store)}</td><td className="n">{fmt(b.totals.bal)}</td><td className="n">{fmt2(b.totals.cbm)}</td><td /><td /></tr>,
                ]
              })}
              {view.count > 0 && <tr className="tot"><td>Total</td><td /><td /><td /><td /><td className="n">{fmt(view.total.ord)}</td><td className="n">{fmt(view.total.ship)}</td><td className="n">{fmt(view.total.store)}</td><td className="n">{fmt(view.total.bal)}</td><td className="n">{fmt2(view.total.cbm)}</td><td /><td /></tr>}
            </tbody>
          </table>
          {!view.count && <Empty icon="search" title="Nothing found">Try another period, customer or search word.</Empty>}
        </div>
      </div>
    </div>
  )
}
