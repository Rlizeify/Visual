import { useCallback, useEffect, useMemo, useState } from 'react'
import { adminGet } from './api'

export interface UserRow {
  id: string
  email: string | null
  username: string | null
  display_name: string | null
  is_admin: boolean
  accent_color: string | null
  features: string[]
  created_at: string
  last_sign_in: string | null
}

/** The user list with a text filter. Shared by the Users and Passwords tabs. */
export function useUsers() {
  const [rows, setRows] = useState<UserRow[]>([])
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const data = await adminGet<{ users: UserRow[]; is_super_admin?: boolean }>('/api/admin/users')
      setRows(data.users)
      setIsSuperAdmin(data.is_super_admin === true)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? rows.filter(r => [r.email, r.username, r.display_name, r.id].some(v => v?.toLowerCase().includes(q))) : rows
  }, [rows, search])

  const status = loading ? 'Loading…' : `${filtered.length} of ${rows.length} users`
  return { rows, setRows, filtered, isSuperAdmin, loading, error, setError, search, setSearch, refresh, status }
}
