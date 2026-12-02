// Quick self-test:  npm test   -> builds every Excel / PDF export with the sample data and checks the numbers.
import fs from 'node:fs'
import { buildStockBlocks, buildLoading, buildAlerts, calcLoad, planCalc, cbmOf } from '../src/lib/calc.js'
import * as X from '../src/lib/exporters.js'
const S = JSON.parse(fs.readFileSync(new URL('./sample.json', import.meta.url)))
const out = process.env.OUT || '/tmp/fgs-selftest'; fs.mkdirSync(out, { recursive: true })
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++ }

// ---- stock
const all = buildStockBlocks(S.fgs_stock, { period: 'All' })
ok(all.total.ord === 29071 && all.total.ship === 15139 && all.total.store === 4574 && all.total.bal === 9358, `stock totals ${JSON.stringify(all.total)}`)
const p26 = buildStockBlocks(S.fgs_stock, { period: '2025-26' })
ok(p26.total.ord === 19610 && p26.total.bal === 6145 && Math.abs(p26.total.cbm - 817.96) < 0.01, '2025-26 totals match the old sheet')

// ---- loading
const model = buildLoading({ orders: S.loading_orders, containers: S.containers, items: S.container_items, types: S.container_types, stock: S.fgs_stock })
const c1 = model.containerRows.find((c) => c.code === 'SPT-01'), c2 = model.containerRows.find((c) => c.code === 'PCM-14')
ok(c1.qty === 550 && Math.abs(c1.cbm - 63.76) < 0.01, `SPT-01 ${c1.qty} pcs ${c1.cbm.toFixed(2)} CBM (Excel: 550 / 63.76)`)
ok(c2.qty === 100 && Math.abs(c2.cbm - 25.48) < 0.01, `PCM-14 ${c2.qty} pcs ${c2.cbm.toFixed(2)} CBM (Excel: 100 / 25.48)`)
ok(model.customers.length === 2, 'customers in loading: ' + model.customers.map((c) => c.name).join(', '))
const sp = model.customers.find((c) => c.name === 'Sportano'); console.log('  Sportano', JSON.stringify(sp))

// ---- alerts
const tmp = model.containerRows.map((c) => ({ ...c })); tmp[4].actual_load_date = '2026-12-02'; tmp[5].actual_load_date = '2026-12-01'; tmp[6].actual_load_date = '2026-11-28'
const al = buildAlerts(tmp, '2026-12-01'); ok(al.map((a) => a.kind).join() === 'overdue,today,tomorrow', 'alerts: ' + al.map((a) => a.kind + ':' + a.container.code).join(' '))

// ---- calculator
const cal = calcLoad({ capacity: 65, l: 12000, w: 2330, h: 2660 }, [{ l: 970, w: 195, h: 510, qty: 100 }, { l: 1090, w: 200, h: 570, qty: 300 }])
ok(Math.abs(cal.totalCbm - (100 * cbmOf(970, 195, 510) + 300 * cbmOf(1090, 200, 570))) < 1e-6, `calculator CBM ${cal.totalCbm.toFixed(2)} util ${cal.util.toFixed(1)}%`)
ok(planCalc({ order: 150, pct: 90, step: 10, allocated: 0 }).plan === 130, '90% plan of 150 rounds down to 130 (as in PCM sheet)')

// ---- exports
const save = (f) => { fs.writeFileSync(`${out}/${f.filename}`, Buffer.from(f.blob instanceof Blob ? new Uint8Array(0) : [])); return f }
const write = async (f) => { fs.writeFileSync(`${out}/${f.filename}`, Buffer.from(await f.blob.arrayBuffer())); console.log('  wrote', f.filename, (f.blob.size / 1024).toFixed(0) + ' KB'); return f }
await write(await X.buildStockXlsx(p26, { period: '2025-26', customer: 'All' }))
await write(await X.buildStockXlsx(all, { period: 'All', customer: 'All' }))
await write(await X.buildStockPdf(p26, { period: '2025-26', customer: 'All' }))
const names = model.customers.map((c) => c.name)
await write(await X.buildLoadingXlsx(model, names, { full: true }))
await write(await X.buildLoadingXlsx(model, ['PCM']))
await write(await X.buildLoadingPdf(model, names))
await write(await X.buildLoadingPdf(model, ['Sportano']))
const loaded = model.containerRows.filter((c) => c.status === 'loaded'), pending = model.containerRows.filter((c) => c.status !== 'loaded')
await write(await X.buildContainersFile(loaded, { format: 'xlsx' }))
await write(await X.buildContainersFile(pending, { format: 'xlsx', mode: 'combined', title: 'Pending Containers' }))
await write(await X.buildContainersFile(pending, { format: 'pdf', mode: 'combined', title: 'Pending Containers' }))
await write(await X.buildContainersFile(pending.slice(0, 4), { format: 'xlsx', mode: 'separate', title: 'Pending Containers' }))
await write(await X.buildContainersFile(pending.slice(0, 4), { format: 'pdf', mode: 'separate', title: 'Pending Containers' }))
console.log(bad ? `\n${bad} FAILED` : '\nALL TESTS PASSED'); process.exit(bad ? 1 : 0)
