import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, hasBackend, DEMO_KEY } from './supabase.js'
import { makeApi } from './api.js'
import { TABLES, pkOf, withDerived } from './rules.js'
import { buildLoading, buildAlerts } from './calc.js'
import { hasPerm } from './perms.js'
import { todayISO } from './util.js'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)
const EMPTY = Object.fromEntries(Object.keys(TABLES).map((t) => [t, []]))

export function AppProvider({ children }) {
  const [demo, setDemo] = useState(() => !hasBackend && localStorage.getItem(DEMO_KEY) === '1')
  const api = useMemo(() => (hasBackend || demo ? makeApi(demo) : null), [demo])
  const [data, setData] = useState(EMPTY)
  const [ready, setReady] = useState(false)
  const [live, setLive] = useState(false)
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(!hasBackend)
  const [profile, setProfile] = useState(demo ? { id: 'demo', email: 'demo@fgs.live', full_name: 'Demo Admin', role: 'admin', permissions: [], active: true } : null)
  const [toasts, setToasts] = useState([])
  const [tick, setTick] = useState(0)
  const dataRef = useRef(data); dataRef.current = data

  /* ---------- toasts ---------- */
  const toast = useCallback((msg, type = 'ok') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t.slice(-3), { id, msg, type }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'err' ? 6000 : 2600)
  }, [])

  /* ---------- auth (Supabase only) ---------- */
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data: d }) => { setSession(d.session); setAuthReady(true) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])
  const uid = session?.user?.id
  useEffect(() => {
    if (!supabase) return
    if (!uid) { setProfile(null); return }
    supabase.from('profiles').select('*').eq('id', uid).single().then(({ data: p }) => setProfile(p || null))
  }, [uid])

  /* ---------- data load + realtime ---------- */
  const merge = useCallback((table, row) => setData((d) => {
    const pk = pkOf(table); const arr = d[table]; const i = arr.findIndex((r) => r[pk] === row[pk])
    let next = i >= 0 ? arr.map((r, k) => (k === i ? { ...r, ...row } : r)) : [...arr, row]
    if (table === 'container_items') next = next.filter((r) => r === next.find((x) => x[pk] === row[pk]) || !(r.container_id === row.container_id && r.order_id === row.order_id))
    return { ...d, [table]: next }
  }), [])
  const drop = useCallback((table, id) => setData((d) => ({ ...d, [table]: d[table].filter((r) => r[pkOf(table)] !== id) })), [])

  const loadAll = useCallback(async () => {
    if (!api) return
    const names = Object.keys(TABLES)
    const res = await Promise.allSettled(names.map((t) => api.list(t)))
    setData(Object.fromEntries(names.map((t, i) => [t, res[i].status === 'fulfilled' ? res[i].value : []])))
    setReady(true)
  }, [api])

  useEffect(() => {
    if (!api || !authReady) return
    loadAll()
    const off = api.subscribe(Object.keys(TABLES), (ev) => {
      if (ev.type === 'DELETE') drop(ev.table, (ev.old || {})[pkOf(ev.table)])
      else if (ev.row) merge(ev.table, ev.row)
    }, setLive)
    return () => { off?.(); setLive(false) }
  }, [api, authReady, uid, loadAll, merge, drop])

  /* ---------- mutations (optimistic, then confirmed by the database) ---------- */
  const guard = async (fn, okMsg) => {
    try { const r = await fn(); if (okMsg) toast(okMsg); return r } catch (e) { toast(e.message || 'Save failed', 'err'); throw e }
  }
  const db = useMemo(() => ({
    async insert(table, row, okMsg) {
      return guard(async () => { const [r] = await api.insert(table, row); merge(table, r); return r }, okMsg)
    },
    async insertMany(table, rows, okMsg) {
      return guard(async () => { const out = []; for (let i = 0; i < rows.length; i += 200) out.push(...(await api.insert(table, rows.slice(i, i + 200)))); out.forEach((r) => merge(table, r)); return out }, okMsg)
    },
    async removeWhere(table, col, val, okMsg) {
      return guard(async () => { await api.removeWhere(table, col, val); setData((d) => ({ ...d, [table]: d[table].filter((r) => r[col] !== val) })) }, okMsg)
    },
    async update(table, id, patch, okMsg) {
      const pk = pkOf(table); const old = dataRef.current[table].find((r) => r[pk] === id)
      if (old) merge(table, withDerived(table, { ...old, ...patch }, old))
      try { const r = await api.update(table, id, patch); merge(table, r); if (okMsg) toast(okMsg); return r }
      catch (e) { if (old) merge(table, old); toast(e.message || 'Save failed', 'err'); throw e }
    },
    async remove(table, id, okMsg) {
      const pk = pkOf(table); const old = dataRef.current[table].find((r) => r[pk] === id)
      drop(table, id)
      try { await api.remove(table, id); if (okMsg) toast(okMsg) } catch (e) { if (old) merge(table, old); toast(e.message || 'Delete failed', 'err'); throw e }
    },
    // quantity of one order line inside one container (0 removes the row)
    async setItemQty(containerId, orderId, qty) {
      const q = Math.max(0, Math.floor(Number(qty) || 0))
      const ex = dataRef.current.container_items.find((i) => i.container_id === containerId && i.order_id === orderId)
      if (ex && ex.qty === q) return
      if (ex && q === 0) return this.remove('container_items', ex.id)
      if (ex) return this.update('container_items', ex.id, { qty: q })
      if (q > 0) return this.insert('container_items', { container_id: containerId, order_id: orderId, qty: q })
    },
    list: (t) => api.list(t),
    refresh: loadAll,
  }), [api, merge, drop, toast, loadAll]) // eslint-disable-line

  /* ---------- derived data ---------- */
  const model = useMemo(() => buildLoading({ orders: data.loading_orders, containers: data.containers, items: data.container_items, types: data.container_types, stock: data.fgs_stock }), [data])
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 60000); return () => clearInterval(t) }, [])
  const today = useMemo(() => todayISO(), [tick]) // eslint-disable-line
  const alerts = useMemo(() => buildAlerts(model.containerRows, today), [model, today])
  const settings = data.app_settings[0] || { company_name: 'FGS Live', public_view: true }
  const can = useCallback((k) => hasPerm(profile, k), [profile])
  const isStaff = can('dashboard.view')

  /* ---------- browser alerts for "prepare tomorrow" ---------- */
  useEffect(() => {
    if (!can('notifications.view') || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    alerts.forEach((a) => {
      const k = `fgs_notified_${today}_${a.id}`
      if (localStorage.getItem(k)) return
      localStorage.setItem(k, '1')
      const c = a.container
      new Notification(a.kind === 'tomorrow' ? 'Prepare loading for tomorrow' : a.kind === 'today' ? 'Loading is TODAY' : 'Loading date has passed', { body: `${c.code} - ${c.customer} (${c.qty} pcs, ${c.cbm.toFixed(1)} CBM)` })
    })
  }, [alerts, today, can])

  /* ---------- auth actions ---------- */
  const signIn = async (email, password) => {
    if (demo) return
    const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw error
  }
  const signOut = async () => { if (demo) { localStorage.removeItem(DEMO_KEY); setDemo(false); setReady(false); return } await supabase.auth.signOut() }
  const startDemo = () => { localStorage.setItem(DEMO_KEY, '1'); setDemo(true); setProfile({ id: 'demo', email: 'demo@fgs.live', full_name: 'Demo Admin', role: 'admin', permissions: [], active: true }) }
  const callAdmin = async (body) => {
    if (demo) throw new Error('User management needs the real Supabase back-end (not available in demo mode).')
    const { data: d, error } = await supabase.functions.invoke('admin-users', { body })
    if (error) { let m = error.message; try { const j = await error.context?.json?.(); if (j?.error) m = j.error } catch { /* ignore */ } throw new Error(m) }
    if (d?.error) throw new Error(d.error); return d
  }

  const value = { api, demo, hasBackend, data, ready, live, session, profile, authReady, settings, model, alerts, today, can, isStaff, db, toast, toasts, signIn, signOut, startDemo, callAdmin }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
