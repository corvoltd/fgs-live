export const cls = (...a) => a.filter(Boolean).join(' ')
export const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? 0 : Number(v))
const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const fmt = (n) => (n == null || n === '' ? '' : nf0.format(num(n)))
export const fmtDash = (n) => (num(n) === 0 ? '-' : nf0.format(num(n)))
export const fmt2 = (n) => nf2.format(num(n))
export const fmt2Dash = (n) => (num(n) === 0 ? '-' : nf2.format(num(n)))
export const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0)

const pad = (n) => String(n).padStart(2, '0')
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayISO = () => toISO(new Date())
export const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return toISO(d) }
export const daysBetween = (fromISO, toISOstr) =>
  Math.round((new Date(toISOstr + 'T00:00:00') - new Date(fromISO + 'T00:00:00')) / 86400000)
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const fdate = (iso) => {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  return `${d} ${MON[+m - 1]} ${y}`
}
export const stamp = () => { const d = new Date(); return `${toISO(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}` }
export const safeName = (s) => String(s).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim()
export const sheetName = (s, used = new Set()) => {
  let n = String(s).replace(/[\\/?*[\]:]/g, '-').slice(0, 31) || 'Sheet'
  let i = 2
  while (used.has(n.toLowerCase())) n = n.slice(0, 28) + '~' + i++
  used.add(n.toLowerCase()); return n
}
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
export const STATUS_LABEL = { planned: 'Planned', done: 'Plan Done', loaded: 'Loaded' }
export const ORDINAL = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) }
// sort_order value that places a new row right after `after` (rows must be sorted ascending); null => at the end
export const sortAfter = (rows, after) => {
  const so = (r) => Number(r.sort_order) || 0
  const sorted = [...rows].sort((a, b) => so(a) - so(b))
  if (!after) return (sorted.length ? so(sorted[sorted.length - 1]) : 0) + 1
  const next = sorted.find((r) => so(r) > so(after))
  return next ? (so(after) + so(next)) / 2 : so(after) + 1
}
