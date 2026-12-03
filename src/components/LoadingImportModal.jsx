import { useMemo, useState, useEffect } from 'react'
import { useApp } from '../lib/store.jsx'
import { Modal, Field, DownloadBtn, StatusBadge, Icon } from './ui.jsx'
import { useCustomerNames } from './ContainerModals.jsx'
import { parseLoadingFile, planImport, applyImport, buildLoadingTemplate, guessCustomer } from '../lib/importLoading.js'
import { fmt } from '../lib/util.js'

const readBuffer = (file) => (file.arrayBuffer ? file.arrayBuffer() : new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsArrayBuffer(file) }))
const FIELD_LABEL = { model: 'Model', color: 'Color', size: 'Size', carton_l: 'Carton', carton_w: 'Carton', carton_h: 'Carton', order_qty: 'Order', plan_qty: 'Plan', qty_in_fgs: 'In FGS', production_bal: 'Prod. bal' }

export default function LoadingImportModal({ open, onClose, customer }) {
  const { data, db, can, toast } = useApp(); const customers = useCustomerNames()
  const [buf, setBuf] = useState(null), [fileName, setFileName] = useState(''), [parsed, setParsed] = useState(null), [err, setErr] = useState('')
  const [cust, setCust] = useState(''), [opts, setOpts] = useState({ zeroBlanks: false, updateStatus: false }), [busy, setBusy] = useState(false), [progress, setProgress] = useState('')
  useEffect(() => { if (open) { setBuf(null); setParsed(null); setErr(''); setFileName(''); setCust(''); setOpts({ zeroBlanks: false, updateStatus: false }); setProgress('') } }, [open]) // eslint-disable-line

  const load = async (buffer, sheet, name = fileName) => {
    setErr('')
    try {
      const p = await parseLoadingFile(buffer, { sheet }); setParsed(p)
      if (!sheet) setCust(guessCustomer(p, name, customers))          // never silently fall back to the open tab
    } catch (e) { setParsed(null); setErr(e.message) }
  }
  const pick = async (e) => {
    const f = e.target.files[0]; if (!f) return
    setFileName(f.name); const b = await readBuffer(f); setBuf(b); await load(b, undefined, f.name)
  }

  const plan = useMemo(() => (parsed && cust ? planImport(parsed, {
    customer: cust, orders: data.loading_orders, containers: data.containers, items: data.container_items, types: data.container_types,
    canFinalize: can('container.finalize'), canCreateContainers: can('container.manage'),
  }, opts) : null), [parsed, cust, opts, data.loading_orders, data.containers, data.container_items, data.container_types, can])

  const go = async () => {
    setBusy(true)
    try {
      const mx = (rows) => Math.max(0, ...rows.map((r) => Number(r.sort_order) || 0)) + 1
      await applyImport(plan, db, { nextOrderSort: mx(data.loading_orders), nextContainerSort: mx(data.containers) }, setProgress)
      toast(`Import finished: ${plan.stats.newLines} new line(s), ${plan.stats.changedLines} updated, ${plan.stats.qtyAdd + plan.stats.qtyChange + plan.stats.qtyRemove} quantity change(s)`)
      onClose()
    } catch (e) { setErr((e.message || 'Import stopped') + ' - nothing is lost; fix the problem and run the same import again (it only applies what is still missing).') } finally { setBusy(false); setProgress('') }
  }
  const s = plan?.stats
  const shown = plan ? plan.lineRows.filter((l) => l.status !== 'same').slice(0, 12) : []
  return (
    <Modal open={open} onClose={onClose} wide title="Import loading plan from Excel"
      footer={<><button className="btn" onClick={onClose} disabled={busy}>Close</button>
        <button className="btn primary" onClick={go} disabled={!plan || busy || s.nothing}>{busy ? <><span className="spin" /> {progress || 'Importing...'}</> : s?.nothing ? 'Nothing to import' : 'Import now'}</button></>}>
      <p style={{ marginTop: 0 }} className="muted">
        Works with your old loading sheets (Sportano / PCM layout) and with Excel files downloaded from this site.
        <b> Safe by design:</b> it only <b>adds new</b> things and <b>updates changed</b> values. Anything not in the file is left exactly as it is, and nothing is ever deleted.
      </p>
      <div className="form">
        <Field label="1. Choose the .xlsx file"><input className="input" type="file" accept=".xlsx" onChange={pick} /></Field>
        <Field label="2. Customer these lines belong to" hint={!parsed ? '' : !cust ? 'Could not tell from the file - please choose or type the customer' : 'Detected from the file - change it if wrong'}>
          <input className="input" list="imp-cust" value={cust} onChange={(e) => setCust(e.target.value)} /><datalist id="imp-cust">{customers.map((c) => <option key={c} value={c} />)}</datalist></Field>
        {parsed && parsed.candidates.length > 1 && <Field label="Sheet in the file" span={2}><select className="select" value={parsed.sheet} onChange={(e) => load(buf, e.target.value)}>{parsed.candidates.map((n) => <option key={n}>{n}</option>)}</select></Field>}
      </div>
      <div className="row" style={{ marginTop: 8 }}><DownloadBtn label="Download blank template" icon="file" kind="ghost sm" build={buildLoadingTemplate} /></div>
      {err && <p style={{ color: 'var(--err)', fontWeight: 600 }}>{err}</p>}

      {parsed && !cust && <p className="tag warn" style={{ display: 'inline-block', marginTop: 10 }}>Choose the customer above to see what this file would change.</p>}
      {plan && (<>
        <div className="hr" />
        {s.suspicious && <div className="alert overdue"><Icon name="flag" size={20} /><div className="grow"><b>Wrong customer?</b><span>None of the {s.lines} lines in this file match the {s.existingLines} existing lines of "{cust}". Check the customer before importing.</span></div></div>}
        <p style={{ margin: '0 0 8px' }}><b>{fileName}</b> - sheet "{parsed.sheet}" - <b>{cust}</b></p>
        <div className="kv" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))' }}>
          <div><b>{s.newLines}</b><span>New lines</span></div><div><b>{s.changedLines}</b><span>Changed lines</span></div><div><b>{s.sameLines}</b><span>Already same</span></div>
          <div><b>{s.newContainers}</b><span>New containers</span></div><div><b>{s.qtyAdd + s.qtyChange}</b><span>Qty added / changed</span></div><div><b>{s.qtyRemove}</b><span>Qty removed</span></div>
        </div>
        {s.nothing && <p className="tag ok" style={{ display: 'inline-block' }}>Everything in this file is already in the system - nothing to do.</p>}

        <h4 style={{ margin: '14px 0 6px' }}>Containers found in the file ({plan.cmap.length})</h4>
        <div className="row" style={{ gap: 6 }}>
          {plan.cmap.map((c) => (
            <span key={c.col} className={'tag ' + (c.existing ? '' : 'info')} title={c.existing ? 'Already exists - dates & status are kept' : 'Will be created'}>
              {c.code} {c.existing ? '' : '(new)'} · {c.existing ? c.existing.status : c.newRow.status}{c.statusPatch ? ` → ${c.statusPatch}` : ''}
            </span>
          ))}
        </div>

        {shown.length > 0 && (<>
          <h4 style={{ margin: '14px 0 6px' }}>Lines that will change {plan.lineRows.filter((l) => l.status !== 'same').length > 12 && <span className="muted">(first 12)</span>}</h4>
          <div className="tbl-wrap" style={{ maxHeight: 230 }}>
            <table className="tbl"><thead><tr><th>What</th><th>PC / Seq</th><th className="l">Model</th><th>Order</th><th className="l">Changes</th></tr></thead>
              <tbody>{shown.map((l) => (
                <tr key={l.line.row}><td className="c"><span className={'tag ' + (l.status === 'new' ? 'info' : 'warn')}>{l.status === 'new' ? 'NEW' : 'CHANGED'}</span></td><td className="c">{l.line.pc_no} #{l.line.seq}</td><td>{l.line.model}</td><td className="n">{fmt(l.line.order_qty)}</td>
                  <td className="sm-note">{l.status === 'new' ? 'New order line' : [...new Set(Object.keys(l.patch).map((k) => FIELD_LABEL[k] || k))].map((k) => k).join(', ')}</td></tr>))}</tbody></table>
          </div>
        </>)}

        <div className="hr" />
        <h4 style={{ margin: '0 0 6px' }}>Options (both OFF by default = safest)</h4>
        <label className="perm"><input type="checkbox" checked={opts.zeroBlanks} onChange={(e) => setOpts({ ...opts, zeroBlanks: e.target.checked })} /><span><b>Empty container cells remove existing quantities</b><em>Use when the Excel file is the full truth for this customer. Otherwise an empty cell leaves the system quantity alone.</em></span></label>
        <label className="perm"><input type="checkbox" checked={opts.updateStatus} onChange={(e) => setOpts({ ...opts, updateStatus: e.target.checked })} /><span><b>Update status of EXISTING containers from the file (Done / Loaded)</b><em>Normally existing containers keep their status and dates. New containers always take the status written in the file.</em></span></label>
        {plan.warnings.filter((w) => !w.startsWith('WRONG CUSTOMER')).length > 0 && (<><h4 style={{ margin: '12px 0 4px' }}>Please note</h4><ul className="sm-note" style={{ margin: 0, paddingLeft: 18 }}>{[...new Set(plan.warnings.filter((w) => !w.startsWith('WRONG CUSTOMER')))].slice(0, 8).map((w, i) => <li key={i}>{w}</li>)}</ul></>)}
      </>)}
    </Modal>
  )
}
