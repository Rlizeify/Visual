import { useMemo, useState, type ReactNode } from 'react'

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  /** Makes the column sortable. */
  sortValue?: (row: T) => string | number
}

type Dir = 'asc' | 'desc'

export default function AdminTable<T>({ rows, columns, rowKey, onRowClick, emptyMessage, defaultSort }: {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  emptyMessage: string
  defaultSort: { key: string; dir: Dir }
}) {
  const [sort, setSort] = useState(defaultSort)

  const sorted = useMemo(() => {
    const value = columns.find(c => c.key === sort.key)?.sortValue
    if (!value) return rows
    const sign = sort.dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const x = value(a), y = value(b)
      return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y)))
    })
  }, [rows, columns, sort])

  function sortBy(key: string) {
    setSort(s => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }))
  }

  return (
    <div className="table-wrap">
      <table className="table admin-table">
        <thead>
          <tr>
            {columns.map(c => {
              const dir = sort.key === c.key ? sort.dir : null
              return (
                <th key={c.key} aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {c.sortValue
                    ? <button type="button" onClick={() => sortBy(c.key)}>{c.header}{dir && (dir === 'asc' ? ' ▲' : ' ▼')}</button>
                    : c.header}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 && <tr><td colSpan={columns.length} className="faint">{emptyMessage}</td></tr>}
          {sorted.map(row => (
            <tr key={rowKey(row)} className={onRowClick ? 'is-clickable' : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}>
              {columns.map(c => <td key={c.key}>{c.render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
