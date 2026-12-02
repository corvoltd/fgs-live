import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { cls, fmt, fdate, downloadBlob, STATUS_LABEL } from '../lib/util.js'
import { PERMISSIONS, PERM_GROUPS } from '../lib/perms.js'
import { useApp } from '../lib/store.jsx'

const P = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10', box: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  truck: 'M1 6h13v10H1zM14 10h4l3 3v3h-7M5.5 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM17.5 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3z',
  container: 'M2 7h20v10H2zM6 7v10M10 7v10M14 7v10M18 7v10', calc: 'M5 3h14v18H5zM8 7h8M8 12h2M12 12h2M8 16h2M12 16h2M16 12v4',
  users: 'M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M10 11a4 4 0 100-8 4 4 0 000 8M21 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
  settings: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  bell: 'M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0', download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  plus: 'M12 5v14M5 12h14', trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6', edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  check: 'M5 12l5 5 9-10', x: 'M6 6l12 12M18 6L6 18', search: 'M11 19a8 8 0 100-16 8 8 0 000 16M21 21l-4.3-4.3', logout: 'M9 21H5V3h4M16 17l5-5-5-5M21 12H9',
  sun: 'M12 17a5 5 0 100-10 5 5 0 000 10M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z', file: 'M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18M12 7v5l3 2', calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', refresh: 'M20 11a8 8 0 00-14.9-3M4 4v4h4M4 13a8 8 0 0014.9 3M20 20v-4h-4',
  chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', lock: 'M6 11h12v10H6zM8 11V7a4 4 0 018 0v4',
  upload: 'M12 21V9M7 14l5-5 5 5M4 3h16', copy: 'M9 9h11v11H9zM5 15V4h11', eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8M12 15a3 3 0 100-6 3 3 0 000 6',
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18M12 11v5M12 8h.01', menu: 'M4 6h16M4 12h16M4 18h16', zap: 'M13 2L4 14h7l-1 8 9-12h-7z', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3',
  flag: 'M5 21V4M5 4h13l-2 4 2 4H5',
}
export function Icon({ name, size = 18, className }) {
  return (
    <svg className={cls('ic', className)} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] || P.info} />
    </svg>
  )
}

export function useCountUp(value, ms = 650) {
  const [v, setV] = useState(value); const from = useRef(value)
  useEffect(() => {
    const start = performance.now(), a = from.current, b = Number(value) || 0
    if (a === b) { setV(b); return }
    let raf; const step = (t) => { const k = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - k, 3); setV(a + (b - a) * e); if (k < 1) raf = requestAnimationFrame(step); else from.current = b }
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf)
  }, [value, ms])
  return v
}
export function Stat({ label, value, sub, icon, tone = 'indigo', decimals = 0 }) {
  const n = useCountUp(value)
  return (
    <motion.div className={cls('stat', 'tone-' + tone)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -2 }}>
      <div className="stat-top"><span className="stat-label">{label}</span>{icon && <span className="stat-ic"><Icon name={icon} size={16} /></span>}</div>
      <div className="stat-val">{decimals ? n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : fmt(Math.round(n))}</div>
      {sub != null && <div className="stat-sub">{sub}</div>}
    </motion.div>
  )
}
export const StatusBadge = ({ status }) => <span className={cls('badge', 's-' + status)}><i />{STATUS_LABEL[status] || status}</span>
export const Progress = ({ value, warn }) => (
  <div className={cls('progress', value > 100 && 'over', warn && 'warn')}><span style={{ width: Math.min(100, Math.max(0, value)) + '%' }} /></div>
)
export function Segmented({ value, onChange, options }) {
  return (
    <div className="seg">
      {options.map((o) => {
        const v = typeof o === 'string' ? o : o.value, l = typeof o === 'string' ? o : o.label
        return (
          <button key={v} className={cls(value === v && 'on')} onClick={() => onChange(v)}>
            {value === v && <motion.span layoutId={'seg' + options.length + (options[0].value || options[0])} className="seg-bg" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
            <span>{l}</span>
          </button>
        )
      })}
    </div>
  )
}
export function Modal({ open, onClose, title, children, footer, wide }) {
  useEffect(() => { if (!open) return; const f = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div className={cls('modal', wide && 'wide')} initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.98 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
            <div className="modal-head"><h3>{title}</h3><button className="btn icon ghost" onClick={onClose}><Icon name="x" /></button></div>
            <div className="modal-body">{children}</div>
            {footer && <div className="modal-foot">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
export function Toasts() {
  const { toasts } = useApp()
  return (
    <div className="toasts">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} layout className={cls('toast', t.type)} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }}>
            <Icon name={t.type === 'err' ? 'x' : 'check'} size={16} /> {t.msg}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
// one-click download button: builds the file lazily (heavy libraries load only when clicked)
export function DownloadBtn({ label, icon = 'download', build, kind = 'ghost', disabled, title }) {
  const { toast } = useApp(); const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    try { const f = await build(); downloadBlob(f.blob, f.filename); toast('Downloaded: ' + f.filename) } catch (e) { toast(e.message || 'Export failed', 'err') } finally { setBusy(false) }
  }
  return (
    <motion.button whileTap={{ scale: 0.95 }} className={cls('btn', kind, busy && 'busy')} disabled={busy || disabled} onClick={go} title={title}>
      {busy ? <span className="spin" /> : <Icon name={icon} size={16} />}{label}
    </motion.button>
  )
}
export const Empty = ({ icon = 'info', title, children }) => (
  <div className="empty"><Icon name={icon} size={34} /><h4>{title}</h4><p>{children}</p></div>
)
export const Field = ({ label, children, hint, span }) => (
  <label className={cls('field', span && 'span' + span)}><span>{label}</span>{children}{hint && <em>{hint}</em>}</label>
)
export function PermPicker({ value, onChange, disabled }) {
  const set = new Set(value || [])
  const toggle = (k) => { const n = new Set(set); n.has(k) ? n.delete(k) : n.add(k); onChange([...n]) }
  const grp = (g, on) => { const n = new Set(set); PERMISSIONS.filter((p) => p.group === g).forEach((p) => (on ? n.add(p.key) : n.delete(p.key))); onChange([...n]) }
  return (
    <div className="perms">
      {PERM_GROUPS.map((g) => (
        <div key={g} className="perm-group">
          <div className="perm-head"><b>{g}</b>{!disabled && <span><button type="button" onClick={() => grp(g, true)}>all</button> · <button type="button" onClick={() => grp(g, false)}>none</button></span>}</div>
          {PERMISSIONS.filter((p) => p.group === g).map((p) => (
            <label key={p.key} className={cls('perm', set.has(p.key) && 'on', disabled && 'dis')}>
              <input type="checkbox" checked={set.has(p.key)} disabled={disabled} onChange={() => toggle(p.key)} />
              <span><b>{p.label}</b>{p.desc && <em>{p.desc}</em>}</span>
            </label>
          ))}
        </div>
      ))}
    </div>
  )
}
// small inline-editable cell used by the admin grids
export function Cell({ value, onCommit, type = 'text', list, readOnly, className, w, align, step, placeholder }) {
  const [v, setV] = useState(value ?? '')
  useEffect(() => setV(value ?? ''), [value])
  if (readOnly) return <span className={cls('cell ro', className)} style={{ width: w, textAlign: align }}>{type === 'number' ? fmt(value) : value}</span>
  const commit = () => {
    if (String(v) === String(value ?? '')) return
    onCommit(type === 'number' ? (v === '' ? 0 : Number(v)) : v === '' ? null : v)
  }
  return (
    <input className={cls('cell', className)} style={{ width: w, textAlign: align || (type === 'number' ? 'right' : 'left') }} type={type === 'number' ? 'number' : type} step={step} min={type === 'number' ? 0 : undefined}
      value={v} list={list} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setV(value ?? ''); e.currentTarget.blur() } }} />
  )
}

export function AlertRow({ a }) {
  const c = a.container
  const head = a.kind === 'tomorrow' ? 'Prepare for loading TOMORROW' : a.kind === 'today' ? 'Loading is TODAY' : `Loading date passed ${Math.abs(a.days)} day(s) ago`
  return (
    <div className={cls('alert', a.kind)}>
      <Icon name={a.kind === 'tomorrow' ? 'clock' : 'flag'} size={20} />
      <div className="grow"><b>{head}</b><span>{c.code} - {c.customer} - {c.qty.toLocaleString()} pcs / {c.cbm.toFixed(1)} CBM - actual date {fdate(c.actual_load_date)}</span></div>
    </div>
  )
}

