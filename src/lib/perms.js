// Every "function" an admin can switch on/off for a user.  Keys must match supabase/01_schema.sql
export const PERMISSIONS = [
  { key: 'dashboard.view',     group: 'Access',     label: 'Open Admin Dashboard',                 desc: 'Can sign in to the admin area' },
  { key: 'stock.edit',         group: 'FGS Stock',  label: 'Add / edit FGS Stock lines',           desc: 'Edit the stock register (old Register View)' },
  { key: 'stock.import',       group: 'FGS Stock',  label: 'Import FGS Stock from Excel',          desc: 'Bulk upload a stock report file' },
  { key: 'stock.delete',       group: 'FGS Stock',  label: 'Delete FGS Stock lines',               desc: '' },
  { key: 'incomplete.manage',  group: 'FGS Stock',  label: 'Incomplete & Extra bikes (internal)',  desc: 'See and edit the internal incomplete-bike sheet' },
  { key: 'loading.edit',       group: 'Loading',    label: 'Edit loading plan & allocations',      desc: 'Order lines, plan qty, qty per container' },
  { key: 'loading.import',     group: 'Loading',    label: 'Import loading plan from Excel',       desc: 'Bulk upload loading sheets - only adds / updates, never deletes' },
  { key: 'loading.delete',     group: 'Loading',    label: 'Delete loading plan lines',            desc: '' },
  { key: 'container.manage',   group: 'Containers', label: 'Create / edit containers',             desc: 'Type, status Planned / Plan Done, expected & actual dates' },
  { key: 'container.finalize', group: 'Containers', label: 'Set FINAL loading date (mark Loaded)', desc: 'Confirms loading; can also revert a loaded container' },
  { key: 'container.delete',   group: 'Containers', label: 'Delete containers',                    desc: '' },
  { key: 'notifications.view', group: 'Containers', label: 'See loading preparation alerts',       desc: '1 day before the actual loading date' },
  { key: 'settings.manage',    group: 'System',     label: 'Settings & lists',                     desc: 'Customers, sizes, periods, container types, public access' },
  { key: 'users.manage',       group: 'System',     label: 'Manage users',                         desc: 'Create users and choose their permissions' },
  { key: 'roles.manage',       group: 'System',     label: 'Manage role templates',                desc: '' },
  { key: 'audit.view',         group: 'System',     label: 'View activity log',                    desc: 'Who changed what, and when' },
]
export const PERM_GROUPS = ['Access', 'FGS Stock', 'Loading', 'Containers', 'System']
export const ALL_PERMS = PERMISSIONS.map((p) => p.key)
export const hasPerm = (profile, key) =>
  !!profile && profile.active !== false && (profile.role === 'admin' || (profile.permissions || []).includes(key))
