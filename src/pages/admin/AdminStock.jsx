import { useMemo, useRef, useState } from 'react'
import { useApp } from '../../lib/store.jsx'
import { Icon, Modal, Field, Cell, Segmented, Empty, DownloadBtn } from '../../components/ui.jsx'
import { buildStockBlocks } from '../../lib/calc.js'
import { fmt, fmt2, num, sortAfter } from '../../lib/util.js'

export default function AdminStock() {
  const { can } = useApp()
  const tabs = [can('stock.edit') && ['fgs_stock', 'FGS Stock'], can('incomplete.manage') && ['incomplete_bikes', 'Incomplete & Extra (internal)']].filter(Boolean)
  const [tab, setTab] = useState(tabs[0][0])
  return (
    <>
      <div className="page-head"><div><h1>FGS Stock</h1><p>Click any cell to edit - it saves when you leave the cell and shows on the public site at once.</p></div></div>
      {tabs.length > 1 && <div className="toolbar"><Segmented value={tab} onChange={setTab} options={tabs.map(([v, l]) => ({ value: v, label: l }))} /></div>}
      <Grid key={tab} table={tab} />
    </>
  )
}

const INT = ['ord_qty', 'shipped_qty', 'in_store_qty', 'seq']
function Grid({ table }) {
  const { data, db, can, toast } = useApp(); const isStock = table === 'fgs_stock'
  const [period, setPeriod] = useState('All'), [customer, setCustomer] = useState('All'), [q, setQ] = useState(''), [limit, setLimit] = useState(150)
  const [add, setAdd] = useState(false), [imp, setImp] = useState(false)
  const rows = data[table]
  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase()
    return rows.filter((r) => (!isStock || period === 'All' || r.period === period) && (customer === 'All' || r.customer === customer) && (!n || [r.customer, r.sc, r.model, r.size, r.remarks].join(' ').toLowerCase().includes(n))).sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
  }, [rows, period, customer, q, isStock])
  const custs = [...new Set(rows.map((r) => r.customer).filter(Boolean))]
  const edit = can(isStock ? 'stock.edit' : 'incomplete.manage'), del = can(isStock ? 'stock.delete' : 'incomplete.manage')
  const set = (r, patch) => db.update(table, r.id, patch)
  const remove = (r) => { if (window.confirm(`Delete ${r.customer} ${r.sc || ''} ${r.model}?`)) db.remove(table, r.id, 'Row deleted') }
  const dup = (r) => { const { id, to_produce, updated_at, updated_by, ...rest } = r; db.insert(table, { ...rest, sort_order: sortAfter(rows, r) }, 'Row duplicated') }
  const bal = (r) => num(r.ord_qty) - num(r.shipped_qty) - num(r.in_store_qty)
  const tot = filtered.reduce((t, r) => ({ ord: t.ord + num(r.ord_qty), ship: t.ship + num(r.shipped_qty), store: t.store + num(r.in_store_qty), bal: t.bal + bal(r), cbm: t.cbm + num(r.approx_cbm) }), { ord: 0, ship: 0, store: 0, bal: 0, cbm: 0 })
  const exp = (fn) => () => import('../../lib/exporters.js').then((m) => m[fn](buildStockBlocks(data.fgs_stock, { period, customer, q }), { period, customer }))
  return (
    <>
      <div className="toolbar">
        {isStock && <Segmented value={period} onChange={setPeriod} options={['All', ...data.periods.map((p) => p.name)]} />}
        <select className="select" value={customer} onChange={(e) => setCustomer(e.target.value)}><option value="All">All customers</option>{custs.map((c) => <option key={c}>{c}</option>)}</select>
        <div className="search"><Icon name="search" size={15} /><input className="input" placeholder="Search..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <span className="grow" />
        {isStock && <DownloadBtn label="Excel" icon="file" build={exp('buildStockXlsx')} />}
        {isStock && can('stock.import') && <button className="btn" onClick={() => setImp(true)}><Icon name="upload" size={16} />Import Excel</button>}
        {edit && <button className="btn primary" onClick={() => setAdd(true)}><Icon name="plus" size={16} />Add line</button>}
      </div>
      <datalist id="dl-cust">{data.customers.map((c) => <option key={c.id} value={c.name} />)}</datalist>
      <datalist id="dl-size">{data.sizes.map((s) => <option key={s.name} value={s.name} />)}</datalist>
      <div className="card flush">
        <div className="tbl-wrap tall">
          <table className="tbl">
            <thead><tr>{isStock && <th>Period</th>}<th className="l">Customer</th><th>SC</th><th>Seq</th><th className="l">Model</th><th>Size</th><th>Ord Qty</th><th>Shipped</th><th>In Store</th><th>To Produce</th><th>CBM</th><th className="l">Remarks</th><th className="l">Remarks 2</th><th /></tr></thead>
            <tbody>
              {filtered.slice(0, limit).map((r) => (
                <tr key={r.id}>
                  {isStock && <td><select className="cell" value={r.period} disabled={!edit} onChange={(e) => set(r, { period: e.target.value })}>{data.periods.map((p) => <option key={p.name}>{p.name}</option>)}</select></td>}
                  <td><Cell value={r.customer} list="dl-cust" w={96} readOnly={!edit} onCommit={(v) => set(r, { customer: v })} /></td>
                  <td><Cell value={r.sc} w={66} readOnly={!edit} onCommit={(v) => set(r, { sc: v })} /></td>
                  <td><Cell type="number" value={r.seq} w={48} readOnly={!edit} onCommit={(v) => set(r, { seq: v })} /></td>
                  <td><Cell value={r.model} w={240} readOnly={!edit} onCommit={(v) => set(r, { model: v })} /></td>
                  <td><Cell value={r.size} list="dl-size" w={62} readOnly={!edit} onCommit={(v) => set(r, { size: v })} /></td>
                  <td><Cell type="number" value={r.ord_qty} w={70} readOnly={!edit} onCommit={(v) => set(r, { ord_qty: v })} /></td>
                  <td><Cell type="number" value={r.shipped_qty} w={70} readOnly={!edit} onCommit={(v) => set(r, { shipped_qty: v })} /></td>
                  <td><Cell type="number" value={r.in_store_qty} w={70} readOnly={!edit} onCommit={(v) => set(r, { in_store_qty: v })} /></td>
                  <td className={'n ' + (bal(r) < 0 ? 'neg' : '')}><b>{fmt(bal(r))}</b></td>
                  <td><Cell type="number" step="0.01" value={r.approx_cbm} w={74} readOnly={!edit} onCommit={(v) => set(r, { approx_cbm: v })} /></td>
                  <td><Cell value={r.remarks} w={170} readOnly={!edit} onCommit={(v) => set(r, { remarks: v })} /></td>
                  <td><Cell value={r.remarks2} w={130} readOnly={!edit} onCommit={(v) => set(r, { remarks2: v })} /></td>
                  <td><div className="row" style={{ flexWrap: 'nowrap', gap: 2 }}>{edit && <button className="btn icon ghost sm" title="Duplicate" onClick={() => dup(r)}><Icon name="copy" size={14} /></button>}{del && <button className="btn icon ghost sm danger" title="Delete" onClick={() => remove(r)}><Icon name="trash" size={14} /></button>}</div></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={isStock ? 6 : 5}>TOTAL of {filtered.length} rows</td><td className="n">{fmt(tot.ord)}</td><td className="n">{fmt(tot.ship)}</td><td className="n">{fmt(tot.store)}</td><td className="n">{fmt(tot.bal)}</td><td className="n">{fmt2(tot.cbm)}</td><td colSpan={3} /></tr></tfoot>
          </table>
          {!filtered.length && <Empty icon="search" title="No rows">Nothing matches, or the table is empty.</Empty>}
        </div>
      </div>
      {filtered.length > limit && <div className="center" style={{ marginTop: 12 }}><button className="btn" onClick={() => setLimit(limit + 200)}>Show more ({filtered.length - limit} left)</button></div>}
      <AddRow open={add} onClose={() => setAdd(false)} table={table} defaults={{ period: period !== 'All' ? period : data.periods[0]?.name, customer: customer !== 'All' ? customer : '' }} />
      {imp && <ImportModal open={imp} onClose={() => setImp(false)} />}
    </>
  )
}

function AddRow({ open, onClose, table, defaults }) {
  const { data, db } = useApp(); const isStock = table === 'fgs_stock'
  const [f, setF] = useState({}); const [busy, setBusy] = useState(false)
  const base = { period: defaults.period || '', customer: defaults.customer || '', sc: '', seq: '', model: '', size: '', ord_qty: 0, shipped_qty: 0, in_store_qty: 0, approx_cbm: 0, remarks: '' }
  const [was, setWas] = useState(false); if (open && !was) { setWas(true); setF(base) } if (!open && was) setWas(false)
  const s = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const save = async () => {
    setBusy(true)
    const same = data[table].filter((r) => r.customer === f.customer && (!isStock || r.period === f.period)).sort((a, b) => a.sort_order - b.sort_order)
    const row = { customer: f.customer.trim(), sc: f.sc || null, seq: f.seq === '' ? null : num(f.seq), model: f.model.trim(), size: f.size || null, ord_qty: num(f.ord_qty), shipped_qty: num(f.shipped_qty), in_store_qty: num(f.in_store_qty), approx_cbm: num(f.approx_cbm), remarks: f.remarks || null, sort_order: sortAfter(data[table], same[same.length - 1] || null) }
    if (isStock) row.period = f.period
    try { await db.insert(table, row, 'Row added'); onClose() } catch { /* toast */ } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} wide title="Add stock line" footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={busy || !f.model || !f.customer || (isStock && !f.period)}>{busy ? <span className="spin" /> : 'Add'}</button></>}>
      <p className="sm-note" style={{ marginTop: 0 }}>The new line is placed at the end of that customer's block.</p>
      <div className="form">
        {isStock && <Field label="Period"><select className="select" value={f.period || ''} onChange={s('period')}>{data.periods.map((p) => <option key={p.name}>{p.name}</option>)}</select></Field>}
        <Field label="Customer"><input className="input" list="dl-cust" value={f.customer || ''} onChange={s('customer')} /></Field>
        <Field label="SC"><input className="input" value={f.sc || ''} onChange={s('sc')} /></Field>
        <Field label="Seq"><input className="input" type="number" value={f.seq || ''} onChange={s('seq')} /></Field>
        <Field label="Model" span={2}><input className="input" value={f.model || ''} onChange={s('model')} /></Field>
        <Field label="Size"><input className="input" list="dl-size" value={f.size || ''} onChange={s('size')} /></Field>
        <Field label="Approx CBM"><input className="input" type="number" step="0.01" value={f.approx_cbm ?? 0} onChange={s('approx_cbm')} /></Field>
        <Field label="Ord Qty"><input className="input" type="number" value={f.ord_qty ?? 0} onChange={s('ord_qty')} /></Field>
        <Field label="Shipped Qty"><input className="input" type="number" value={f.shipped_qty ?? 0} onChange={s('shipped_qty')} /></Field>
        <Field label="Qty in Store"><input className="input" type="number" value={f.in_store_qty ?? 0} onChange={s('in_store_qty')} /></Field>
        <Field label="Remarks"><input className="input" value={f.remarks || ''} onChange={s('remarks')} /></Field>
      </div>
    </Modal>
  )
}

/* ---------- Excel import (old report layout OR this site's own export) ---------- */
const norm = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
async function parseStockFile(file) {
  const ExcelJS = (await import('exceljs')).default; const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer())
  const val = (c) => { const v = c?.value; if (v && typeof v === 'object') return v.result ?? v.text ?? (v.richText ? v.richText.map((x) => x.text).join('') : null); return v }
  for (const ws of wb.worksheets) {
    let hr = 0, map = {}
    for (let r = 1; r <= Math.min(ws.rowCount, 15) && !hr; r++) {
      const m = {}; ws.getRow(r).eachCell((cell, c) => { const k = norm(val(cell)); if (k && !(k in m)) m[k] = c; else if (k === 'remarks') m.remarks2 = c })
      if (m.model && (m.ordqty || m.ord)) { hr = r; map = m }
    }
    if (!hr) continue
    const col = (...ks) => ks.map((k) => map[k]).find(Boolean)
    const C = { cust: col('cust', 'customer'), sc: col('sc'), seq: col('seq'), model: col('model'), size: col('size'), ord: col('ordqty', 'ord'), ship: col('shippedqty', 'shipped'), store: col('qtyinstore', 'instoreqty', 'instore'), cbm: col('approxcbm', 'cbm'), rem: col('remarks'), rem2: col('remarks2') }
    const out = []; let cust = null, sc = null
    for (let r = hr + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r), g = (k) => (C[k] ? val(row.getCell(C[k])) : null)
      const a = g('cust'); if (a && String(a).toLowerCase() !== 'total') cust = String(a).trim()
      const model = g('model'); if (!model || String(a).toLowerCase() === 'total' || /^subtotal/i.test(String(model))) continue
      const s = g('sc'); if (s !== null && s !== '' && s !== undefined) sc = String(s)
      if (!cust) continue
      const n = (k) => Math.max(0, Math.round(Number(g(k)) || 0))
      out.push({ customer: cust, sc, seq: g('seq') === '' || g('seq') == null ? null : Math.round(Number(g('seq'))) || null, model: String(model).trim(), size: g('size') ? String(g('size')).trim() : null, ord_qty: n('ord'), shipped_qty: n('ship'), in_store_qty: n('store'), approx_cbm: Math.max(0, Number(g('cbm')) || 0), remarks: g('rem') ? String(g('rem')) : null, remarks2: g('rem2') ? String(g('rem2')) : null })
    }
    if (out.length) return { sheet: ws.name, rows: out }
  }
  throw new Error('Could not find the table. The sheet needs the headers: Cust, Sc, Seq, Model, Size, Ord Qty, Shipped Qty, Qty in Store, Approx CBM.')
}
function ImportModal({ open, onClose }) {
  const { data, db, toast } = useApp(); const fileRef = useRef()
  const [res, setRes] = useState(null), [err, setErr] = useState(''), [period, setPeriod] = useState(data.periods[0]?.name || ''), [mode, setMode] = useState('replace'), [busy, setBusy] = useState(false)
  const pick = async (e) => { const f = e.target.files[0]; if (!f) return; setErr(''); try { setRes(await parseStockFile(f)) } catch (x) { setRes(null); setErr(x.message) } }
  const tot = res ? res.rows.reduce((t, r) => ({ o: t.o + r.ord_qty, s: t.s + r.shipped_qty, i: t.i + r.in_store_qty }), { o: 0, s: 0, i: 0 }) : null
  const go = async () => {
    setBusy(true)
    try {
      let start = Math.max(0, ...data.fgs_stock.map((r) => Number(r.sort_order))) + 1
      if (mode === 'replace') { await db.removeWhere('fgs_stock', 'period', period); start = Math.max(0, ...data.fgs_stock.filter((r) => r.period !== period).map((r) => Number(r.sort_order))) + 1 }
      await db.insertMany('fgs_stock', res.rows.map((r, i) => ({ ...r, period, sort_order: start + i })), `Imported ${res.rows.length} rows`)
      onClose()
    } catch { /* toast */ } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} wide title="Import FGS Stock from Excel" footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!res || busy || !period} onClick={go}>{busy ? <span className="spin" /> : `Import ${res?.rows.length || ''} rows`}</button></>}>
      <p style={{ marginTop: 0 }} className="muted">Works with your old report layout (customer typed once per block, subtotal rows) and with the Excel exported from this site. Subtotal / total rows are skipped automatically.</p>
      <div className="form">
        <Field label="1. Choose the .xlsx file"><input ref={fileRef} className="input" type="file" accept=".xlsx" onChange={pick} /></Field>
        <Field label="2. Period for these rows"><select className="select" value={period} onChange={(e) => setPeriod(e.target.value)}>{data.periods.map((p) => <option key={p.name}>{p.name}</option>)}</select></Field>
        <Field label="3. What to do" span={2}><select className="select" value={mode} onChange={(e) => setMode(e.target.value)}><option value="replace">Replace - delete the existing rows of this period first</option><option value="append">Append - keep existing rows and add these at the end</option></select></Field>
      </div>
      {err && <p style={{ color: 'var(--err)', fontWeight: 600 }}>{err}</p>}
      {res && (<><div className="hr" /><p><b>{res.rows.length} rows</b> found in sheet "{res.sheet}" - Ordered {fmt(tot.o)}, Shipped {fmt(tot.s)}, In store {fmt(tot.i)}.</p>
        <div className="tbl-wrap" style={{ maxHeight: 220 }}><table className="tbl"><thead><tr><th className="l">Customer</th><th>SC</th><th className="l">Model</th><th>Ord</th><th>Ship</th><th>Store</th></tr></thead><tbody>{res.rows.slice(0, 8).map((r, i) => <tr key={i}><td>{r.customer}</td><td className="c">{r.sc}</td><td>{r.model}</td><td className="n">{r.ord_qty}</td><td className="n">{r.shipped_qty}</td><td className="n">{r.in_store_qty}</td></tr>)}</tbody></table></div>
        <p className="sm-note">First 8 rows shown.</p></>)}
    </Modal>
  )
}
