import { useEffect, useState } from 'react'
import { useApp } from '../lib/store.jsx'
import { Modal, Field, StatusBadge } from './ui.jsx'
import { fdate, todayISO, fmt } from '../lib/util.js'

export function useCustomerNames() {
  const { data, model } = useApp()
  return [...new Set([...model.customers.map((c) => c.name), ...data.customers.filter((c) => c.active).map((c) => c.name)])].sort()
}
const prefixOf = (n) => (n || 'CNT').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'CNT'

// create (container = null) or edit a container
export function ContainerModal({ open, onClose, container, defaultCustomer }) {
  const { data, db, can } = useApp(); const customers = useCustomerNames()
  const empty = { customer: defaultCustomer || customers[0] || '', type_code: data.container_types[0]?.code || '40HC', code: '', seq_no: 1, status: 'planned', container_no: '', expected_load_date: '', actual_load_date: '', notes: '' }
  const [f, setF] = useState(empty); const [busy, setBusy] = useState(false)
  const next = (cust) => Math.max(0, ...data.containers.filter((c) => c.customer === cust).map((c) => c.seq_no)) + 1
  useEffect(() => {
    if (!open) return
    if (container) setF({ ...container, container_no: container.container_no || '', expected_load_date: container.expected_load_date || '', actual_load_date: container.actual_load_date || '', notes: container.notes || '' })
    else { const c = defaultCustomer || customers[0] || ''; const n = next(c); setF({ ...empty, customer: c, seq_no: n, code: `${prefixOf(c)}-${String(n).padStart(2, '0')}` }) }
  }, [open, container?.id]) // eslint-disable-line
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const changeCustomer = (e) => { const c = e.target.value; if (container) return set('customer')(e); const n = next(c); setF((x) => ({ ...x, customer: c, seq_no: n, code: `${prefixOf(c)}-${String(n).padStart(2, '0')}` })) }
  const save = async () => {
    setBusy(true)
    const row = { customer: f.customer, type_code: f.type_code, code: f.code.trim(), seq_no: Number(f.seq_no) || 1, container_no: f.container_no || null, expected_load_date: f.expected_load_date || null, actual_load_date: f.actual_load_date || null, notes: f.notes || null }
    try {
      if (container) { if (container.status !== 'loaded') row.status = f.status; await db.update('containers', container.id, row, 'Container saved') }
      else await db.insert('containers', { ...row, status: f.status, sort_order: Math.max(0, ...data.containers.map((c) => Number(c.sort_order))) + 1 }, 'Container created')
      onClose()
    } catch { /* toast shown */ } finally { setBusy(false) }
  }
  const loaded = container?.status === 'loaded'
  return (
    <Modal open={open} onClose={onClose} title={container ? `Edit ${container.code}` : 'New container'} wide
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={busy || !f.code || !f.customer}>{busy ? <span className="spin" /> : 'Save'}</button></>}>
      <div className="form">
        <Field label="Customer"><select className="select" value={f.customer} onChange={changeCustomer}>{customers.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Container code" hint="Shown everywhere, e.g. PCM-05"><input className="input" value={f.code} onChange={set('code')} /></Field>
        <Field label="Container type"><select className="select" value={f.type_code} onChange={set('type_code')}>{data.container_types.map((t) => <option key={t.code} value={t.code}>{t.code} - {t.label} ({t.capacity_cbm} CBM)</option>)}</select></Field>
        <Field label="Order no. (1st, 2nd...)"><input className="input" type="number" value={f.seq_no} onChange={set('seq_no')} /></Field>
        <Field label="Status">{loaded ? <div><StatusBadge status="loaded" /> <span className="sm-note">use Revert in the list to change</span></div> :
          <select className="select" value={f.status} onChange={set('status')}><option value="planned">Planned</option><option value="done">Plan Done</option></select>}</Field>
        <Field label="Real container number" hint="optional"><input className="input" value={f.container_no} onChange={set('container_no')} placeholder="e.g. MSKU1234567" /></Field>
        <Field label="Expected loading date"><input className="input" type="date" value={f.expected_load_date} onChange={set('expected_load_date')} /></Field>
        <Field label="Actual loading date" hint="Team gets a reminder 1 day before"><input className="input" type="date" value={f.actual_load_date} onChange={set('actual_load_date')} /></Field>
        <Field label="Notes" span={2}><textarea className="input" rows={2} value={f.notes} onChange={set('notes')} /></Field>
      </div>
    </Modal>
  )
}

// set FINAL loading date  ->  status becomes LOADED
export function FinalizeModal({ open, onClose, container }) {
  const { db } = useApp(); const [d, setD] = useState(todayISO()); const [busy, setBusy] = useState(false)
  useEffect(() => { if (open && container) setD(container.actual_load_date || todayISO()) }, [open, container?.id]) // eslint-disable-line
  if (!container) return null
  const go = async () => { setBusy(true); try { await db.update('containers', container.id, { final_load_date: d }, `${container.code} marked as LOADED`); onClose() } catch { /* toast */ } finally { setBusy(false) } }
  return (
    <Modal open={open} onClose={onClose} title={`Final loading - ${container.code}`}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn good" onClick={go} disabled={busy || !d}>{busy ? <span className="spin" /> : 'Confirm - mark as Loaded'}</button></>}>
      <p style={{ marginTop: 0 }}><b>{container.customer}</b> - {fmt(container.qty)} pcs - {container.cbm.toFixed(2)} CBM</p>
      <div className="dates"><div><span>Expected</span><b>{fdate(container.expected_load_date) || '-'}</b></div><div><span>Actual</span><b>{fdate(container.actual_load_date) || '-'}</b></div><div><span>Status now</span><b>{container.status}</b></div></div>
      <Field label="Final loading date" hint="Saving this date changes the status to LOADED for everyone, instantly."><input className="input" type="date" value={d} onChange={(e) => setD(e.target.value)} autoFocus /></Field>
    </Modal>
  )
}
