// Mirrors the database rules locally so the screen reacts instantly (the database stays the real authority).
import { num, todayISO } from './util.js'
import { cbmOf } from './calc.js'

export const PK = { sizes: 'name', periods: 'name', container_types: 'code', roles: 'name', app_settings: 'id' }
export const pkOf = (t) => PK[t] || 'id'

export function withDerived(table, row, old) {
  if (table === 'fgs_stock') return { ...row, to_produce: num(row.ord_qty) - num(row.shipped_qty) - num(row.in_store_qty) }
  if (table === 'loading_orders') return { ...row, cbm_per_bike: cbmOf(row.carton_l, row.carton_w, row.carton_h) }
  if (table === 'containers') return containerRule(row, old)
  return row
}
// same logic as the containers_guard trigger
export function containerRule(n, o) {
  const r = { ...n }
  if (o && o.status === 'loaded' && r.status !== 'loaded' && r.final_load_date === o.final_load_date) { r.final_load_date = null; r.loaded_at = null }
  else if (r.final_load_date) { r.status = 'loaded'; r.loaded_at = (o && o.loaded_at) || new Date().toISOString() }
  else if (r.status === 'loaded') { r.final_load_date = r.actual_load_date || todayISO(); r.loaded_at = (o && o.loaded_at) || new Date().toISOString() }
  else { r.final_load_date = null; r.loaded_at = null }
  return r
}
export const TABLES = {
  app_settings: { order: null }, container_types: { order: 'sort' }, customers: { order: 'sort' }, sizes: { order: 'sort' }, periods: { order: 'sort' },
  fgs_stock: { order: 'sort_order' }, incomplete_bikes: { order: 'sort_order' }, loading_orders: { order: 'sort_order' },
  containers: { order: 'sort_order' }, container_items: { order: 'id' },
}
