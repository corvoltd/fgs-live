// One tiny data layer with two back-ends:  Supabase (real)  or  Demo (browser only, no setup).
import { supabase, hasBackend } from './supabase.js'
import { pkOf, withDerived, TABLES } from './rules.js'

const DEMO_STORE = 'fgs_demo_data_v1'
const DEMO_ROLES = [
  { name: 'admin', label: 'Administrator', description: 'Full access to everything', permissions: [], is_system: true },
  { name: 'manager', label: 'Manager', description: 'Everything except user / role management', permissions: ['dashboard.view', 'stock.edit', 'stock.import', 'stock.delete', 'incomplete.manage', 'loading.edit', 'loading.delete', 'container.manage', 'container.finalize', 'container.delete', 'notifications.view', 'settings.manage', 'audit.view'], is_system: false },
  { name: 'loading_officer', label: 'Loading Officer', description: 'Plans loading and containers, gets alerts', permissions: ['dashboard.view', 'loading.edit', 'container.manage', 'notifications.view'], is_system: false },
  { name: 'viewer', label: 'Viewer', description: 'Frontend view only', permissions: [], is_system: true },
]

function makeDemo() {
  let db = null
  // the sample data is loaded lazily, so the real (Supabase) site never downloads it
  const init = (async () => {
    try { db = JSON.parse(localStorage.getItem(DEMO_STORE)) } catch { db = null }
    if (!db) db = JSON.parse(JSON.stringify((await import('../../scripts/sample.json')).default))
    db.roles = db.roles || DEMO_ROLES; db.profiles = db.profiles || [{ id: 'demo', email: 'demo@fgs.live', full_name: 'Demo Admin', role: 'admin', permissions: [], active: true }]; db.audit_log = db.audit_log || []
    Object.keys(TABLES).forEach((t) => { db[t] = (db[t] || []).map((r) => withDerived(t, r)) })
  })()
  const subs = new Set(); let seq = 100000
  const save = () => { try { localStorage.setItem(DEMO_STORE, JSON.stringify(db)) } catch { /* quota */ } }
  const emit = (table, type, row, old) => subs.forEach((f) => f({ table, type, row, old }))
  const tick = async () => { await init; await new Promise((r) => setTimeout(r, 20)) }
  return {
    mode: 'demo',
    async list(t) { await tick(); return JSON.parse(JSON.stringify(db[t] || [])) },
    async insert(t, rows) {
      await tick(); const out = []
      for (const r of [].concat(rows)) {
        const pk = pkOf(t); const row = withDerived(t, { ...r }); if (pk === 'id' && row.id == null) row.id = ++seq
        db[t] = db[t] || []; db[t].push(row); out.push(row); emit(t, 'INSERT', row)
        if (t === 'container_items') { db[t] = db[t].filter((x) => x === row || !(x.container_id === row.container_id && x.order_id === row.order_id)) }
      }
      save(); return JSON.parse(JSON.stringify(out))
    },
    async update(t, id, patch) {
      await tick(); const pk = pkOf(t); const i = db[t].findIndex((r) => r[pk] === id); if (i < 0) throw new Error('Row not found')
      const old = db[t][i]; const row = withDerived(t, { ...old, ...patch, updated_at: new Date().toISOString() }, old); db[t][i] = row; save(); emit(t, 'UPDATE', row, old); return JSON.parse(JSON.stringify(row))
    },
    async remove(t, id) {
      await tick(); const pk = pkOf(t); const old = (db[t] || []).find((r) => r[pk] === id); db[t] = (db[t] || []).filter((r) => r[pk] !== id)
      if (t === 'containers') { const gone = db.container_items.filter((x) => x.container_id === id); db.container_items = db.container_items.filter((x) => x.container_id !== id); gone.forEach((g) => emit('container_items', 'DELETE', null, g)) }
      if (t === 'loading_orders') { const gone = db.container_items.filter((x) => x.order_id === id); db.container_items = db.container_items.filter((x) => x.order_id !== id); gone.forEach((g) => emit('container_items', 'DELETE', null, g)) }
      save(); emit(t, 'DELETE', null, old)
    },
    async removeWhere(t, col, val) {
      await tick(); const gone = (db[t] || []).filter((r) => r[col] === val); db[t] = (db[t] || []).filter((r) => r[col] !== val); save(); gone.forEach((g) => emit(t, 'DELETE', null, g)); return gone.length
    },
    subscribe(_tables, onEvent, onStatus) { subs.add(onEvent); setTimeout(() => onStatus?.(true), 50); return () => subs.delete(onEvent) },
    reset() { localStorage.removeItem(DEMO_STORE); location.reload() },
  }
}

function makeReal() {
  const fail = (e) => { throw new Error(e.message || String(e)) }
  return {
    mode: 'supabase',
    async list(t) {
      let q = supabase.from(t).select('*'); const o = TABLES[t]?.order; if (o) q = q.order(o, { ascending: true })
      const { data, error } = await q; if (error) fail(error); return data || []
    },
    async insert(t, rows) { const { data, error } = await supabase.from(t).insert(rows).select(); if (error) fail(error); return data || [] },
    async update(t, id, patch) { const { data, error } = await supabase.from(t).update(patch).eq(pkOf(t), id).select().single(); if (error) fail(error); return data },
    async remove(t, id) { const { error } = await supabase.from(t).delete().eq(pkOf(t), id); if (error) fail(error) },
    async removeWhere(t, col, val) { const { error } = await supabase.from(t).delete().eq(col, val); if (error) fail(error) },
    subscribe(tables, onEvent, onStatus) {
      const ch = supabase.channel('fgs-live-' + Math.random().toString(36).slice(2))
      tables.forEach((table) => ch.on('postgres_changes', { event: '*', schema: 'public', table }, (p) => onEvent({ table, type: p.eventType, row: p.new, old: p.old })))
      ch.subscribe((s) => onStatus?.(s === 'SUBSCRIBED'))
      return () => supabase.removeChannel(ch)
    },
  }
}
export const makeApi = (demo) => (demo ? makeDemo() : makeReal())
export { hasBackend }
