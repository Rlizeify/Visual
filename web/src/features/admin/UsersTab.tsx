import { useState } from 'react'
import Sheet from '../../components/Sheet'
import { ACCENT_LABELS, normalizeAccent } from '../../app/themeOptions'
import { FEATURES } from '../../lib/features'
import AdminTable, { type Column } from './AdminTable'
import AdminToolbar from './AdminToolbar'
import ConfirmDialog from './ConfirmDialog'
import { adminDelete, adminPatch } from './api'
import { useUsers, type UserRow } from './useUsers'

const none = <span className="faint">–</span>
const accentOf = (r: UserRow) => normalizeAccent(r.accent_color) ?? 'red'

const COLUMNS: Column<UserRow>[] = [
  { key: 'email', header: 'Email', render: r => r.email ?? none, sortValue: r => r.email ?? '' },
  { key: 'username', header: 'Username', render: r => r.username ?? none, sortValue: r => r.username ?? '' },
  { key: 'display_name', header: 'Display name', render: r => r.display_name ?? none, sortValue: r => r.display_name ?? '' },
  { key: 'is_admin', header: 'Admin', render: r => (r.is_admin ? 'Yes' : none), sortValue: r => (r.is_admin ? 1 : 0) },
  {
    key: 'features', header: 'Access', sortValue: r => r.features.length,
    render: r => FEATURES.filter(f => r.features.includes(f.key)).map(f => f.label).join(', ') || none,
  },
  {
    key: 'accent_color', header: 'Accent', sortValue: accentOf,
    render: r => <span className="admin-accent"><i className={`accent-dot accent-dot--${accentOf(r)}`} aria-hidden />{ACCENT_LABELS[accentOf(r)]}</span>,
  },
  { key: 'created_at', header: 'Created', render: r => new Date(r.created_at).toLocaleDateString(), sortValue: r => r.created_at },
  {
    key: 'last_sign_in', header: 'Last sign-in', sortValue: r => r.last_sign_in ?? '',
    render: r => (r.last_sign_in ? new Date(r.last_sign_in).toLocaleString() : <span className="faint">Never</span>),
  },
  { key: 'id', header: 'ID', render: r => <span className="faint">{r.id.slice(0, 8)}…</span> },
]

export default function UsersTab() {
  const { setRows, filtered, loading, error, setError, search, setSearch, refresh, status } = useUsers()
  const [editing, setEditing] = useState<UserRow | null>(null)
  const [deleting, setDeleting] = useState<UserRow | null>(null)

  return (
    <div className="stack">
      <AdminToolbar search={search} onSearchChange={setSearch} placeholder="Filter users" status={status}
        actions={<button type="button" className="btn btn--sm" onClick={refresh} disabled={loading}>Refresh</button>} />
      {error && <p className="alert" role="alert">{error}</p>}
      <AdminTable rows={filtered} columns={COLUMNS} rowKey={r => r.id} onRowClick={setEditing}
        emptyMessage={loading ? 'Loading…' : 'No users'} defaultSort={{ key: 'created_at', dir: 'desc' }} />

      {editing && (
        <EditUser user={editing} onClose={() => setEditing(null)}
          onSaved={patch => {
            setRows(rows => rows.map(r => (r.id === editing.id ? { ...r, ...patch } : r)))
            setEditing(null)
          }}
          onDelete={() => { setDeleting(editing); setEditing(null) }} />
      )}
      {deleting && (
        <ConfirmDialog title="Delete user" confirmLabel="Delete" phrase={deleting.email ?? deleting.id}
          message={`This permanently deletes ${deleting.email ?? deleting.id}, their profile and everything linked to it (Spotify link, investing data, Obsession data). It can't be undone.`}
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            try {
              await adminDelete(`/api/admin/users?id=${deleting.id}`)
              setRows(rows => rows.filter(r => r.id !== deleting.id))
            } catch (e) {
              setError((e as Error).message)
            }
            setDeleting(null)
          }} />
      )}
    </div>
  )
}

type Editable = Pick<UserRow, 'username' | 'display_name' | 'is_admin'>

function EditUser({ user, onClose, onSaved, onDelete }: {
  user: UserRow
  onClose: () => void
  onSaved: (patch: Editable & Pick<UserRow, 'features'>) => void
  onDelete: () => void
}) {
  const [username, setUsername] = useState(user.username ?? '')
  const [displayName, setDisplayName] = useState(user.display_name ?? '')
  const [isAdmin, setIsAdmin] = useState(user.is_admin)
  const [features, setFeatures] = useState<ReadonlySet<string>>(new Set(user.features))
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  function toggle(key: string, on: boolean) {
    setFeatures(prev => {
      const next = new Set(prev)
      if (on) next.add(key); else next.delete(key)
      return next
    })
  }

  async function save() {
    setSaving(true); setErr(null)
    try {
      const res = await adminPatch<{ profile: Editable; features: string[] }>(`/api/admin/users?id=${user.id}`, {
        username: username.trim() || null,
        display_name: displayName.trim() || null,
        is_admin: isAdmin,
        features: FEATURES.map(f => f.key).filter(k => features.has(k)),
      })
      const { username: u, display_name, is_admin } = res.profile
      onSaved({ username: u, display_name, is_admin, features: res.features })
    } catch (e) {
      setErr((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <Sheet title={user.email ?? 'Edit user'} eyebrow="Edit user" busy={saving} onClose={onClose}>
      <p className="faint admin-id">{user.id}</p>
      <label className="field"><span>Username</span>
        <input className="input" value={username} onChange={e => setUsername(e.target.value)} />
      </label>
      <label className="field"><span>Display name</span>
        <input className="input" value={displayName} onChange={e => setDisplayName(e.target.value)} />
      </label>
      <fieldset className="admin-access">
        <legend className="label">Access</legend>
        {FEATURES.map(f => (
          <label key={f.key}>
            <input type="checkbox" checked={features.has(f.key)} onChange={e => toggle(f.key, e.target.checked)} />
            <span>{f.label}</span>
            {f.default && <span className="faint">default</span>}
          </label>
        ))}
        <label>
          <input type="checkbox" checked={isAdmin} onChange={e => setIsAdmin(e.target.checked)} />
          <span>Admin</span>
          <span className="faint">super admin only</span>
        </label>
      </fieldset>
      {err && <p className="alert" role="alert">{err}</p>}
      <div className="sheet__actions">
        <button type="button" className="btn btn--danger is-start" onClick={onDelete} disabled={saving}>Delete</button>
        <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button>
        <button type="button" className="btn btn--primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </Sheet>
  )
}
