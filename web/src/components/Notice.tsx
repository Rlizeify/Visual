// A full-page message: no access, couldn't load, something broke.

import type { ReactNode } from 'react'

export default function Notice({ eyebrow, title, children, actions }: {
  eyebrow?: string
  title: string
  children: ReactNode
  actions?: ReactNode
}) {
  return (
    <main className="page">
      <div className="container container--narrow stack notice" role="alert">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        <p className="muted">{children}</p>
        {actions && <div className="row">{actions}</div>}
      </div>
    </main>
  )
}
