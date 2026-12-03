// Loading-plan Excel import: reads your old loading sheets (Sportano / PCM layout) or an Excel exported from this site,
// compares it with what is already in the database, and works out the smallest set of changes.
//   parseLoadingFile()  -> reads the file
//   planImport()        -> decides what is NEW / CHANGED / UNCHANGED (nothing is written here)
//   applyImport()       -> writes only the new / changed things.  Existing data that is not in the file is never deleted.
import { parseCarton } from './calc.js'
import { num } from './util.js'

const norm = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const txt = (v) => (v == null ? '' : String(v).trim())
const intOf = (v) => { const x = Number(v); return Number.isFinite(x) ? Math.max(0, Math.round(x)) : 0 }
const optInt = (v) => (v === undefined ? undefined : intOf(v))      // undefined = formula without a saved result -> leave the value alone

function cellValue(cell) {
  let v = cell?.value
  if (v == null) return null
  if (v instanceof Date) return v
  if (typeof v === 'object') {
    if ('formula' in v || 'sharedFormula' in v) { if (v.result == null) return undefined; v = v.result }
    else if ('result' in v) v = v.result
    else if (v.richText) v = v.richText.map((t) => t.text).join('')
    else if (v.text !== undefined) v = v.text
    else return null
  }
  return v
}

const RX = {
  model: /^(modelno|model|styledescription|stylename|style|description)$/,
  order: /^(or\w{0,3}er?qty|orderqty|ttlqty|totalqty|orderquantity)$/,
  pc: /^(pcno|pc|scno|sc)$/, seq: /^(seqno|seq|sequence)$/, color: /^(colou?r)$/, size: /^size$/,
  carton: /(carto+n|carton|measur|massur)/, plan: /^(planqty|90qty|plan|planquantity)$/,
  fgs: /^(qtyinfgs|infgs|fgsqty|qtyinfgstock)$/, prod: /^(productionbal|productionbalance|prodbal)$/, cust: /^(cust|customer|buyer)$/,
}

export async function parseLoadingFile(file, { sheet } = {}) {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  const buf = file.arrayBuffer ? await file.arrayBuffer() : file
  await wb.xlsx.load(buf)
  const candidates = []
  let best = null
  for (const ws of wb.worksheets) {
    if (sheet && ws.name !== sheet) continue
    const p = parseSheet(ws)
    if (p) { candidates.push(ws.name); if (!best) best = p }
  }
  if (!best) throw new Error('Could not find a loading table. The sheet needs a header row with Model (or Style Description) and Order Qty (or TTL QTY).')
  if (!sheet) { for (const ws of wb.worksheets) if (!candidates.includes(ws.name) && parseSheet(ws)) candidates.push(ws.name) }
  return { ...best, candidates }
}

function parseSheet(ws) {
  const val = (r, c) => cellValue(ws.getCell(r, c))
  let hr = 0, cols = {}
  for (let r = 1; r <= Math.min(ws.rowCount, 25) && !hr; r++) {
    const row = ws.getRow(r); const found = {}
    row.eachCell({ includeEmpty: false }, (cell, c) => { const k = norm(cellValue(cell)); if (!k) return; for (const [name, rx] of Object.entries(RX)) if (found[name] == null && rx.test(k)) found[name] = c })
    if (found.model && found.order) { hr = r; cols = found }
  }
  if (!hr) return null
  if (!cols.seq) cols.seq = cols.pc ? cols.pc + 1 : cols.model - 1                // PCM file: PC / Seq columns have no header
  if (!cols.pc) cols.pc = Math.max(1, cols.seq - 1)
  const warnings = []

  // ---- container columns --------------------------------------------------
  const containers = []
  const maxC = ws.columnCount
  for (let c = cols.model + 1; c <= maxC; c++) {
    const head = norm(val(hr, c))
    const above2 = txt(val(hr - 2, c)), above1 = txt(val(hr - 1, c)), above3 = txt(val(hr - 3, c))
    let m = null
    if (head === 'qty') {                                                          // old Excel layout: Qty / CBM pairs
      m = { col: c, label: above1 || above2, statusText: above3, typeText: above2, numText: above1, code: null }
    } else if (hr > 2 && /^[A-Za-z0-9]+-\d+$/.test(above2) && head !== 'cbm') {      // Excel exported from this site
      m = { col: c, label: above2, statusText: above1, typeText: above1, numText: '', code: above2 }
    }
    if (m) {
      const s = norm(m.statusText)
      m.status = s.includes('loaded') ? 'loaded' : s.startsWith('done') || s.includes('plandone') ? 'done' : 'planned'
      const t = /(\d{2})\s*['"]?\s*(hc|gp|hq|ot|rf)/i.exec(`${m.typeText}`); m.type = t ? (t[1] + t[2]).toUpperCase() : null
      const n = m.code ? Number((/-(\d+)$/.exec(m.code) || [])[1]) : parseInt(m.numText, 10)
      m.seq_no = Number.isFinite(n) && n > 0 ? n : containers.length + 1
      containers.push(m)
    }
  }

  // container numbers in the file must be unique (your PCM sheet labels the 20GP as "13" again) - otherwise use the column order
  if (new Set(containers.map((m) => m.seq_no)).size !== containers.length) { containers.forEach((m, i) => { if (!m.code) m.seq_no = i + 1 }); warnings.push('Container numbers in the file repeat - the column order (1, 2, 3...) was used instead') }

  // ---- lines ----------------------------------------------------------------
  const lines = []; let cust = null, lastPc = null; const custCount = new Map()
  for (let r = hr + 1; r <= ws.rowCount; r++) {
    if (cols.cust) { const a = txt(val(r, cols.cust)); if (a && !/^total/i.test(a)) cust = a }
    const model = txt(val(r, cols.model))
    if (!model || /^((sub)?total|cbm$|utili[sz]ation)/i.test(model)) continue
    const cartonRaw = cols.carton ? txt(val(r, cols.carton)) : ''
    const carton = cartonRaw ? parseCarton(cartonRaw) : null
    if (cols.carton && !carton) warnings.push(`Row ${r} (${model}): carton size "${cartonRaw}" not understood - kept empty`)
    const seqRaw = val(r, cols.seq)
    let pc = txt(val(r, cols.pc)); if (pc) lastPc = pc; else if (seqRaw !== '' && seqRaw != null) pc = lastPc || ''     // PC typed once per block -> carry down
    const line = {
      row: r, customer: cust, pc_no: pc || null, seq: seqRaw === '' || seqRaw == null ? null : intOf(seqRaw), model,
      color: cols.color ? txt(val(r, cols.color)) || null : undefined, size: cols.size ? txt(val(r, cols.size)) || null : undefined,
      carton: carton || undefined, order_qty: optInt(val(r, cols.order)),
      plan_qty: cols.plan ? optInt(val(r, cols.plan)) : undefined, qty_in_fgs: cols.fgs ? optInt(val(r, cols.fgs)) : undefined, production_bal: cols.prod ? optInt(val(r, cols.prod)) : undefined,
      qtys: containers.map((m) => { const v = val(r, m.col); return v === '' || v == null || isNaN(Number(v)) ? null : intOf(v) }),
    }
    if (cust) custCount.set(cust, (custCount.get(cust) || 0) + 1)
    lines.push(line)
  }
  if (!lines.length) return null
  const customers = [...custCount.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0])
  return { sheet: ws.name, headerRow: hr, has: { color: !!cols.color, size: !!cols.size, carton: !!cols.carton, plan: !!cols.plan, fgs: !!cols.fgs, prod: !!cols.prod }, lines, containers, customers, warnings }
}

/* ======================================================================== */
const same = (a, b) => (a ?? '') === (b ?? '')
const keyOf = (pc, seq) => `${String(pc ?? '').trim().toLowerCase()}|${seq ?? ''}`
const prefixFor = (customer, existing) => {
  const m = new Map(); existing.forEach((c) => { const x = /^([A-Za-z]+)-\d+$/.exec(c.code); if (x) m.set(x[1], (m.get(x[1]) || 0) + 1) })
  const top = [...m.entries()].sort((a, b) => b[1] - a[1])[0]
  return top ? top[0] : (customer.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'CNT')
}

// parsed: result of parseLoadingFile   ctx: { customer, orders, containers, items, types, canFinalize, canCreateContainers }
export function planImport(parsed, ctx, opts = {}) {
  const { customer } = ctx
  const orders = ctx.orders.filter((o) => o.customer === customer)
  const conts = ctx.containers.filter((c) => c.customer === customer)
  const allCodes = new Set(ctx.containers.map((c) => c.code.toLowerCase()))
  const itemKey = (cid, oid) => `${cid}|${oid}`
  const itemMap = new Map(ctx.items.map((i) => [itemKey(i.container_id, i.order_id), i]))
  const warnings = [...parsed.warnings]
  const prefix = prefixFor(customer, conts)

  // ---- containers ----
  const used = new Set()
  const cmap = parsed.containers.map((m) => {
    let ex = m.code ? conts.find((c) => c.code.toLowerCase() === m.code.toLowerCase()) : null
    if (!ex) ex = conts.find((c) => c.seq_no === m.seq_no && !used.has(c.id))
    if (ex) used.add(ex.id)
    const type = m.type && ctx.types.some((t) => t.code === m.type) ? m.type : ctx.types[0]?.code || '40HC'
    if (m.type && !ctx.types.some((t) => t.code === m.type)) warnings.push(`Container type "${m.type}" is not in Settings - ${type} used for new containers`)
    let code = m.code || `${prefix}-${String(m.seq_no).padStart(2, '0')}`
    if (!ex) { let k = 2; const base = code; while (allCodes.has(code.toLowerCase())) code = `${base}-${k++}`; allCodes.add(code.toLowerCase()) }
    let status = m.status
    if (!ex && status === 'loaded' && !ctx.canFinalize) { status = 'done'; warnings.push(`${code}: file says Loaded, but you may not set Loaded - it will be created as Plan Done`) }
    let statusPatch = null
    if (ex && opts.updateStatus && ex.status !== status) { if (status === 'loaded' && !ctx.canFinalize) warnings.push(`${ex.code}: status not changed to Loaded (needs the finalize function)`); else statusPatch = status }
    return { ...m, existing: ex || null, newRow: ex ? null : { customer, seq_no: m.seq_no, code, type_code: type, status }, code: ex ? ex.code : code, statusPatch }
  })
  const newContainers = ctx.canCreateContainers ? cmap.filter((c) => !c.existing).map((c) => c.newRow) : []
  if (!ctx.canCreateContainers && cmap.some((c) => !c.existing)) warnings.push('You do not have the "Create / edit containers" function - quantities for NEW containers are skipped')

  // ---- order lines ----
  const exMap = new Map(), exCount = new Map()
  orders.forEach((o) => { const k = keyOf(o.pc_no, o.seq); exCount.set(k, (exCount.get(k) || 0) + 1); exMap.set(k + '|' + (o.model || '').toLowerCase(), o); if (!exMap.has(k)) exMap.set(k, o) })
  const fileKeys = new Map(); parsed.lines.forEach((l) => { const k = keyOf(l.pc_no, l.seq); fileKeys.set(k, (fileKeys.get(k) || 0) + 1) })
  const lineRows = parsed.lines.map((l) => {
    let k = keyOf(l.pc_no, l.seq); if (fileKeys.get(k) > 1 || exCount.get(k) > 1) k = k + '|' + l.model.toLowerCase()
    const ex = exMap.get(k) || null
    const fields = { model: l.model }
    if (l.order_qty !== undefined) fields.order_qty = l.order_qty
    if (l.color !== undefined) fields.color = l.color
    if (l.size !== undefined) fields.size = l.size
    if (l.carton) { fields.carton_l = l.carton.l; fields.carton_w = l.carton.w; fields.carton_h = l.carton.h }
    if (l.plan_qty !== undefined) fields.plan_qty = l.plan_qty
    if (l.qty_in_fgs !== undefined) fields.qty_in_fgs = l.qty_in_fgs
    if (l.production_bal !== undefined) fields.production_bal = l.production_bal
    const patch = {}; if (ex) for (const [f, v] of Object.entries(fields)) if (!same(typeof v === 'number' ? num(v) : v, typeof ex[f] === 'number' ? num(ex[f]) : ex[f])) patch[f] = v
    return { line: l, existing: ex, fields, patch, status: !ex ? 'new' : Object.keys(patch).length ? 'changed' : 'same' }
  })

  // ---- quantities per container ----
  const itemOps = { insert: [], update: [], remove: [] }; let skippedLoaded = 0
  lineRows.forEach((lr) => {
    cmap.forEach((cm, j) => {
      const q = lr.line.qtys[j]
      const target = cm.existing
      if (!target && !ctx.canCreateContainers) return
      const loaded = target && target.status === 'loaded'
      const ex = lr.existing && target ? itemMap.get(itemKey(target.id, lr.existing.id)) : null
      const want = q && q > 0 ? q : 0
      if (want > 0) {
        if (ex && ex.qty === want) return
        if (loaded && !ctx.canFinalize) { skippedLoaded++; return }
        if (ex) itemOps.update.push({ id: ex.id, qty: want, from: ex.qty, line: lr, cm })
        else itemOps.insert.push({ line: lr, cm, qty: want, container_id: target?.id || null, order_id: lr.existing?.id || null })
      } else if (opts.zeroBlanks && ex && ex.qty > 0) {
        if (loaded && !ctx.canFinalize) { skippedLoaded++; return }
        itemOps.remove.push({ id: ex.id, from: ex.qty, line: lr, cm })
      }
    })
  })
  if (skippedLoaded) warnings.push(`${skippedLoaded} quantity change(s) in LOADED containers skipped (needs the finalize function)`)

  const stats = {
    lines: lineRows.length, newLines: lineRows.filter((x) => x.status === 'new').length, changedLines: lineRows.filter((x) => x.status === 'changed').length, sameLines: lineRows.filter((x) => x.status === 'same').length,
    containers: cmap.length, newContainers: newContainers.length, statusChanges: cmap.filter((c) => c.statusPatch).length,
    qtyAdd: itemOps.insert.length, qtyChange: itemOps.update.length, qtyRemove: itemOps.remove.length,
  }
  stats.existingLines = orders.length; stats.matched = stats.sameLines + stats.changedLines
  if (orders.length > 0 && stats.matched === 0 && stats.newLines > 0) warnings.unshift(`WRONG CUSTOMER? None of the ${stats.lines} lines in this file match the ${orders.length} existing lines of "${customer}". Check the customer above before importing.`)
  stats.suspicious = orders.length > 0 && stats.matched === 0 && stats.newLines > 0
  stats.nothing = !stats.newLines && !stats.changedLines && !stats.newContainers && !stats.statusChanges && !stats.qtyAdd && !stats.qtyChange && !stats.qtyRemove
  return { customer, cmap, newContainers, lineRows, itemOps, stats, warnings, prefix }
}

// writes the plan.  `db` is the store's db object.  ctx.nextSort = first free sort_order for new order lines / containers
export async function applyImport(plan, db, ctx, onProgress = () => {}) {
  const step = (m) => onProgress(m)
  // 1) new containers
  const idByCode = new Map(plan.cmap.filter((c) => c.existing).map((c) => [c.code, c.existing.id]))
  if (plan.newContainers.length) {
    step(`Creating ${plan.newContainers.length} container(s)...`)
    let s = ctx.nextContainerSort
    const made = await db.insertMany('containers', plan.newContainers.map((c) => ({ ...c, sort_order: s++ })))
    made.forEach((c) => idByCode.set(c.code, c.id))
  }
  // 2) new order lines
  const idByLine = new Map(plan.lineRows.filter((l) => l.existing).map((l) => [l, l.existing.id]))
  const fresh = plan.lineRows.filter((l) => l.status === 'new')
  if (fresh.length) {
    step(`Adding ${fresh.length} order line(s)...`)
    let s = ctx.nextOrderSort
    const made = await db.insertMany('loading_orders', fresh.map((l) => ({
      customer: plan.customer, pc_no: l.line.pc_no, seq: l.line.seq, model: l.fields.model, color: l.fields.color ?? null, size: l.fields.size ?? null,
      carton_l: l.fields.carton_l ?? null, carton_w: l.fields.carton_w ?? null, carton_h: l.fields.carton_h ?? null,
      order_qty: l.fields.order_qty ?? 0, plan_qty: l.fields.plan_qty ?? 0, qty_in_fgs: l.fields.qty_in_fgs ?? 0, production_bal: l.fields.production_bal ?? 0, sort_order: s++,
    })))
    // link every new line to the row the database created for it (matched by content, not by position)
    const pool = [...made]; const sig = (o) => `${o.pc_no ?? ''}|${o.seq ?? ''}|${o.model}`
    fresh.forEach((l, i) => {
      let k = pool.findIndex((r) => sig(r) === sig({ pc_no: l.line.pc_no, seq: l.line.seq, model: l.fields.model }))
      if (k < 0 && made[i]) k = pool.indexOf(made[i])
      if (k >= 0) { idByLine.set(l, pool[k].id); pool.splice(k, 1) }
    })
  }
  // 3) changed order lines + container status
  const changed = plan.lineRows.filter((l) => l.status === 'changed')
  for (let i = 0; i < changed.length; i++) { step(`Updating order lines ${i + 1}/${changed.length}...`); await db.update('loading_orders', changed[i].existing.id, changed[i].patch) }
  for (const c of plan.cmap.filter((c) => c.statusPatch)) await db.update('containers', c.existing.id, { status: c.statusPatch })
  // 4) quantities
  for (const r of plan.itemOps.remove) await db.remove('container_items', r.id)
  const ups = plan.itemOps.update
  for (let i = 0; i < ups.length; i++) { if (i % 10 === 0) step(`Updating quantities ${i + 1}/${ups.length}...`); await db.update('container_items', ups[i].id, { qty: ups[i].qty }) }
  const rows = plan.itemOps.insert.map((x) => ({ container_id: x.container_id || idByCode.get(x.cm.code), order_id: x.order_id || idByLine.get(x.line), qty: x.qty })).filter((x) => x.container_id && x.order_id)
  if (rows.length) { step(`Adding ${rows.length} container quantities...`); await db.insertMany('container_items', rows) }
}

// a blank file in the layout the importer understands
export async function buildLoadingTemplate() {
  const ExcelJS = (await import('exceljs')).default; const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Loading Plan')
  const left = ['Cust', 'PC No', 'Seq No', 'Model No', 'Color', 'Size', 'Carton Measurement', 'Order Qty', 'Plan Qty', 'Qty In FGS', 'Production Bal']
  ws.getRow(4).values = left
  const status = ['Done', '', '']; const nums = [1, 2, 3]
  for (let k = 0; k < 3; k++) { const c = left.length + 1 + k; ws.getCell(1, c).value = status[k] || null; ws.getCell(2, c).value = '1x40HC'; ws.getCell(3, c).value = nums[k]; ws.getCell(4, c).value = 'Qty' }
  ws.getRow(5).values = ['YourCustomer', 12345, 1, 'Example-Bike-20"', 'Red', '20"', '1090*200*570', 300, 270, 0, 0, 150, 120]
  ws.getRow(6).values = ['', 12345, 2, 'Example-Bike-24"', 'Blue', '24"', '1180*200*600', 200, 180, 0, 0, 0, 100, 80]
  ws.getRow(8).values = ['How to use: row 1 = status above each container (Done / Loaded / leave empty = Planned), row 2 = type (1x40HC, 1x20GP), row 3 = container number (1, 2, 3...). Add more "Qty" columns for more containers. Row 4 = headers (keep the names). Data starts at row 5.']
  ws.getRow(4).font = { bold: true, color: { argb: 'FFFFFFFF' } }; ws.getRow(4).eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } }))
  ;[14, 9, 8, 26, 10, 8, 20, 11, 10, 11, 14, 9, 9, 9].forEach((w, i) => (ws.getColumn(i + 1).width = w))
  return { blob: new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename: 'Loading Plan - import template.xlsx' }
}

// work out which customer a file belongs to: Cust column -> sheet name -> file name.  Returns '' when unsure.
export function guessCustomer(parsed, fileName, customers) {
  const n = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  const by = new Map(customers.map((c) => [n(c), c]))
  for (const c of parsed.customers) if (by.has(n(c))) return by.get(n(c))
  if (by.has(n(parsed.sheet))) return by.get(n(parsed.sheet))
  const f = n(fileName); let best = ''
  for (const [k, v] of by) if (k.length >= 3 && f.includes(k) && k.length > n(best).length) best = v
  return best
}
