import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const hasBackend = !!(url && key && !String(url).includes('YOUR-PROJECT'))
export const supabase = hasBackend
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true }, realtime: { params: { eventsPerSecond: 20 } } })
  : null
export const DEMO_KEY = 'fgs_demo_mode'
