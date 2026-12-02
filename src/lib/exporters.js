// All Excel / PDF builders.  They only BUILD files (return {blob, filename}); the pages call downloadBlob().
import { num, fdate, stamp, safeName, sheetName, STATUS_LABEL, pct } from './util.js'
import { cartonText } from './calc.js'

const INDIGO = '4F46E5', INDIGO_RGB = [79, 70, 229], YELLOW = 'FFF59D', RED = 'C00000'
const STATUS_FILL = { planned: 'E5E7EB', done: 'FEF3C7', loaded: 'DCFCE7' }
const MIME_X = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const thin = { style: 'thin', color: { argb: 'FFD1D5DB' } }
const box = { top: thin, left: thin, bottom: thin, right: thin }
const colL = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26) } return s }
const loadX = async () => (await import('exceljs')).default ?? (await import('exceljs'))
const loadPdf = async () => {
  const [jp, at] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const jsPDF = jp.jsPDF ?? jp.default?.jsPDF ?? jp.default
  const pick = [at.default, at.autoTable, at.default?.default, at.default?.autoTable].find((f) => typeof f === 'function')
  return { jsPDF, autoTable: pick }
}
const xBlob = async (wb) => new Blob([await wb.xlsx.writeBuffer()], { type: MIME_X })
const keyDate = (c) => c.status === 'loaded' ? c.final_load_date : (c.actual_load_date || c.expected_load_date)
const dateTag = (c) => c.status === 'loaded' ? `Loaded ${fdate(c.final_load_date)}` : c.actual_load_date ? `Actual ${fdate(c.actual_load_date)}` : c.expected_load_date ? `Exp. ${fdate(c.expected_load_date)}` : ''

function titleBlock(ws, title, sub, width) {
  ws.getCell('A1').value = title; ws.getCell('A1').font = { name: 'Arial', size: 16, bold: true, color: { argb: 'FF' + INDIGO } }
  ws.getCell('A2').value = sub; ws.getCell('A2').font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF6B7280' } }
  ws.getRow(1).height = 24
}
function headerRow(row, from, to, opt = {}) {
  for (let c = from; c <= to; c++) {
    const cell = row.getCell(c)
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + (opt.color || INDIGO) } }
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; cell.border = box
  }
  row.height = opt.height || 30
}
const styleRange = (row, from, to, font, fill) => {
  for (let c = from; c <= to; c++) {
    const cell = row.getCell(c); cell.font = { name: 'Arial', size: 10, ...font }; cell.border = box
    if (fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + fill } }
  }
}
const setNF = (cell, nf) => { cell.numFmt = nf }
const QTY = '#,##0;-#,##0;"-"', CBM = '#,##0.00;-#,##0.00;"-"'

/* ================================================================== */
/*  FGS STOCK                                                          */
/* ================================================================== */
const STOCK_HEAD = ['Cust', 'Sc', 'Seq', 'Model', 'Size', 'Ord Qty', 'Shipped Qty', 'Qty in Store', 'Balance to Produce', 'Approx CBM', 'Remarks', 'Remarks 2']
const stockSub = ({ period, customer }) => `Period: ${period}   |   Customer: ${customer}   |   Generated ${stamp()}`

export async function buildStockXlsx(view, opt) {
  const ExcelJS = await loadX(); const wb = new ExcelJS.Workbook(); wb.creator = 'FGS Live'
  const ws = wb.addWorksheet('FGS Stock', { views: [{ state: 'frozen', ySplit: 4 }] })
  titleBlock(ws, 'FGS Stock', stockSub(opt))
  const h = ws.getRow(4); STOCK_HEAD.forEach((t, i) => (h.getCell(i + 1).value = t)); headerRow(h, 1, 12)
  let r = 5, lastPeriod = null; const subRows = []
  for (const b of view.blocks) {
    if (opt.period === 'All' && b.period !== lastPeriod) {
      ws.mergeCells(r, 1, r, 12); const c = ws.getCell(r, 1); c.value = `Period ${b.period}`
      c.font = { name: 'Arial', bold: true, size: 10, color: { argb: 'FF' + INDIGO } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } }; r++; lastPeriod = b.period
    }
    const first = r
    b.rows.forEach((x, i) => {
      const row = ws.getRow(r)
      row.values = [i === 0 ? x.customer : '', x.showSc ? (isNaN(Number(x.sc)) ? x.sc : Number(x.sc)) : '', x.seq ?? '', x.model, x.size ?? '', num(x.ord_qty), num(x.shipped_qty), num(x.in_store_qty),
        { formula: `F${r}-G${r}-H${r}`, result: x.bal }, num(x.approx_cbm), x.remarks ?? '', x.remarks2 ?? '']
      styleRange(row, 1, 12, {}); row.getCell(1).font = { name: 'Arial', size: 10, bold: true }
      for (const c of [6, 7, 8, 9]) setNF(row.getCell(c), QTY); setNF(row.getCell(10), CBM)
      for (const c of [2, 3, 5]) row.getCell(c).alignment = { horizontal: 'center' }
      r++
    })
    const sr = ws.getRow(r); const t = b.totals
    sr.getCell(4).value = `Subtotal ${b.customer}`
    ;[[6, t.ord], [7, t.ship], [8, t.store], [9, t.bal], [10, t.cbm]].forEach(([c, v]) => { sr.getCell(c).value = { formula: `SUM(${colL(c)}${first}:${colL(c)}${r - 1})`, result: v } })
    styleRange(sr, 1, 12, { bold: true }, YELLOW); for (const c of [6, 7, 8, 9]) setNF(sr.getCell(c), QTY); setNF(sr.getCell(10), CBM)
    subRows.push(r); r++
  }
  const tr = ws.getRow(r); tr.getCell(1).value = 'Total'
  const T = view.total
  ;[[6, T.ord], [7, T.ship], [8, T.store], [9, T.bal], [10, T.cbm]].forEach(([c, v]) => { tr.getCell(c).value = { formula: subRows.length ? `SUM(${subRows.map((s) => colL(c) + s).join(',')})` : '0', result: v } })
  styleRange(tr, 1, 12, { bold: true, color: { argb: 'FF' + RED } }, 'FEE2E2'); for (const c of [6, 7, 8, 9]) setNF(tr.getCell(c), QTY); setNF(tr.getCell(10), CBM)
  ;[9, 7, 8, 34, 8, 11, 12, 12, 14, 12, 32, 28].forEach((w, i) => (ws.getColumn(i + 1).width = w))
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4' }
  return { blob: await xBlob(wb), filename: `FGS Stock - ${safeName(opt.period)}${opt.customer !== 'All' ? ' - ' + safeName(opt.customer) : ''}.xlsx` }
}

function pdfHeader(doc, title, sub) {
  const w = doc.internal.pageSize.getWidth()
  doc.setFillColor(...INDIGO_RGB); doc.rect(0, 0, w, 16, 'F')
  doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(title, 10, 10.5)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(sub, w - 10, 10.5, { align: 'right' })
  doc.setTextColor(0)
}
function pdfFooters(doc, label = 'FGS Live') {
  const n = doc.getNumberOfPages(), w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFontSize(7); doc.setTextColor(120)
    doc.text(`${label}  |  generated ${stamp()}`, 10, h - 5); doc.text(`Page ${i} / ${n}`, w - 10, h - 5, { align: 'right' })
  }
}
const pdfBlob = (doc) => doc.output('blob')

export async function buildStockPdf(view, opt) {
  const { jsPDF, autoTable } = await loadPdf()
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true })
  pdfHeader(doc, 'FGS Stock', `Period: ${opt.period}  |  Customer: ${opt.customer}`)
  const body = [], meta = []; let lastPeriod = null
  for (const b of view.blocks) {
    if (opt.period === 'All' && b.period !== lastPeriod) { body.push([{ content: `Period ${b.period}`, colSpan: 12 }]); meta.push('band'); lastPeriod = b.period }
    b.rows.forEach((x, i) => { body.push([i === 0 ? x.customer : '', x.showSc ? x.sc ?? '' : '', x.seq ?? '', x.model, x.size ?? '', num(x.ord_qty), num(x.shipped_qty), num(x.in_store_qty), x.bal, num(x.approx_cbm) ? num(x.approx_cbm).toFixed(2) : '-', x.remarks ?? '', x.remarks2 ?? '']); meta.push('row') })
    const t = b.totals
    body.push(['', '', '', `Subtotal ${b.customer}`, '', t.ord, t.ship, t.store, t.bal, t.cbm.toFixed(2), '', '']); meta.push('sub')
  }
  const T = view.total
  body.push(['Total', '', '', '', '', T.ord, T.ship, T.store, T.bal, T.cbm.toFixed(2), '', '']); meta.push('total')
  autoTable(doc, {
    startY: 20, head: [STOCK_HEAD], body, theme: 'grid', margin: { top: 20, left: 8, right: 8, bottom: 10 },
    styles: { fontSize: 7, cellPadding: 1.1, lineColor: [209, 213, 219], lineWidth: 0.1 },
    headStyles: { fillColor: INDIGO_RGB, textColor: 255, halign: 'center' },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 20 }, 1: { halign: 'center', cellWidth: 14 }, 2: { halign: 'center', cellWidth: 8 }, 3: { cellWidth: 52 }, 4: { halign: 'center', cellWidth: 12 }, 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' }, 8: { halign: 'right' }, 9: { halign: 'right' } },
    didParseCell: (d) => {
      if (d.section !== 'body') return; const m = meta[d.row.index]
      if (m === 'sub') { d.cell.styles.fillColor = [255, 245, 157]; d.cell.styles.fontStyle = 'bold' }
      if (m === 'total') { d.cell.styles.fillColor = [254, 226, 226]; d.cell.styles.textColor = [192, 0, 0]; d.cell.styles.fontStyle = 'bold' }
      if (m === 'band') { d.cell.styles.fillColor = [238, 242, 255]; d.cell.styles.textColor = INDIGO_RGB; d.cell.styles.fontStyle = 'bold' }
    },
    didDrawPage: () => pdfHeader(doc, 'FGS Stock', `Period: ${opt.period}  |  Customer: ${opt.customer}`),
  })
  pdfFooters(doc)
  return { blob: pdfBlob(doc), filename: `FGS Stock - ${safeName(opt.period)}${opt.customer !== 'All' ? ' - ' + safeName(opt.customer) : ''}.pdf` }
}

/* ================================================================== */
/*  LOADING SUMMARY  (customer wise)                                   */
/* ================================================================== */
export function customerBundle(model, name) {
  const orders = model.orderRows.filter((o) => o.customer === name)
  const containers = model.containerRows.filter((c) => c.customer === name).sort((a, b) => a.seq_no - b.seq_no)
  const s = model.customers.find((c) => c.name === name) || { lines: 0, order: 0, plan: 0, alloc: 0, loaded: 0, pending: 0, bal: 0, cbm: 0, containers: { planned: 0, done: 0, loaded: 0, total: 0 } }
  const qtyOf = (o, c) => model.byOC.get(`${o.id}|${c.id}`)?.qty || 0
  return { name, orders, containers, s, qtyOf }
}
const KPI = (s) => [['Order lines', s.lines], ['Order qty', s.order], ['Plan qty', s.plan], ['Allocated', s.alloc], ['Loaded', s.loaded], ['Pending (in plan)', s.pending], ['Balance (order - alloc.)', s.bal], ['Allocated CBM', +s.cbm.toFixed(2)]]
const MAT_LEFT = ['PC No', 'Seq', 'Model', 'Color', 'Size', 'Carton', 'CBM / Bike', 'Order Qty', 'Plan Qty', 'Allocated', 'Balance']

function customerSheet(wb, used, b, today) {
  const ws = wb.addWorksheet(sheetName(b.name, used), { views: [{ state: 'frozen', xSplit: 3, ySplit: 9 }] })
  titleBlock(ws, `Loading Summary - ${b.name}`, `Generated ${stamp()}`)
  KPI(b.s).forEach(([k, v], i) => {
    const kc = ws.getCell(4, 1 + i * 1 + (i > 2 ? 0 : 0)); void kc
  })
  // KPI strip (labels row 4, values row 5) laid over the first columns
  const kcols = [1, 3, 4, 5, 6, 7, 8, 9]
  KPI(b.s).forEach(([k, v], i) => {
    const l = ws.getCell(4, kcols[i]), val = ws.getCell(5, kcols[i])
    l.value = k; l.font = { name: 'Arial', size: 8, bold: true, color: { argb: 'FF6B7280' } }
    val.value = v; val.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF' + INDIGO } }; val.numFmt = i === 7 ? '#,##0.00' : '#,##0'; val.alignment = { horizontal: 'left' }
  })
  ws.getCell(6, 1).value = `Containers: ${b.s.containers.loaded} loaded  |  ${b.s.containers.done} plan done  |  ${b.s.containers.planned} planned  |  ${b.s.containers.total} total`
  ws.getCell(6, 1).font = { name: 'Arial', size: 9, italic: true }
  const L = MAT_LEFT.length, nC = b.containers.length
  // container header: 3 rows (code / status / date)
  b.containers.forEach((c, j) => {
    const col = L + 1 + j
    const a = ws.getCell(7, col), s = ws.getCell(8, col), d = ws.getCell(9, col)
    a.value = c.code; s.value = STATUS_LABEL[c.status] + (c.type_code ? ` | ${c.type_code}` : ''); d.value = dateTag(c)
    ;[a, s, d].forEach((x) => { x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; x.border = box; x.font = { name: 'Arial', size: 8, bold: x === a } })
    a.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + INDIGO } }; a.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    s.fill = d.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + STATUS_FILL[c.status] } }
    ws.getColumn(col).width = 12
  })
  const hr = ws.getRow(9); MAT_LEFT.forEach((t, i) => (hr.getCell(i + 1).value = t)); headerRow(hr, 1, L, { height: 28 })
  hr.height = 30
  let r = 10; const first = r
  const cbmRowSums = new Array(nC).fill(0), qtyColSums = new Array(nC).fill(0)
  for (const o of b.orders) {
    const row = ws.getRow(r)
    const cq = b.containers.map((c) => b.qtyOf(o, c))
    const alloc = cq.reduce((s, x) => s + x, 0)
    const cFirst = colL(L + 1), cLast = colL(L + Math.max(nC, 1))
    row.values = [o.pc_no ?? '', o.seq ?? '', o.model, o.color ?? '', o.size ?? '', cartonText(o), +o.cbm_per_bike.toFixed(6), num(o.order_qty), num(o.plan_qty),
      nC ? { formula: `SUM(${cFirst}${r}:${cLast}${r})`, result: alloc } : 0, { formula: `H${r}-J${r}`, result: num(o.order_qty) - alloc }, ...cq.map((x) => (x || null))]
    styleRange(row, 1, L + nC, {})
    for (const c of [8, 9, 10, 11]) setNF(row.getCell(c), QTY); setNF(row.getCell(7), '0.0000')
    for (let j = 0; j < nC; j++) { const cell = row.getCell(L + 1 + j); setNF(cell, QTY); cell.alignment = { horizontal: 'center' }; qtyColSums[j] += cq[j]; cbmRowSums[j] += cq[j] * o.cbm_per_bike }
    if (num(o.order_qty) - alloc < 0) row.getCell(11).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFC00000' } }
    r++
  }
  const last = r - 1
  const tot = ws.getRow(r); tot.getCell(3).value = 'TOTAL'
  const sums = { 8: b.orders.reduce((s, o) => s + num(o.order_qty), 0), 9: b.orders.reduce((s, o) => s + num(o.plan_qty), 0), 10: b.orders.reduce((s, o) => s + o.alloc, 0) }
  sums[11] = sums[8] - sums[10]
  for (const c of [8, 9, 10, 11]) tot.getCell(c).value = { formula: `SUM(${colL(c)}${first}:${colL(c)}${last})`, result: sums[c] }
  for (let j = 0; j < nC; j++) { const cl = colL(L + 1 + j); tot.getCell(L + 1 + j).value = { formula: `SUM(${cl}${first}:${cl}${last})`, result: qtyColSums[j] } }
  styleRange(tot, 1, L + nC, { bold: true }, YELLOW); for (let c = 8; c <= L + nC; c++) { setNF(tot.getCell(c), QTY); if (c > L) tot.getCell(c).alignment = { horizontal: 'center' } }
  r++
  const cb = ws.getRow(r); cb.getCell(3).value = 'CBM'
  for (let j = 0; j < nC; j++) { const cl = colL(L + 1 + j); cb.getCell(L + 1 + j).value = { formula: `SUMPRODUCT(${cl}${first}:${cl}${last},$G$${first}:$G$${last})`, result: cbmRowSums[j] } ; setNF(cb.getCell(L + 1 + j), '#,##0.00'); cb.getCell(L + 1 + j).alignment = { horizontal: 'center' } }
  cb.getCell(10).value = { formula: `SUMPRODUCT(J${first}:J${last},G${first}:G${last})`, result: b.orders.reduce((s, o) => s + o.alloc_cbm, 0) }; setNF(cb.getCell(10), '#,##0.00')
  styleRange(cb, 1, L + nC, { bold: true }, 'EEF2FF'); r++
  const ut = ws.getRow(r); ut.getCell(3).value = 'Utilisation %'
  for (let j = 0; j < nC; j++) { const cap = b.containers[j].capacity; const cl = colL(L + 1 + j); ut.getCell(L + 1 + j).value = cap ? { formula: `${cl}${r - 1}/${cap}`, result: cbmRowSums[j] / cap } : ''; setNF(ut.getCell(L + 1 + j), '0%'); ut.getCell(L + 1 + j).alignment = { horizontal: 'center' } }
  styleRange(ut, 1, L + nC, { italic: true }, 'F9FAFB')
  ;[9, 6, 30, 14, 8, 14, 10, 10, 10, 11, 11].forEach((w, i) => (ws.getColumn(i + 1).width = w))
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  return ws
}

export async function buildLoadingXlsx(model, names, { full = false } = {}) {
  const ExcelJS = await loadX(); const wb = new ExcelJS.Workbook(); wb.creator = 'FGS Live'
  const used = new Set(); const bundles = names.map((n) => customerBundle(model, n))
  if (full || bundles.length > 1) {
    const ws = wb.addWorksheet(sheetName('Summary', used))
    titleBlock(ws, 'Loading Summary - All customers', `Generated ${stamp()}`)
    const head = ['Customer', 'Order lines', 'Order Qty', 'Plan Qty', 'Allocated', 'Loaded', 'Pending (in plan)', 'Balance', 'Allocated CBM', 'Containers', 'Loaded', 'Plan Done', 'Planned']
    const h = ws.getRow(4); head.forEach((t, i) => (h.getCell(i + 1).value = t)); headerRow(h, 1, head.length)
    let r = 5; const f = r
    for (const b of bundles) {
      const s = b.s, row = ws.getRow(r)
      row.values = [b.name, s.lines, s.order, s.plan, s.alloc, s.loaded, s.pending, { formula: `C${r}-E${r}`, result: s.bal }, +s.cbm.toFixed(2), s.containers.total, s.containers.loaded, s.containers.done, s.containers.planned]
      styleRange(row, 1, head.length, {}); row.getCell(1).font = { name: 'Arial', size: 10, bold: true }
      for (let c = 2; c <= 13; c++) setNF(row.getCell(c), c === 9 ? '#,##0.00' : QTY); r++
    }
    const t = ws.getRow(r); t.getCell(1).value = 'TOTAL'
    for (let c = 2; c <= 13; c++) { const tot = bundles.reduce((s, b) => s + ([null, null, b.s.lines, b.s.order, b.s.plan, b.s.alloc, b.s.loaded, b.s.pending, b.s.bal, b.s.cbm, b.s.containers.total, b.s.containers.loaded, b.s.containers.done, b.s.containers.planned][c] || 0), 0); t.getCell(c).value = { formula: `SUM(${colL(c)}${f}:${colL(c)}${r - 1})`, result: tot }; setNF(t.getCell(c), c === 9 ? '#,##0.00' : QTY) }
    styleRange(t, 1, head.length, { bold: true }, YELLOW)
    ;[22, 11, 11, 11, 11, 11, 14, 11, 13, 11, 9, 10, 9].forEach((w, i) => (ws.getColumn(i + 1).width = w))
  }
  for (const b of bundles) customerSheet(wb, used, b)
  const fname = names.length === 1 ? `Loading Summary - ${safeName(names[0])}.xlsx` : 'Loading Summary - All Customers.xlsx'
  return { blob: await xBlob(wb), filename: fname }
}

function pdfCustomerPage(doc, autoTable, b, first) {
  if (!first) doc.addPage()
  pdfHeader(doc, `Loading Summary - ${b.name}`, `${b.s.containers.loaded} loaded | ${b.s.containers.done} plan done | ${b.s.containers.planned} planned`)
  const s = b.s
  doc.setFontSize(8.5); doc.setTextColor(60)
  doc.text(`Lines ${s.lines}   |   Order ${s.order.toLocaleString()}   |   Plan ${s.plan.toLocaleString()}   |   Allocated ${s.alloc.toLocaleString()}   |   Loaded ${s.loaded.toLocaleString()}   |   Pending ${s.pending.toLocaleString()}   |   Balance ${s.bal.toLocaleString()}   |   CBM ${s.cbm.toFixed(2)}`, 10, 22)
  doc.setTextColor(0)
  const CH = 12                                                      // containers per table
  const chunks = []; for (let i = 0; i < Math.max(b.containers.length, 1); i += CH) chunks.push(b.containers.slice(i, i + CH))
  let y = 26
  chunks.forEach((cs, ci) => {
    const head = [['PC No', 'Seq', 'Model', 'Size', 'CBM/Bk', 'Order', 'Plan', 'Alloc.', 'Bal.', ...cs.map((c) => `${c.code}`)],
      ['', '', '', '', '', '', '', '', '', ...cs.map((c) => `${STATUS_LABEL[c.status]}\n${keyDate(c) ? fdate(keyDate(c)).replace(/ 20(\d\d)$/, " '$1") : ''}`)]]
    const body = b.orders.map((o) => [o.pc_no ?? '', o.seq ?? '', o.model + (o.color ? ` (${o.color})` : ''), o.size ?? '', o.cbm_per_bike.toFixed(3), num(o.order_qty), num(o.plan_qty), o.alloc, num(o.order_qty) - o.alloc, ...cs.map((c) => b.qtyOf(o, c) || '')])
    const totRow = ['', '', 'TOTAL', '', '', b.orders.reduce((x, o) => x + num(o.order_qty), 0), b.orders.reduce((x, o) => x + num(o.plan_qty), 0), b.orders.reduce((x, o) => x + o.alloc, 0), b.orders.reduce((x, o) => x + num(o.order_qty) - o.alloc, 0),
      ...cs.map((c) => b.orders.reduce((x, o) => x + b.qtyOf(o, c), 0) || '')]
    const cbmRow = ['', '', 'CBM', '', '', '', '', '', '', ...cs.map((c) => b.orders.reduce((x, o) => x + b.qtyOf(o, c) * o.cbm_per_bike, 0).toFixed(2))]
    body.push(totRow, cbmRow)
    autoTable(doc, {
      startY: y, head, body, theme: 'grid', margin: { top: 20, left: 8, right: 8, bottom: 10 },
      styles: { fontSize: 6.5, cellPadding: 0.9, lineColor: [209, 213, 219], lineWidth: 0.1, halign: 'center' },
      headStyles: { fillColor: INDIGO_RGB, textColor: 255, fontSize: 6.5 },
      columnStyles: { 2: { halign: 'left', cellWidth: 44 }, 0: { cellWidth: 11 }, 1: { cellWidth: 7 }, 3: { cellWidth: 10 } },
      didParseCell: (d) => {
        const lastN = body.length
        if (d.section === 'head' && d.row.index === 1 && d.column.index >= 9) { const c = cs[d.column.index - 9]; d.cell.styles.fillColor = c.status === 'loaded' ? [220, 252, 231] : c.status === 'done' ? [254, 243, 199] : [229, 231, 235]; d.cell.styles.textColor = 40; d.cell.styles.fontSize = 5.5 }
        if (d.section === 'head' && d.row.index === 1 && d.column.index < 9) d.cell.styles.fillColor = INDIGO_RGB
        if (d.section === 'body' && d.row.index === lastN - 2) { d.cell.styles.fillColor = [255, 245, 157]; d.cell.styles.fontStyle = 'bold' }
        if (d.section === 'body' && d.row.index === lastN - 1) { d.cell.styles.fillColor = [238, 242, 255]; d.cell.styles.fontStyle = 'bold' }
        if (d.section === 'body' && d.column.index === 2 && d.row.index < lastN - 2) d.cell.styles.halign = 'left'
      },
      didDrawPage: () => pdfHeader(doc, `Loading Summary - ${b.name}`, `${b.s.containers.loaded} loaded | ${b.s.containers.done} plan done | ${b.s.containers.planned} planned`),
    })
    y = doc.lastAutoTable.finalY + 4
  })
  // container list
  if (b.containers.length) {
    autoTable(doc, {
      startY: y + 1, margin: { top: 20, left: 8, right: 8, bottom: 10 }, theme: 'grid',
      head: [['Container', 'Type', 'Status', 'Expected', 'Actual', 'Final (loaded)', 'Qty', 'CBM', 'Util. %']],
      body: b.containers.map((c) => [c.code, c.type_code, STATUS_LABEL[c.status], fdate(c.expected_load_date), fdate(c.actual_load_date), fdate(c.final_load_date), c.qty, c.cbm.toFixed(2), c.capacity ? Math.round(c.util) + '%' : '']),
      styles: { fontSize: 7, cellPadding: 1, lineColor: [209, 213, 219], lineWidth: 0.1 }, headStyles: { fillColor: [99, 102, 241], textColor: 255 },
      didParseCell: (d) => { if (d.section === 'body' && d.column.index === 2) { const st = b.containers[d.row.index].status; d.cell.styles.fillColor = st === 'loaded' ? [220, 252, 231] : st === 'done' ? [254, 243, 199] : [229, 231, 235]; d.cell.styles.fontStyle = 'bold' } },
    })
  }
}
export async function buildLoadingPdf(model, names) {
  const { jsPDF, autoTable } = await loadPdf()
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true })
  const bundles = names.map((n) => customerBundle(model, n))
  if (bundles.length > 1) {
    pdfHeader(doc, 'Loading Summary - All customers', `${bundles.length} customers`)
    const body = bundles.map((b) => [b.name, b.s.lines, b.s.order, b.s.plan, b.s.alloc, b.s.loaded, b.s.pending, b.s.bal, b.s.cbm.toFixed(2), b.s.containers.total, b.s.containers.loaded, b.s.containers.done, b.s.containers.planned])
    const sum = (i) => bundles.reduce((x, b) => x + [0, b.s.lines, b.s.order, b.s.plan, b.s.alloc, b.s.loaded, b.s.pending, b.s.bal, b.s.cbm, b.s.containers.total, b.s.containers.loaded, b.s.containers.done, b.s.containers.planned][i], 0)
    body.push(['TOTAL', ...Array.from({ length: 12 }, (_, i) => (i + 1 === 8 ? sum(8).toFixed(2) : sum(i + 1)))])
    autoTable(doc, { startY: 22, head: [['Customer', 'Lines', 'Order', 'Plan', 'Allocated', 'Loaded', 'Pending', 'Balance', 'CBM', 'Containers', 'Loaded', 'Plan Done', 'Planned']], body, theme: 'grid',
      styles: { fontSize: 8, cellPadding: 1.4, halign: 'center', lineColor: [209, 213, 219], lineWidth: 0.1 }, headStyles: { fillColor: INDIGO_RGB, textColor: 255 }, columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
      didParseCell: (d) => { if (d.section === 'body' && d.row.index === body.length - 1) { d.cell.styles.fillColor = [255, 245, 157]; d.cell.styles.fontStyle = 'bold' } } })
    bundles.forEach((b) => pdfCustomerPage(doc, autoTable, b, false))
  } else bundles.forEach((b, i) => pdfCustomerPage(doc, autoTable, b, i === 0))
  pdfFooters(doc)
  return { blob: pdfBlob(doc), filename: names.length === 1 ? `Loading Summary - ${safeName(names[0])}.pdf` : 'Loading Summary - All Customers.pdf' }
}

/* ================================================================== */
/*  CONTAINERS  (combined / separate, Excel / PDF)                      */
/* ================================================================== */
const CHEAD = ['#', 'PC No', 'Seq', 'Model', 'Color', 'Size', 'Carton (mm)', 'Qty', 'CBM / Bike', 'CBM']
const infoPairs = (c) => [['Customer', c.customer], ['Container', c.code], ['Container No.', c.container_no || ''], ['Type', `${c.type_code}${c.type ? ` (${c.type.capacity_cbm} CBM)` : ''}`], ['Status', STATUS_LABEL[c.status]],
  ['Expected loading', fdate(c.expected_load_date)], ['Actual loading', fdate(c.actual_load_date)], ['Final loading', fdate(c.final_load_date)], ['Notes', c.notes || '']]

function containerSheet(wb, used, c) {
  const ws = wb.addWorksheet(sheetName(c.code, used))
  titleBlock(ws, `Container ${c.code} - ${c.customer}`, `${STATUS_LABEL[c.status]}  |  generated ${stamp()}`)
  infoPairs(c).forEach(([k, v], i) => {
    const row = 4 + Math.floor(i / 3), col = 1 + (i % 3) * 4
    const a = ws.getCell(row, col), b2 = ws.getCell(row, col + 1)
    a.value = k; a.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF6B7280' } }; b2.value = v; b2.font = { name: 'Arial', size: 10, bold: true }
  })
  ws.getCell('A5').fill = undefined
  const stc = ws.getCell(5, 2 + 4); void stc
  const hr = ws.getRow(8); CHEAD.forEach((t, i) => (hr.getCell(i + 1).value = t)); headerRow(hr, 1, 10)
  let r = 9; const first = r
  c.lines.forEach((l, i) => {
    const row = ws.getRow(r), o = l.order
    row.values = [i + 1, o.pc_no ?? '', o.seq ?? '', o.model, o.color ?? '', o.size ?? '', cartonText(o), l.qty, +l.cbm_per_bike.toFixed(6), { formula: `H${r}*I${r}`, result: l.cbm }]
    styleRange(row, 1, 10, {}); setNF(row.getCell(8), QTY); setNF(row.getCell(9), '0.0000'); setNF(row.getCell(10), '#,##0.00'); row.getCell(1).alignment = { horizontal: 'center' }
    r++
  })
  const t = ws.getRow(r); t.getCell(4).value = 'TOTAL'
  t.getCell(8).value = { formula: c.lines.length ? `SUM(H${first}:H${r - 1})` : '0', result: c.qty }; t.getCell(10).value = { formula: c.lines.length ? `SUM(J${first}:J${r - 1})` : '0', result: c.cbm }
  styleRange(t, 1, 10, { bold: true }, YELLOW); setNF(t.getCell(8), QTY); setNF(t.getCell(10), '#,##0.00'); r++
  if (c.capacity) {
    const u = ws.getRow(r); u.getCell(4).value = `Capacity ${c.capacity} CBM  |  Utilisation`; u.getCell(10).value = { formula: `J${r - 1}/${c.capacity}`, result: c.cbm / c.capacity }; setNF(u.getCell(10), '0.0%')
    styleRange(u, 1, 10, { bold: true }, 'EEF2FF')
  }
  ;[5, 10, 6, 34, 16, 8, 14, 9, 11, 10].forEach((w, i) => (ws.getColumn(i + 1).width = w))
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
}
function containerSummarySheet(wb, used, list, title) {
  const ws = wb.addWorksheet(sheetName('Summary', used))
  titleBlock(ws, title, `${list.length} containers  |  generated ${stamp()}`)
  const head = ['Container', 'Customer', 'Type', 'Status', 'Expected', 'Actual', 'Final (loaded)', 'Container No.', 'Qty', 'CBM', 'Util. %']
  const h = ws.getRow(4); head.forEach((t, i) => (h.getCell(i + 1).value = t)); headerRow(h, 1, head.length)
  let r = 5; const f = r
  for (const c of list) {
    const row = ws.getRow(r)
    row.values = [c.code, c.customer, c.type_code, STATUS_LABEL[c.status], fdate(c.expected_load_date), fdate(c.actual_load_date), fdate(c.final_load_date), c.container_no || '', c.qty, +c.cbm.toFixed(2), c.capacity ? c.cbm / c.capacity : '']
    styleRange(row, 1, head.length, {}); row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + STATUS_FILL[c.status] } }; row.getCell(4).font = { name: 'Arial', size: 10, bold: true }
    setNF(row.getCell(9), QTY); setNF(row.getCell(10), '#,##0.00'); setNF(row.getCell(11), '0%'); r++
  }
  const t = ws.getRow(r); t.getCell(1).value = 'TOTAL'
  t.getCell(9).value = { formula: `SUM(I${f}:I${r - 1})`, result: list.reduce((s, c) => s + c.qty, 0) }; t.getCell(10).value = { formula: `SUM(J${f}:J${r - 1})`, result: list.reduce((s, c) => s + c.cbm, 0) }
  styleRange(t, 1, head.length, { bold: true }, YELLOW); setNF(t.getCell(9), QTY); setNF(t.getCell(10), '#,##0.00')
  ;[12, 18, 8, 12, 13, 13, 14, 16, 9, 10, 9].forEach((w, i) => (ws.getColumn(i + 1).width = w))
}
async function oneContainerXlsx(c) {
  const ExcelJS = await loadX(); const wb = new ExcelJS.Workbook(); containerSheet(wb, new Set(), c)
  return { blob: await xBlob(wb), filename: `Container ${safeName(c.code)} - ${safeName(c.customer)}.xlsx` }
}
function pdfContainerPage(doc, autoTable, c, first) {
  if (!first) doc.addPage()
  pdfHeader(doc, `Container ${c.code} - ${c.customer}`, `${STATUS_LABEL[c.status]} | ${c.type_code}`)
  const pairs = infoPairs(c)
  autoTable(doc, { startY: 21, theme: 'plain', body: [0, 1, 2].map((i) => pairs.slice(i * 3, i * 3 + 3).flatMap(([k, v]) => [k, String(v ?? '')])), styles: { fontSize: 8, cellPadding: 0.9 },
    columnStyles: { 0: { fontStyle: 'bold', textColor: [107, 114, 128], cellWidth: 28 }, 2: { fontStyle: 'bold', textColor: [107, 114, 128], cellWidth: 28 }, 4: { fontStyle: 'bold', textColor: [107, 114, 128], cellWidth: 28 } }, margin: { top: 20, left: 8, right: 8 } })
  const body = c.lines.map((l, i) => [i + 1, l.order.pc_no ?? '', l.order.seq ?? '', l.order.model, l.order.color ?? '', l.order.size ?? '', cartonText(l.order), l.qty, l.cbm_per_bike.toFixed(4), l.cbm.toFixed(2)])
  body.push(['', '', '', 'TOTAL', '', '', '', c.qty, '', c.cbm.toFixed(2)])
  if (c.capacity) body.push(['', '', '', `Capacity ${c.capacity} CBM - utilisation`, '', '', '', '', '', Math.round(c.util * 10) / 10 + '%'])
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 3, head: [CHEAD], body, theme: 'grid', margin: { top: 20, left: 8, right: 8, bottom: 10 },
    styles: { fontSize: 7.5, cellPadding: 1.2, lineColor: [209, 213, 219], lineWidth: 0.1 }, headStyles: { fillColor: INDIGO_RGB, textColor: 255, halign: 'center' },
    columnStyles: { 0: { halign: 'center', cellWidth: 8 }, 2: { halign: 'center' }, 5: { halign: 'center' }, 7: { halign: 'right' }, 8: { halign: 'right' }, 9: { halign: 'right' } },
    didParseCell: (d) => { if (d.section === 'body' && d.row.index >= c.lines.length) { d.cell.styles.fillColor = d.row.index === c.lines.length ? [255, 245, 157] : [238, 242, 255]; d.cell.styles.fontStyle = 'bold' } },
    didDrawPage: () => pdfHeader(doc, `Container ${c.code} - ${c.customer}`, `${STATUS_LABEL[c.status]} | ${c.type_code}`),
  })
}
async function pdfOfContainers(list, title, withSummary) {
  const { jsPDF, autoTable } = await loadPdf()
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true })
  let first = true
  if (withSummary) {
    pdfHeader(doc, title, `${list.length} containers`)
    const body = list.map((c) => [c.code, c.customer, c.type_code, STATUS_LABEL[c.status], fdate(c.expected_load_date), fdate(c.actual_load_date), fdate(c.final_load_date), c.qty, c.cbm.toFixed(2), c.capacity ? Math.round(c.util) + '%' : ''])
    body.push(['TOTAL', '', '', '', '', '', '', list.reduce((s, c) => s + c.qty, 0), list.reduce((s, c) => s + c.cbm, 0).toFixed(2), ''])
    autoTable(doc, { startY: 22, head: [['Container', 'Customer', 'Type', 'Status', 'Expected', 'Actual', 'Final (loaded)', 'Qty', 'CBM', 'Util.']], body, theme: 'grid',
      styles: { fontSize: 8, cellPadding: 1.4, lineColor: [209, 213, 219], lineWidth: 0.1 }, headStyles: { fillColor: INDIGO_RGB, textColor: 255 },
      didParseCell: (d) => { if (d.section !== 'body') return; if (d.row.index === list.length) { d.cell.styles.fillColor = [255, 245, 157]; d.cell.styles.fontStyle = 'bold' } else if (d.column.index === 3) { const st = list[d.row.index].status; d.cell.styles.fillColor = st === 'loaded' ? [220, 252, 231] : st === 'done' ? [254, 243, 199] : [229, 231, 235]; d.cell.styles.fontStyle = 'bold' } } })
    first = false
  }
  list.forEach((c) => { pdfContainerPage(doc, autoTable, c, first); first = false })
  pdfFooters(doc); return doc
}

// list: containerRows (with .lines)   format: 'xlsx' | 'pdf'   mode: 'combined' | 'separate'
export async function buildContainersFile(list, { format = 'xlsx', mode = 'combined', title = 'Containers' } = {}) {
  if (!list.length) throw new Error('No container selected')
  if (mode === 'combined' || list.length === 1) {
    if (format === 'xlsx') {
      if (list.length === 1) return oneContainerXlsx(list[0])
      const ExcelJS = await loadX(); const wb = new ExcelJS.Workbook(); wb.creator = 'FGS Live'; const used = new Set()
      containerSummarySheet(wb, used, list, title); list.forEach((c) => containerSheet(wb, used, c))
      return { blob: await xBlob(wb), filename: `${safeName(title)} (${list.length} containers).xlsx` }
    }
    const doc = await pdfOfContainers(list, title, list.length > 1)
    return { blob: pdfBlob(doc), filename: list.length === 1 ? `Container ${safeName(list[0].code)} - ${safeName(list[0].customer)}.pdf` : `${safeName(title)} (${list.length} containers).pdf` }
  }
  const JSZip = (await import('jszip')).default ?? (await import('jszip')); const zip = new JSZip()
  for (const c of list) {
    if (format === 'xlsx') { const f = await oneContainerXlsx(c); zip.file(f.filename, f.blob) }
    else { const doc = await pdfOfContainers([c], '', false); zip.file(`Container ${safeName(c.code)} - ${safeName(c.customer)}.pdf`, doc.output('blob')) }
  }
  return { blob: await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), filename: `${safeName(title)} - separate ${format.toUpperCase()} files (${list.length}).zip` }
}
