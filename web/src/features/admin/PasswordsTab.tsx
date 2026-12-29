import { useMemo, useState } from 'react'
import Sheet from '../../components/Sheet'
import { PASSWORD_MIN, passwordProblems } from '../../lib/password'
import AdminTable, { type Column } from './AdminTable'
import AdminToolbar from './AdminToolbar'
import { adminPost } from './api'
import { useUsers, type UserRow } from './useUsers'

const none = <span className="faint">–</span>

export default function PasswordsTab() {
  const { filtered, isSuperAdmin, loading, error, setError, search, setSearch, status } = useUsers()
  const [info, setInfo] = useState<string | null>(null)
  const [target, setTarget] = useState<UserRow | null>(null)
  const [sending, setSending] = useState<string | null>(null)

  const columns = useMemo<Column<UserRow>[]>(() => {
    async function sendReset(user: UserRow) {
      setSending(user.id); setError(null); setInfo(null)
      try {
        await adminPost('/api/admin/users?action=reset-password', { email: user.email })
        setInfo(`Reset email sent to ${user.email}.`)
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setSending(null)
      }
    }
    return [
      { key: 'email', header: 'Email', render: r => r.email ?? none, sortValue: r => r.email ?? '' },
      { key: 'username', header: 'Username', render: r => r.username ?? none, sortValue: r => r.username ?? '' },
      { key: 'display_name', header: 'Display name', render: r => r.display_name ?? none, sortValue: r => r.display_name ?? '' },
      {
        key: 'actions', header: 'Actions',
        render: r => (
          <span className="admin-actions">
            <button type="button" className="btn btn--sm" disabled={sending !== null || !r.email} onClick={() => sendReset(r)}>
              {sending === r.id ? 'Sending…' : 'Reset email'}
            </button>
            {isSuperAdmin && <button type="button" className="btn btn--sm btn--danger" onClick={() => setTarget(r)}>Force-set</button>}
          </span>
        ),
      },
    ]
  }, [sending, isSuperAdmin, setError])

  return (
    <div className="stack">
      <p className="muted">
        Every reset and force-set is recorded in the audit log, never with the password itself.
        {!loading && !isSuperAdmin && ' Force-set is for super admins only.'}
      </p>
      <AdminToolbar search={search} onSearchChange={setSearch} placeholder="Filter users" status={status} />
      {info && <p className="alert alert--ok" role="status">{info}</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      <AdminTable rows={filtered} columns={columns} rowKey={r => r.id}
        emptyMessage={loading ? 'Loading…' : 'No users'} defaultSort={{ key: 'email', dir: 'asc' }} />
      {target && (
        <ForceSet target={target} onClose={() => setTarget(null)}
          onDone={() => { setInfo(`Password set for ${target.email ?? target.id}.`); setTarget(null) }} />
      )}
    </div>
  )
}

function ForceSet({ target, onClose, onDone }: { target: UserRow; onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const problems = passwordProblems(password, [target.email, target.username])
  const valid = problems.length === 0 && password === confirm

  async function submit() {
    setSaving(true); setErr(null)
    try {
      await adminPost('/api/admin/users?action=set-password', { user_id: target.id, new_password: password })
      onDone()
    } catch (e) {
      setErr((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <Sheet title={target.email ?? target.id} eyebrow="Force-set password" busy={saving} onClose={onClose}>
      <p className="alert alert--warn">
        This replaces their password without telling them. Only for when a reset email can't reach them.
      </p>
      <label className="field"><span>New password ({PASSWORD_MIN}+ characters, upper, lower, number, symbol)</span>
        <input className="input" type="password" autoComplete="new-password" autoFocus value={password} onChange={e => setPassword(e.target.value)} />
      </label>
      <label className="field"><span>Confirm</span>
        <input className="input" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
      </label>
      {password && problems.length > 0 && <p className="faint">Still needs: {problems.join(', ')}</p>}
      {confirm && password !== confirm && <p className="faint">The passwords don't match.</p>}
      {err && <p className="alert" role="alert">{err}</p>}
      <div className="sheet__actions">
        <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button>
        <button type="button" className="btn btn--primary" onClick={submit} disabled={!valid || saving}>{saving ? 'Saving…' : 'Set password'}</button>
      </div>
    </Sheet>
  )
}
