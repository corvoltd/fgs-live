import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useApp } from '../lib/store.jsx'
import { Icon, Segmented, StatusBadge, Progress, DownloadBtn, Empty } from '../components/ui.jsx'
import { fdate, fmt, cls } from '../lib/util.js'
import { cartonText } from '../lib/calc.js'

export default function Containers() {
  const { model, alerts } = useApp()
  const [tab, setTab] = useState('all'), [customer, setCustomer] = useState('All'), [q, setQ] = useState(''), [sel, setSel] = useState(new Set()), [open, setOpen] = useState(null)
  const alertIds = useMemo(() => new Set(alerts.map((a) => a.container.id)), [alerts])
  const counts = useMemo(() => ({ all: model.containerRows.length, pending: model.containerRows.filter((c) => c.status !== 'loaded').length, loaded: model.containerRows.filter((c) => c.status === 'loaded').length }), [model])
  const custs = [...new Set(model.containerRows.map((c) => c.customer))]
  const list = model.containerRows.filter((c) => (tab === 'all' || (tab === 'loaded') === (c.status === 'loaded')) && (customer === 'All' || c.customer === customer) && (!q || (c.code + c.customer + (c.container_no || '')).toLowerCase().includes(q.toLowerCase())))
  const chosen = list.filter((c) => sel.has(c.id))
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allOn = list.length > 0 && list.every((c) => sel.has(c.id))
  const title = tab === 'loaded' ? 'Loaded Containers' : tab === 'pending' ? 'Pending Containers' : 'Containers'
  const dl = (list2, format, mode) => () => import('../lib/exporters.js').then((m) => m.buildContainersFile(list2, { format, mode, title }))
  const ChooseAll = () => setSel(allOn ? new Set() : new Set(list.map((c) => c.id)))
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Containers</h1><p>Tick the containers you want, then download them combined in one file or as separate files.</p></div>
        <div className="row"><button className="btn" onClick={ChooseAll}><Icon name="check" size={16} />{allOn ? 'Clear selection' : `Select all ${list.length} shown`}</button></div>
      </div>
      <div className="toolbar">
        <Segmented value={tab} onChange={(v) => { setTab(v); setSel(new Set()) }} options={[{ value: 'all', label: `All (${counts.all})` }, { value: 'pending', label: `Pending (${counts.pending})` }, { value: 'loaded', label: `Loaded (${counts.loaded})` }]} />
        <select className="select" value={customer} onChange={(e) => setCustomer(e.target.value)}><option value="All">All customers</option>{custs.map((c) => <option key={c}>{c}</option>)}</select>
        <div className="search"><Icon name="search" size={15} /><input className="input" placeholder="Search container..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      {!list.length && <Empty icon="container" title="No containers here">Change the tab or filters.</Empty>}
      <div className="grid g-3">
        {list.map((c, i) => (
          <motion.div key={c.id} layout className={cls('ctn', sel.has(c.id) && 'sel')} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.02 }}>
            <div className="ctn-head">
              <input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} aria-label={'Select ' + c.code} />
              <h4 className="grow">{c.code} <span className="muted" style={{ fontWeight: 500 }}>{c.customer}</span></h4><StatusBadge status={c.status} />
            </div>
            {alertIds.has(c.id) && <div style={{ marginTop: 8 }}><span className="tag warn"><Icon name="bell" size={11} /> Prepare for loading</span></div>}
            <div className="dates"><div><span>Expected</span><b>{fdate(c.expected_load_date) || '-'}</b></div><div><span>Actual</span><b>{fdate(c.actual_load_date) || '-'}</b></div><div><span>Final</span><b>{fdate(c.final_load_date) || '-'}</b></div></div>
            <div className="row"><b>{fmt(c.qty)} pcs</b><span className="muted">{c.cbm.toFixed(2)} / {c.capacity} CBM</span><span className="tag">{c.type_code}</span><span className="grow" /><b>{Math.round(c.util)}%</b></div>
            <Progress value={c.util} />
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn sm ghost" onClick={() => setOpen(open === c.id ? null : c.id)}><Icon name="list" size={14} />{open === c.id ? 'Hide' : 'Items'} ({c.lineCount})</button>
              <span className="grow" /><DownloadBtn label="" icon="file" kind="ghost sm" build={dl([c], 'xlsx', 'combined')} title="Excel" /><DownloadBtn label="" icon="download" kind="ghost sm" build={dl([c], 'pdf', 'combined')} title="PDF" />
            </div>
            <AnimatePresence>
              {open === c.id && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                  <div className="tbl-wrap" style={{ marginTop: 10, maxHeight: 260 }}>
                    <table className="tbl"><thead><tr><th className="l">Model</th><th>Size</th><th>Qty</th><th>CBM</th></tr></thead>
                      <tbody>{c.lines.map((l) => <tr key={l.id}><td>{l.order.model} <span className="muted">{l.order.color}</span><br /><span className="sm-note">{l.order.pc_no} #{l.order.seq} - {cartonText(l.order)}</span></td><td className="c">{l.order.size}</td><td className="n">{l.qty}</td><td className="n">{l.cbm.toFixed(2)}</td></tr>)}
                        {!c.lines.length && <tr><td colSpan={4} className="muted center">No items planned yet</td></tr>}</tbody></table>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>
      <AnimatePresence>
        {chosen.length > 0 && (
          <motion.div className="bulk" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }}>
            <b>{chosen.length} selected - {fmt(chosen.reduce((s, c) => s + c.qty, 0))} pcs - {chosen.reduce((s, c) => s + c.cbm, 0).toFixed(1)} CBM</b>
            <DownloadBtn label="Excel combined" icon="file" build={dl(chosen, 'xlsx', 'combined')} />
            <DownloadBtn label="PDF combined" icon="download" build={dl(chosen, 'pdf', 'combined')} />
            <DownloadBtn label="Excel separate (ZIP)" icon="file" build={dl(chosen, 'xlsx', 'separate')} disabled={chosen.length < 2} />
            <DownloadBtn label="PDF separate (ZIP)" icon="download" build={dl(chosen, 'pdf', 'separate')} disabled={chosen.length < 2} />
            <button className="btn icon" onClick={() => setSel(new Set())} title="Clear"><Icon name="x" /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
