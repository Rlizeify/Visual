import { useCallback, useEffect, useMemo, useState } from 'react'
import butterchurnPresets from 'butterchurn-presets'
import Sheet from '../../components/Sheet'
import AdminTable, { type Column } from './AdminTable'
import AdminToolbar from './AdminToolbar'
import { adminDelete, adminGet, adminPost } from './api'

interface PresetRow { original_name: string; display_name: string; updated_at: string | null }

const COLUMNS: Column<PresetRow>[] = [
  { key: 'original_name', header: 'Original name', render: r => r.original_name, sortValue: r => r.original_name },
  { key: 'display_name', header: 'Display name', render: r => r.display_name, sortValue: r => r.display_name },
  {
    key: 'updated_at', header: 'Updated', sortValue: r => r.updated_at ?? '',
    render: r => (r.updated_at ? new Date(r.updated_at).toLocaleDateString() : <span className="faint">–</span>),
  },
]

export default function PresetsTab() {
  const [presets, setPresets] = useState<PresetRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<PresetRow | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const { presets: renamed } = await adminGet<{ presets: PresetRow[] }>('/api/admin/presets')
      const byName = new Map(renamed.map(r => [r.original_name, r]))
      setPresets(Object.keys(butterchurnPresets.getPresets()).map(name =>
        byName.get(name) ?? { original_name: name, display_name: name, updated_at: null }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? presets.filter(p => `${p.original_name}\n${p.display_name}`.toLowerCase().includes(q)) : presets
  }, [presets, search])

  return (
    <div className="stack">
      <AdminToolbar search={search} onSearchChange={setSearch} placeholder="Filter presets"
        status={loading ? 'Loading…' : `${filtered.length} of ${presets.length} presets`}
        actions={<button type="button" className="btn btn--sm" onClick={refresh} disabled={loading}>Refresh</button>} />
      {error && <p className="alert" role="alert">{error}</p>}
      <AdminTable rows={filtered} columns={COLUMNS} rowKey={r => r.original_name} onRowClick={setEditing}
        emptyMessage={loading ? 'Loading…' : 'No presets'} defaultSort={{ key: 'original_name', dir: 'asc' }} />
      {editing && (
        <EditPreset preset={editing} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void refresh() }} />
      )}
    </div>
  )
}

function EditPreset({ preset, onClose, onSaved }: { preset: PresetRow; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(preset.display_name)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function run(request: () => Promise<unknown>) {
    setBusy(true); setErr(null)
    try {
      await request()
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Sheet title={preset.original_name} eyebrow="Rename preset" busy={busy} onClose={onClose}>
      <label className="field"><span>Display name</span>
        <input className="input" value={name} onChange={e => setName(e.target.value)} autoFocus />
      </label>
      {err && <p className="alert" role="alert">{err}</p>}
      <div className="sheet__actions">
        <button type="button" className="btn is-start" disabled={busy || !preset.updated_at}
          onClick={() => run(() => adminDelete('/api/admin/presets', { original_name: preset.original_name }))}>
          Reset to original
        </button>
        <button type="button" className="btn btn--primary" disabled={busy || !name.trim()}
          onClick={() => run(() => adminPost('/api/admin/presets', { original_name: preset.original_name, display_name: name.trim() }))}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </Sheet>
  )
}
