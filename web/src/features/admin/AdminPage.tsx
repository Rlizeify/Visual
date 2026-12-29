// /admin — mounted once, behind the registry's requiresRole: 'admin'.
// Tabs come from sections.ts; add admin features there, not here.

import { Suspense, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { ADMIN_SECTIONS } from './sections'
import './admin.css'

export default function AdminPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState(ADMIN_SECTIONS[0].id)
  const active = ADMIN_SECTIONS.find(s => s.id === tab) ?? ADMIN_SECTIONS[0]
  const ActiveSection = active.component

  return (
    <main className="page admin">
      <div className="container">
        <header className="admin__head">
          <p className="eyebrow">Admin</p>
          <h1 className="admin__title">Console</h1>
          <p className="faint admin__who">{user?.email}</p>
        </header>

        <nav className="admin__tabs" role="tablist" aria-label="Admin sections">
          {ADMIN_SECTIONS.map(s => (
            <button key={s.id} type="button" role="tab" aria-selected={s.id === active.id}
              className="admin__tab" onClick={() => setTab(s.id)}>
              {s.label}
            </button>
          ))}
        </nav>

        <section className="admin__body card" role="tabpanel">
          <Suspense fallback={<p className="faint">Loading…</p>}>
            <ActiveSection />
          </Suspense>
        </section>
      </div>
    </main>
  )
}
