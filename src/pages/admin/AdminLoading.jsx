import { useMemo, useState, useEffect } from 'react'
import { useApp } from '../../lib/store.jsx'
import { Icon, Modal, Field, Cell, StatusBadge, Empty } from '../../components/ui.jsx'
import { ContainerModal, useCustomerNames } from '../../components/ContainerModals.jsx'
import LoadingImportModal from '../../components/LoadingImportModal.jsx'
import { customerBundle } from '../../lib/exporters.js'
import { parseCarton, cartonText, planCalc } from '../../lib/calc.js'
import { cls, fmt, fmtDash, num, sortAfter } from '../../lib/util.js'

export default function AdminLoading() {
  const { model, data, can, db, toast } = useApp()
  const allNames = useCustomerNames()
  const names = [...new Set([...model.customers.map((c) => c.name)])]
  const [name, setName] = useState(names[0] || allNames[0] || '')
  const [addLine, setAddLine] = useState(false), [newCont, setNewCont] = useState(false), [editCont, setEditCont] = useState(null), [imp, setImp] = useState(false)
  useEffect(() => { if (!name && names[0]) setName(names[0]) }, [names.length]) // eslint-disable-line
  const b = useMemo(() => customerBundle(model, name), [model, name])
  const canDel = can('loading.delete')
  const setField = (o, patch) => db.update('loading_orders', o.id, patch)
  const setCarton = (o) => (v) => { const p = parseCarton(v); if (!p) return toast('Carton must look like 970*195*510', 'err'); db.update('loading_orders', o.id, { carton_l: p.l, carton_w: p.w, carton_h: p.h }) }
  const del = (o) => { if (window.confirm(`Delete line ${o.pc_no} #${o.seq} ${o.model} and its container quantities?`)) db.remove('loading_orders', o.id, 'Line deleted') }
  const dup = (o) => { const { id, cbm_per_bike, updated_at, updated_by, ...rest } = o; db.insert('loading_orders', { ...rest, ...Object.fromEntries(['alloc', 'loaded', 'pending', 'bal_total', 'bal_plan', 'fgs_bal', 'prod_cbm', 'alloc_cbm', 'stock'].map((k) => [k, undefined])), sort_order: sortAfter(data.loading_orders, o) }, 'Line duplicated') }
  const apply90 = async () => {
    if (!window.confirm(`Set Plan Qty = 90% of Order (rounded down to 10) for all ${b.orders.length} lines of ${name}?`)) return
    for (const o of b.orders) { const p = planCalc({ order: o.order_qty, pct: 90, step: 10 }).plan; if (p !== o.plan_qty) await db.update('loading_orders', o.id, { plan_qty: p }) }
    toast('90% plan applied')
  }
  const colTot = b.containers.map((c) => b.orders.reduce((x, o) => x + b.qtyOf(o, c), 0))
  const colCbm = b.containers.map((c) => b.orders.reduce((x, o) => x + b.qtyOf(o, c) * o.cbm_per_bike, 0))
  return (
    <>
      <div className="page-head">
        <div><h1>Loading Plan</h1><p>Edit order lines and type the quantity of each line in each container - just like your Excel loading sheet, but live.</p></div>
        <div className="row">
          {can('loading.import') && <button className="btn" onClick={() => setImp(true)}><Icon name="upload" size={16} />Import Excel</button>}
          <button className="btn" onClick={apply90} disabled={!b.orders.length}><Icon name="zap" size={16} />Apply 90% plan</button>
          <button className="btn" onClick={() => setNewCont(true)} disabled={!can('container.manage')}><Icon name="plus" size={16} />Container</button>
          <button className="btn primary" onClick={() => setAddLine(true)}><Icon name="plus" size={16} />Order line</button>
        </div>
      </div>
      <div className="toolbar">
        <div className="seg">{[...new Set([...names, ...(name && !names.includes(name) ? [name] : [])])].map((n) => <button key={n} className={cls(name === n && 'on')} onClick={() => setName(n)}><span>{n}</span></button>)}</div>
        <select className="select" value="" onChange={(e) => e.target.value && setName(e.target.value)}><option value="">Other customer...</option>{allNames.filter((n) => !names.includes(n)).map((n) => <option key={n}>{n}</option>)}</select>
      </div>
      {!b.orders.length && <Empty icon="truck" title={`No order lines for ${name || 'this customer'}`}>Use "Order line" to add the first one.</Empty>}
      {b.orders.length > 0 && (
        <div className="card flush">
          <div className="tbl-wrap tall">
            <table className="tbl">
              <thead><tr>
                <th className="l stk">PC No</th><th>Seq</th><th className="l">Model</th><th>Color</th><th>Size</th><th>Carton L*W*H</th><th>CBM/Bk</th><th>Order</th><th>Plan</th><th>In FGS</th><th>Prod. bal</th><th title="In-store qty found in FGS Stock for the same customer / SC / seq">FGS store</th><th>Alloc.</th><th>Balance</th>
                {b.containers.map((c) => (
                  <th key={c.id} style={{ minWidth: 92 }}><button className="btn sm" style={{ background: 'rgba(255,255,255,.18)', color: '#fff', border: 0 }} onClick={() => setEditCont(c)}>{c.code}</button><div style={{ marginTop: 4 }}><StatusBadge status={c.status} /></div></th>
                ))}
                <th />
              </tr></thead>
              <tbody>
                {b.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="stk"><Cell value={o.pc_no} w={70} onCommit={(v) => setField(o, { pc_no: v })} /></td>
                    <td><Cell type="number" value={o.seq} w={52} onCommit={(v) => setField(o, { seq: v })} /></td>
                    <td><Cell value={o.model} w={230} onCommit={(v) => setField(o, { model: v })} /></td>
                    <td><Cell value={o.color} w={80} onCommit={(v) => setField(o, { color: v })} /></td>
                    <td><Cell value={o.size} w={58} onCommit={(v) => setField(o, { size: v })} /></td>
                    <td><Cell value={cartonText(o)} w={110} onCommit={setCarton(o)} /></td>
                    <td className="n muted">{o.cbm_per_bike.toFixed(3)}</td>
                    <td><Cell type="number" value={o.order_qty} w={68} onCommit={(v) => setField(o, { order_qty: v })} /></td>
                    <td><Cell type="number" value={o.plan_qty} w={68} onCommit={(v) => setField(o, { plan_qty: v })} /></td>
                    <td><Cell type="number" value={o.qty_in_fgs} w={68} onCommit={(v) => setField(o, { qty_in_fgs: v })} /></td>
                    <td><Cell type="number" value={o.production_bal} w={68} onCommit={(v) => setField(o, { production_bal: v })} /></td>
                    <td className="c muted">{o.stock ? fmtDash(o.stock.in_store) : '-'}</td>
                    <td className="n"><b className={o.alloc > o.order_qty ? 'neg' : ''}>{fmtDash(o.alloc)}</b></td>
                    <td className={cls('n', o.bal_total < 0 ? 'neg' : o.bal_total === 0 ? 'pos' : '')}>{fmtDash(o.bal_total)}</td>
                    {b.containers.map((c) => (
                      <td key={c.id} className="c" style={{ padding: 2 }}>
                        <Cell type="number" className="q" align="center" w={72} value={b.qtyOf(o, c) || ''} placeholder="" readOnly={c.status === 'loaded' && !can('container.finalize')} onCommit={(v) => db.setItemQty(c.id, o.id, v)} />
                      </td>
                    ))}
                    <td><div className="row" style={{ flexWrap: 'nowrap', gap: 2 }}><button className="btn icon ghost sm" title="Duplicate" onClick={() => dup(o)}><Icon name="copy" size={14} /></button>{canDel && <button className="btn icon ghost sm danger" title="Delete" onClick={() => del(o)}><Icon name="trash" size={14} /></button>}</div></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td className="stk">TOTAL</td><td colSpan={6} /><td className="n">{fmt(b.s.order)}</td><td className="n">{fmt(b.s.plan)}</td><td colSpan={3} /><td className="n">{fmt(b.s.alloc)}</td><td className="n">{fmt(b.s.bal)}</td>{colTot.map((q, i) => <td key={i} className="c">{fmt(q)}</td>)}<td /></tr>
                <tr><td className="stk">CBM</td><td colSpan={12} />{<td className="n">{b.s.cbm.toFixed(2)}</td>}{colCbm.map((q, i) => <td key={i} className={cls('c', b.containers[i].capacity && q > b.containers[i].capacity && 'neg')}>{q.toFixed(1)}</td>)}<td /></tr>
                <tr><td className="stk">Utilisation</td><td colSpan={13} />{colCbm.map((q, i) => { const cap = b.containers[i].capacity; return <td key={i} className={cls('c', cap && q > cap && 'neg')}>{cap ? Math.round((q / cap) * 100) + '%' : ''}</td> })}<td /></tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
      <LoadingImportModal open={imp} onClose={() => setImp(false)} customer={name} />
      <AddLine open={addLine} onClose={() => setAddLine(false)} customer={name} />
      <ContainerModal open={newCont} onClose={() => setNewCont(false)} container={null} defaultCustomer={name} />
      <ContainerModal open={!!editCont} onClose={() => setEditCont(null)} container={editCont ? b.containers.find((c) => c.id === editCont.id) || editCont : null} />
    </>
  )
}

function AddLine({ open, onClose, customer }) {
  const { db, data, toast } = useApp(); const customers = useCustomerNames()
  const init = { customer, pc_no: '', seq: 1, model: '', color: '', size: '', carton: '', order_qty: 0, plan_qty: 0, qty_in_fgs: 0, production_bal: 0 }
  const [f, setF] = useState(init); const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) setF({ ...init, customer }) }, [open, customer]) // eslint-disable-line
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const save = async () => {
    const p = parseCarton(f.carton); if (!p) return toast('Carton must look like 970*195*510 (mm)', 'err')
    setBusy(true)
    try {
      const rows = data.loading_orders.filter((o) => o.customer === f.customer)
      await db.insert('loading_orders', { customer: f.customer, pc_no: f.pc_no || null, seq: num(f.seq), model: f.model.trim(), color: f.color || null, size: f.size || null, carton_l: p.l, carton_w: p.w, carton_h: p.h, order_qty: num(f.order_qty), plan_qty: num(f.plan_qty), qty_in_fgs: num(f.qty_in_fgs), production_bal: num(f.production_bal), sort_order: sortAfter(data.loading_orders, rows.length ? rows.sort((a, b) => a.sort_order - b.sort_order)[rows.length - 1] : null) }, 'Order line added')
      onClose()
    } catch { /* toast */ } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title="New order line" wide footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={busy || !f.model}>{busy ? <span className="spin" /> : 'Add line'}</button></>}>
      <div className="form">
        <Field label="Customer"><select className="select" value={f.customer} onChange={set('customer')}>{customers.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="PC No / SC"><input className="input" value={f.pc_no} onChange={set('pc_no')} /></Field>
        <Field label="Seq No"><input className="input" type="number" value={f.seq} onChange={set('seq')} /></Field>
        <Field label="Model"><input className="input" value={f.model} onChange={set('model')} /></Field>
        <Field label="Color"><input className="input" value={f.color} onChange={set('color')} /></Field>
        <Field label="Size"><input className="input" list="sizes-dl" value={f.size} onChange={set('size')} /><datalist id="sizes-dl">{data.sizes.map((s) => <option key={s.name} value={s.name} />)}</datalist></Field>
        <Field label="Carton L*W*H (mm)" hint="e.g. 970*195*510"><input className="input" value={f.carton} onChange={set('carton')} /></Field>
        <Field label="Order qty"><input className="input" type="number" value={f.order_qty} onChange={set('order_qty')} /></Field>
        <Field label="Plan qty (90% qty)"><input className="input" type="number" value={f.plan_qty} onChange={set('plan_qty')} /></Field>
        <Field label="Qty in FGS"><input className="input" type="number" value={f.qty_in_fgs} onChange={set('qty_in_fgs')} /></Field>
        <Field label="Production balance"><input className="input" type="number" value={f.production_bal} onChange={set('production_bal')} /></Field>
      </div>
    </Modal>
  )
}
