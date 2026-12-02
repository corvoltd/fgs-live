// Supabase Edge Function: admin-users
// Lets an Administrator (or anyone with the "users.manage" permission) create / edit / disable / delete users.
// It runs on the server with the service-role key, so the secret key NEVER reaches the browser.
//
// Deploy:  supabase functions deploy admin-users        (or paste into Dashboard > Edge Functions)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    // 1) who is calling?
    const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const { data: u, error: uErr } = await admin.auth.getUser(jwt)
    if (uErr || !u?.user) return json({ error: 'Please sign in again.' }, 401)
    const { data: me } = await admin.from('profiles').select('role, permissions, active').eq('id', u.user.id).single()
    const isAdmin = !!me?.active && me.role === 'admin'
    const canManage = !!me?.active && (isAdmin || (me.permissions ?? []).includes('users.manage'))
    if (!canManage) return json({ error: 'You do not have permission to manage users.' }, 403)

    const b = await req.json()
    const clean = (a: unknown) => Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []

    // only a real admin may hand out the admin role or the user/role-management powers
    const guard = (role?: string, perms: string[] = []) => {
      if (isAdmin) return null
      if (role === 'admin') return 'Only an Administrator can create another Administrator.'
      if (perms.includes('users.manage') || perms.includes('roles.manage'))
        return 'Only an Administrator can give user / role management permission.'
      return null
    }

    // ---------------- CREATE ----------------
    if (b.action === 'create') {
      const email = String(b.email ?? '').trim().toLowerCase()
      const password = String(b.password ?? '')
      const role = String(b.role ?? 'viewer')
      const perms = clean(b.permissions)
      if (!email || password.length < 8) return json({ error: 'Email and a password of at least 8 characters are required.' }, 400)
      const g = guard(role, perms); if (g) return json({ error: g }, 403)

      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { full_name: b.full_name ?? '' },
      })
      if (error) return json({ error: error.message }, 400)
      const { error: pErr } = await admin.from('profiles').upsert({
        id: data.user!.id, email, full_name: b.full_name ?? email.split('@')[0], role, permissions: perms, active: true,
      })
      if (pErr) return json({ error: pErr.message }, 400)
      return json({ ok: true, id: data.user!.id })
    }

    // ---------------- UPDATE ----------------
    if (b.action === 'update') {
      const id = String(b.id)
      const { data: target } = await admin.from('profiles').select('role').eq('id', id).single()
      if (!target) return json({ error: 'User not found.' }, 404)
      if (!isAdmin && target.role === 'admin') return json({ error: 'Only an Administrator can edit an Administrator.' }, 403)

      const patch: Record<string, unknown> = {}
      if (b.full_name !== undefined) patch.full_name = b.full_name
      if (b.role !== undefined) patch.role = b.role
      if (b.permissions !== undefined) patch.permissions = clean(b.permissions)
      if (b.active !== undefined) patch.active = !!b.active
      const g = guard(patch.role as string | undefined, (patch.permissions as string[]) ?? []); if (g) return json({ error: g }, 403)

      // never lock yourself out / remove the last admin
      if (id === u.user.id && (patch.active === false || (patch.role && patch.role !== 'admin' && target.role === 'admin')))
        return json({ error: 'You cannot disable or demote your own account.' }, 400)
      if (target.role === 'admin' && (patch.active === false || (patch.role && patch.role !== 'admin'))) {
        const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin').eq('active', true)
        if ((count ?? 0) <= 1) return json({ error: 'There must be at least one active Administrator.' }, 400)
      }

      if (Object.keys(patch).length) {
        const { error } = await admin.from('profiles').update(patch).eq('id', id)
        if (error) return json({ error: error.message }, 400)
      }
      const authPatch: Record<string, unknown> = {}
      if (b.password) { if (String(b.password).length < 8) return json({ error: 'Password must be at least 8 characters.' }, 400); authPatch.password = String(b.password) }
      if (b.active !== undefined) authPatch.ban_duration = b.active ? 'none' : '876000h'
      if (Object.keys(authPatch).length) {
        const { error } = await admin.auth.admin.updateUserById(id, authPatch)
        if (error) return json({ error: error.message }, 400)
      }
      return json({ ok: true })
    }

    // ---------------- DELETE ----------------
    if (b.action === 'delete') {
      const id = String(b.id)
      if (id === u.user.id) return json({ error: 'You cannot delete your own account.' }, 400)
      const { data: target } = await admin.from('profiles').select('role').eq('id', id).single()
      if (target?.role === 'admin' && !isAdmin) return json({ error: 'Only an Administrator can delete an Administrator.' }, 403)
      const { error } = await admin.auth.admin.deleteUser(id)
      if (error) return json({ error: error.message }, 400)
      return json({ ok: true })
    }

    return json({ error: 'Unknown action.' }, 400)
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500)
  }
})
