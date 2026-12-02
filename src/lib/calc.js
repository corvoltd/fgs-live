import { num, todayISO, daysBetween } from './util.js'

export const cbmOf = (l, w, h) => (num(l) * num(w) * num(h)) / 1e9
export const parseCarton = (s) => {
  const p = String(s || '').replace(/\s/g, '').split(/[*xX]/).map(Number)
  return p.length === 3 && p.every((x) => x > 0) ? { l: p[0], w: p[1], h: p[2] } : null
}
export const cartonText = (o) => (o.carton_l ? `${o.carton_l}*${o.carton_w}*${o.carton_h}` : '')

/* ------------------------------------------------------------------ */
/*  FGS STOCK  – blocks in the old "Register View" layout               */
/* ------------------------------------------------------------------ */
const zeroT = () => ({ ord: 0, ship: 0, store: 0, bal: 0, cbm: 0 })
const addT = (t, r) => {
  t.ord += num(r.ord_qty); t.ship += num(r.shipped_qty); t.store += num(r.in_store_qty)
  t.bal += num(r.ord_qty) - num(r.shipped_qty) - num(r.in_store_qty); t.cbm += num(r.approx_cbm)
}
export function buildStockBlocks(stock, { period = 'All', customer = 'All', q = '' } = {}) {
  const needle = q.trim().toLowerCase()
  const rows = stock
    .filter((r) => (period === 'All' || r.period === period) && (customer === 'All' || r.customer === customer))
    .filter((r) => !needle || [r.customer, r.sc, r.model, r.size, r.remarks, r.remarks2].join(' ').toLowerCase().includes(needle))
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
  const blocks = []; let cur = null
  for (const r of rows) {
    if (!cur || cur.customer !== r.customer || cur.period !== r.period) {
      cur = { key: `${r.period}|${r.customer}|${blocks.length}`, customer: r.customer, period: r.period, rows: [], totals: zeroT() }
      blocks.push(cur)
    }
    const prev = cur.rows[cur.rows.length - 1]
    cur.rows.push({ ...r, showSc: !prev || prev.sc !== r.sc, bal: num(r.ord_qty) - num(r.shipped_qty) - num(r.in_store_qty) })
    addT(cur.totals, r)
  }
  const total = zeroT(); blocks.forEach((b) => { for (const k in total) total[k] += b.totals[k] })
  return { blocks, total, count: rows.length }
}

/* ------------------------------------------------------------------ */
/*  LOADING MODEL                                                       */
/* ------------------------------------------------------------------ */
const keyOf = (c, pc, seq) => `${String(c || '').trim().toLowerCase()}|${String(pc ?? '').trim()}|${seq ?? ''}`

export function buildLoading({ orders = [], containers = [], items = [], types = [], stock = [] }) {
  const typeMap = new Map(types.map((t) => [t.code, t]))
  const orderMap = new Map(orders.map((o) => [o.id, o]))
  const contMap = new Map(containers.map((c) => [c.id, c]))

  const stockByKey = new Map()
  for (const s of stock) {
    const k = keyOf(s.customer, s.sc, s.seq); const e = stockByKey.get(k) || { in_store: 0, shipped: 0, ord: 0 }
    e.in_store += num(s.in_store_qty); e.shipped += num(s.shipped_qty); e.ord += num(s.ord_qty); stockByKey.set(k, e)
  }

  const allocBy = new Map(), loadedBy = new Map(), byOC = new Map(), itemsByC = new Map()
  for (const it of items) {
    const c = contMap.get(it.container_id), o = orderMap.get(it.order_id)
    if (!c || !o) continue
    const q = num(it.qty)
    allocBy.set(o.id, (allocBy.get(o.id) || 0) + q)
    if (c.status === 'loaded') loadedBy.set(o.id, (loadedBy.get(o.id) || 0) + q)
    byOC.set(`${o.id}|${c.id}`, it)
    if (!itemsByC.has(c.id)) itemsByC.set(c.id, [])
    itemsByC.get(c.id).push({ ...it, order: o, qty: q, cbm_per_bike: cbmOf(o.carton_l, o.carton_w, o.carton_h), cbm: q * cbmOf(o.carton_l, o.carton_w, o.carton_h) })
  }

  const orderRows = orders
    .map((o) => {
      const cbm = cbmOf(o.carton_l, o.carton_w, o.carton_h)
      const alloc = allocBy.get(o.id) || 0, loaded = loadedBy.get(o.id) || 0
      return {
        ...o, cbm_per_bike: cbm, alloc, loaded, pending: alloc - loaded,
        bal_total: num(o.order_qty) - alloc,                    // TTL Bal
        bal_plan: num(o.plan_qty) - alloc,                      // Bal from plan / 90% qty
        fgs_bal: num(o.qty_in_fgs) - alloc,                     // BAL From Plan Qty (Sportano) = Qty in FGS - allocated
        prod_cbm: Math.max(0, num(o.order_qty) - num(o.production_bal) - alloc) * cbm,   // Total BL CBM (PCM)
        alloc_cbm: alloc * cbm,
        stock: stockByKey.get(keyOf(o.customer, o.pc_no, o.seq)) || null,
      }
    })
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
  const orderById = new Map(orderRows.map((o) => [o.id, o]))

  const containerRows = containers
    .map((c) => {
      const t = typeMap.get(c.type_code); const lines = (itemsByC.get(c.id) || []).filter((l) => l.qty > 0)
        .sort((a, b) => a.order.sort_order - b.order.sort_order)
      const qty = lines.reduce((s, l) => s + l.qty, 0), cbm = lines.reduce((s, l) => s + l.cbm, 0)
      const cap = t ? num(t.capacity_cbm) : 0
      return { ...c, type: t || null, capacity: cap, lines, qty, cbm, util: cap ? (cbm / cap) * 100 : 0, lineCount: lines.length }
    })
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)

  const customers = new Map()
  for (const o of orderRows) {
    const s = customers.get(o.customer) || { name: o.customer, lines: 0, order: 0, plan: 0, alloc: 0, loaded: 0, pending: 0, bal: 0, cbm: 0, containers: { planned: 0, done: 0, loaded: 0, total: 0 } }
    s.lines++; s.order += num(o.order_qty); s.plan += num(o.plan_qty); s.alloc += o.alloc; s.loaded += o.loaded
    s.pending += o.pending; s.bal += o.bal_total; s.cbm += o.alloc_cbm; customers.set(o.customer, s)
  }
  for (const c of containerRows) {
    const s = customers.get(c.customer) || { name: c.customer, lines: 0, order: 0, plan: 0, alloc: 0, loaded: 0, pending: 0, bal: 0, cbm: 0, containers: { planned: 0, done: 0, loaded: 0, total: 0 } }
    s.containers[c.status]++; s.containers.total++; customers.set(c.customer, s)
  }
  const customerList = [...customers.values()].sort((a, b) => a.name.localeCompare(b.name))
  return { typeMap, orderRows, orderById, containerRows, customers: customerList, byOC, contMap }
}

/* ------------------------------------------------------------------ */
/*  ALERTS – "prepare for loading" 1 day before the ACTUAL loading date  */
/* ------------------------------------------------------------------ */
export function buildAlerts(containerRows, today = todayISO()) {
  const out = []
  for (const c of containerRows) {
    if (c.status === 'loaded' || !c.actual_load_date) continue
    const d = daysBetween(today, c.actual_load_date)
    if (d === 1) out.push({ id: `${c.id}-t1`, kind: 'tomorrow', days: d, container: c })
    else if (d === 0) out.push({ id: `${c.id}-t0`, kind: 'today', days: d, container: c })
    else if (d < 0) out.push({ id: `${c.id}-od`, kind: 'overdue', days: d, container: c })
  }
  const rank = { overdue: 0, today: 1, tomorrow: 2 }
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || a.container.actual_load_date.localeCompare(b.container.actual_load_date))
}

/* ------------------------------------------------------------------ */
/*  CALCULATOR  (from the CBM sheets + the packing scratch sheet)        */
/* ------------------------------------------------------------------ */
// Bikes per "row" of cartons across the container (carton length runs along the container length).
export function bikesPerRow(cont, carton, { clearW = 0, clearH = 0, override = null } = {}) {
  if (override > 0) return Math.floor(override)
  if (!carton.w || !carton.h) return 0
  const across = Math.floor(Math.max(0, num(cont.w) - clearW) / carton.w)
  const layers = Math.floor(Math.max(0, num(cont.h) - clearH) / carton.h)
  return across * layers
}
export function calcLoad(cont, lines, opts = {}) {
  const cap = num(cont.capacity) * (num(opts.usable ?? 100) / 100)
  const out = lines.map((l) => {
    const carton = { l: num(l.l), w: num(l.w), h: num(l.h) }
    const cbmPer = cbmOf(carton.l, carton.w, carton.h), qty = num(l.qty)
    const perRow = bikesPerRow(cont, carton, { clearW: num(opts.clearW), clearH: num(opts.clearH), override: l.perRow })
    const rows = perRow > 0 ? qty / perRow : 0
    return { ...l, carton, cbmPer, qty, cbm: qty * cbmPer, perRow, rows, length: rows * carton.l,
      maxByCbm: cbmPer > 0 && cap > 0 ? Math.floor(cap / cbmPer) : 0,
      maxByRows: perRow > 0 && carton.l > 0 ? perRow * Math.floor(num(cont.l) / carton.l) : 0 }
  })
  const totalQty = out.reduce((s, l) => s + l.qty, 0), totalCbm = out.reduce((s, l) => s + l.cbm, 0)
  const length = out.reduce((s, l) => s + l.length, 0)
  return {
    lines: out, totalQty, totalCbm, capacity: cap, util: cap ? (totalCbm / cap) * 100 : 0, remainingCbm: cap - totalCbm,
    length, remainingLength: num(cont.l) - length, fitsCbm: totalCbm <= cap + 1e-9, fitsLength: length <= num(cont.l) + 1e-9,
  }
}
// "90% calculation" block of the PCM sheet: how many to plan, what is left, how many containers
export function planCalc({ order, pct = 90, step = 10, allocated = 0, cbmPer = 0, capacity = 65 }) {
  const raw = (num(order) * num(pct)) / 100
  const plan = step > 1 ? Math.floor(raw / step) * step : Math.floor(raw)
  const balPlan = plan - num(allocated), balTotal = num(order) - num(allocated)
  const remCbm = Math.max(0, balTotal) * cbmPer
  return { plan, balPlan, balTotal, remCbm, containersNeeded: capacity > 0 ? remCbm / capacity : 0 }
}
