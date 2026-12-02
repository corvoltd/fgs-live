import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { useApp } from '../lib/store.jsx'
import { Icon, Modal, Field } from '../components/ui.jsx'
import { calcLoad, planCalc, cbmOf } from '../lib/calc.js'
import { fmt, fmt2, num, cls } from '../lib/util.js'

let uid = 1
const blank = () => ({ id: uid++, orderId: null, label: '', l: '', w: '', h: '', qty: '', perRow: '' })

export default function Calculator() {
  const { data, model, can, db, toast } = useApp()
  const types = data.container_types
  const [typeCode, setTypeCode] = useState(types[0]?.code || '40HC')
  const t = types.find((x) => x.code === typeCode) || types[0] || { capacity_cbm: 65, inner_l: 12000, inner_w: 2330, inner_h: 2660 }
  const [cont, setCont] = useState({ capacity: 65, l: 12000, w: 2330, h: 2660 })
  useEffect(() => { if (t) setCont({ capacity: num(t.capacity_cbm), l: num(t.inner_l), w: num(t.inner_w), h: num(t.inner_h) }) }, [typeCode, types.length]) // eslint-disable-line
  const [opt, setOpt] = useState({ usable: 100, clearW: 0, clearH: 0 })
  const [lines, setLines] = useState([{ ...blank(), label: 'Example bike', l: 970, w: 195, h: 510, qty: 200 }])
  const [pick, setPick] = useState('')
  const [saveOpen, setSaveOpen] = useState(false)

  const res = useMemo(() => calcLoad(cont, lines, opt), [cont, lines, opt])
  const upd = (id, patch) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)))
  const addOrder = () => {
    const o = model.orderById.get(Number(pick)); if (!o) return
    const q = Math.max(0, o.bal_plan > 0 ? o.bal_plan : o.bal_total)
    setLines((ls) => [...ls, { ...blank(), orderId: o.id, label: `${o.customer} ${o.pc_no}#${o.seq} ${o.model}${o.color ? ' ' + o.color : ''}`, l: o.carton_l, w: o.carton_w, h: o.carton_h, qty: q }]); setPick('')
  }
  const orders = model.orderRows
  const util = Math.min(100, res.util)
  const linked = lines.filter((l) => l.orderId && num(l.qty) > 0)
  const canSave = can('container.manage') && can('loading.edit') && linked.length > 0 && new Set(linked.map((l) => model.orderById.get(l.orderId)?.customer)).size === 1

  return (
    <div className="page">
      <div className="page-head"><div><h1>Loading Calculator</h1><p>CBM per bike x quantity, container utilisation, carton packing by rows, and the 90% plan - the same maths as your loading sheets.</p></div></div>
      <div className="calc-grid">
        <div className="grid">
          <div className="card">
            <h3>1. Container</h3>
            <div className="form" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))' }}>
              <Field label="Type"><select className="select" value={typeCode} onChange={(e) => setTypeCode(e.target.value)}>{types.map((x) => <option key={x.code} value={x.code}>{x.code} - {x.label}</option>)}</select></Field>
              <Field label="Capacity (CBM)"><input className="input" type="number" value={cont.capacity} onChange={(e) => setCont({ ...cont, capacity: e.target.value })} /></Field>
              <Field label="Inner length mm"><input className="input" type="number" value={cont.l} onChange={(e) => setCont({ ...cont, l: e.target.value })} /></Field>
              <Field label="Inner width mm"><input className="input" type="number" value={cont.w} onChange={(e) => setCont({ ...cont, w: e.target.value })} /></Field>
              <Field label="Inner height mm"><input className="input" type="number" value={cont.h} onChange={(e) => setCont({ ...cont, h: e.target.value })} /></Field>
              <Field label="Usable % of capacity"><input className="input" type="number" value={opt.usable} onChange={(e) => setOpt({ ...opt, usable: e.target.value })} /></Field>
              <Field label="Width clearance mm" hint="gap kept free"><input className="input" type="number" value={opt.clearW} onChange={(e) => setOpt({ ...opt, clearW: e.target.value })} /></Field>
              <Field label="Height clearance mm"><input className="input" type="number" value={opt.clearH} onChange={(e) => setOpt({ ...opt, clearH: e.target.value })} /></Field>
            </div>
          </div>
          <div className="card flush">
            <div style={{ padding: '16px 18px 4px' }}><h3>2. Bikes to load</h3>
              <div className="toolbar" style={{ marginBottom: 8 }}>
                <select className="select" style={{ maxWidth: 360 }} value={pick} onChange={(e) => setPick(e.target.value)}>
                  <option value="">Add from the loading plan...</option>
                  {model.customers.map((c) => <optgroup key={c.name} label={c.name}>{orders.filter((o) => o.customer === c.name).map((o) => <option key={o.id} value={o.id}>{o.pc_no}#{o.seq} {o.model} {o.color} (bal {o.bal_total})</option>)}</optgroup>)}
                </select>
                <button className="btn" onClick={addOrder} disabled={!pick}><Icon name="plus" size={15} />Add</button>
                <button className="btn" onClick={() => setLines((l) => [...l, blank()])}><Icon name="plus" size={15} />Manual line</button>
              </div>
            </div>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th className="l">Model / label</th><th>L mm</th><th>W mm</th><th>H mm</th><th>Qty</th><th>CBM/Bike</th><th>CBM</th><th title="Bikes in one row across the container (auto, or type your own)">Bikes/row</th><th>Rows</th><th>Length mm</th><th title="Most bikes of this model one container can take">Max (CBM)</th><th /></tr></thead>
                <tbody>
                  {res.lines.map((r) => (
                    <tr key={r.id}>
                      <td><input className="cell" style={{ minWidth: 190 }} value={r.label} placeholder="Model name" onChange={(e) => upd(r.id, { label: e.target.value })} /></td>
                      {['l', 'w', 'h'].map((k) => <td key={k}><input className="cell" style={{ width: 66, textAlign: 'right' }} type="number" value={lines.find((x) => x.id === r.id)[k]} onChange={(e) => upd(r.id, { [k]: e.target.value })} /></td>)}
                      <td><input className="cell q" style={{ width: 74 }} type="number" value={lines.find((x) => x.id === r.id).qty} onChange={(e) => upd(r.id, { qty: e.target.value })} /></td>
                      <td className="n">{r.cbmPer.toFixed(4)}</td><td className="n"><b>{r.cbm.toFixed(2)}</b></td>
                      <td><input className="cell" style={{ width: 64, textAlign: 'right' }} type="number" placeholder={String(r.perRow)} value={lines.find((x) => x.id === r.id).perRow} onChange={(e) => upd(r.id, { perRow: e.target.value })} /></td>
                      <td className="n">{r.rows.toFixed(2)}</td><td className="n">{fmt(r.length)}</td><td className="n muted">{fmt(r.maxByCbm)}</td>
                      <td><button className="btn icon ghost danger" onClick={() => setLines((ls) => ls.filter((x) => x.id !== r.id))}><Icon name="trash" size={15} /></button></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td>TOTAL</td><td colSpan={3} /><td className="n">{fmt(res.totalQty)}</td><td /><td className="n">{res.totalCbm.toFixed(2)}</td><td /><td /><td className="n">{fmt(res.length)}</td><td /><td /></tr></tfoot>
              </table>
            </div>
          </div>
          <PlanCard model={model} />
        </div>
        <div className="grid" style={{ position: 'sticky', top: 76 }}>
          <motion.div className="card" layout>
            <h3>Result</h3>
            <div className="row" style={{ alignItems: 'flex-end' }}><span className="big">{res.totalCbm.toFixed(2)}</span><span className="muted" style={{ paddingBottom: 6 }}>CBM of {fmt2(res.capacity)} usable</span></div>
            <div className={cls('meter', res.util > 100 && 'over')}><span style={{ width: util + '%' }} /></div>
            <div className="row"><b style={{ fontSize: 20 }}>{res.util.toFixed(1)}%</b><span className="grow" />
              <span className={cls('tag', res.fitsCbm ? 'ok' : 'err')}>{res.fitsCbm ? 'Fits by CBM' : 'Over by ' + (-res.remainingCbm).toFixed(2) + ' CBM'}</span></div>
            <div className="hr" />
            <div className="kv" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div><b>{fmt(res.totalQty)}</b><span>Bikes</span></div>
              <div><b className={res.remainingCbm < 0 ? 'neg' : ''}>{res.remainingCbm.toFixed(2)}</b><span>CBM left</span></div>
              <div><b>{fmt(res.length)} mm</b><span>Length used</span></div>
              <div><b className={res.remainingLength < 0 ? 'neg' : ''}>{fmt(res.remainingLength)} mm</b><span>Length left</span></div>
            </div>
            <span className={cls('tag', res.fitsLength ? 'ok' : 'err')}>{res.fitsLength ? 'Fits by packing length' : 'Too long for the container'}</span>
            <p className="sm-note" style={{ marginTop: 10 }}>Packing: carton length runs along the container; bikes per row = (width / carton width) x (height / carton height). Type your own "Bikes/row" to override, as you did on the scratch sheet.</p>
            {canSave && <button className="btn primary" style={{ width: '100%', marginTop: 10 }} onClick={() => setSaveOpen(true)}><Icon name="container" size={16} />Save as planned container</button>}
          </motion.div>
        </div>
      </div>
      <SaveModal open={saveOpen} onClose={() => setSaveOpen(false)} linked={linked} typeCode={typeCode} model={model} db={db} toast={toast} data={data} />
    </div>
  )
}

function PlanCard({ model }) {
  const [f, setF] = useState({ order: 150, pct: 90, step: 10, allocated: 0, cbm: 0.2, cap: 65 })
  const [pick, setPick] = useState('')
  const r = planCalc({ order: num(f.order), pct: num(f.pct), step: num(f.step), allocated: num(f.allocated), cbmPer: num(f.cbm), capacity: num(f.cap) })
  const choose = (id) => { setPick(id); const o = model.orderById.get(Number(id)); if (o) setF({ ...f, order: o.order_qty, allocated: o.alloc, cbm: +o.cbm_per_bike.toFixed(4) }) }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <div className="card">
      <h3>3. Quantity planner (the "90%" calculation)</h3>
      <div className="toolbar"><select className="select" style={{ maxWidth: 380 }} value={pick} onChange={(e) => choose(e.target.value)}><option value="">Fill from a plan line...</option>{model.orderRows.map((o) => <option key={o.id} value={o.id}>{o.customer} {o.pc_no}#{o.seq} {o.model} {o.color}</option>)}</select></div>
      <div className="form" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))' }}>
        <Field label="Order qty"><input className="input" type="number" value={f.order} onChange={set('order')} /></Field>
        <Field label="Load % of order"><input className="input" type="number" value={f.pct} onChange={set('pct')} /></Field>
        <Field label="Round down to"><select className="select" value={f.step} onChange={set('step')}><option value={1}>1</option><option value={5}>5</option><option value={10}>10</option><option value={50}>50</option></select></Field>
        <Field label="Already in containers"><input className="input" type="number" value={f.allocated} onChange={set('allocated')} /></Field>
        <Field label="CBM per bike"><input className="input" type="number" step="0.001" value={f.cbm} onChange={set('cbm')} /></Field>
        <Field label="Container CBM"><input className="input" type="number" value={f.cap} onChange={set('cap')} /></Field>
      </div>
      <div className="kv" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', marginTop: 14 }}>
        <div><b>{fmt(r.plan)}</b><span>Plan qty ({f.pct}%)</span></div><div><b className={r.balPlan < 0 ? 'neg' : ''}>{fmt(r.balPlan)}</b><span>Left to plan</span></div>
        <div><b className={r.balTotal < 0 ? 'neg' : ''}>{fmt(r.balTotal)}</b><span>Total balance</span></div><div><b>{r.remCbm.toFixed(2)}</b><span>Balance CBM</span></div>
        <div><b>{r.containersNeeded.toFixed(2)}</b><span>Containers needed</span></div>
      </div>
    </div>
  )
}

function SaveModal({ open, onClose, linked, typeCode, model, db, toast, data }) {
  const customer = linked[0] ? model.orderById.get(linked[0].orderId)?.customer : ''
  const next = Math.max(0, ...data.containers.filter((c) => c.customer === customer).map((c) => c.seq_no)) + 1
  const pre = (customer || 'CNT').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'CNT'
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) setCode(`${pre}-${String(next).padStart(2, '0')}`) }, [open]) // eslint-disable-line
  const save = async () => {
    setBusy(true)
    try {
      const c = await db.insert('containers', { customer, seq_no: next, code, type_code: typeCode, status: 'planned', sort_order: Math.max(0, ...data.containers.map((x) => x.sort_order)) + 1 })
      for (const l of linked) await db.insert('container_items', { container_id: c.id, order_id: l.orderId, qty: Math.floor(num(l.qty)) })
      toast(`Container ${code} saved with ${linked.length} lines`); onClose()
    } catch { /* toast already shown */ } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title="Save as planned container" footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={busy || !code}>{busy ? <span className="spin" /> : 'Save container'}</button></>}>
      <p className="muted">Creates a <b>Planned</b> container for <b>{customer}</b> with the {linked.length} plan lines from the calculator. You can change dates and status in Admin.</p>
      <Field label="Container code"><input className="input" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
    </Modal>
  )
}
