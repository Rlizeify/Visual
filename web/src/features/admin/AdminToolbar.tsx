import type { ReactNode } from 'react'

export default function AdminToolbar({ search, onSearchChange, placeholder, status, actions }: {
  search: string
  onSearchChange: (v: string) => void
  placeholder: string
  status: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="admin-toolbar">
      <input className="input" type="search" value={search} onChange={e => onSearchChange(e.target.value)}
        placeholder={placeholder} aria-label={placeholder} />
      <span className="faint">{status}</span>
      {actions}
    </div>
  )
}
