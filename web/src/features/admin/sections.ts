// Admin section registry.
//
// The admin console renders one tab per entry, in order. To add an admin
// feature: build its component, then add ONE entry here. No dashboard edits.
//
//   id           stable key (also the default-tab key)
//   label        tab text
//   component    lazy-loaded so admin code stays out of the main bundle
//
// The whole console is for admins (route registry). What only super admins
// may do is decided by the API, which tells the tab via `is_super_admin`.

import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

interface AdminSection {
  id: string
  label: string
  component: LazyExoticComponent<ComponentType>
}

export const ADMIN_SECTIONS: readonly AdminSection[] = [
  {
    id: 'users',
    label: 'Users',
    component: lazy(() => import('./UsersTab')),
  },
  {
    id: 'passwords',
    label: 'Passwords',
    component: lazy(() => import('./PasswordsTab')),
  },
  {
    id: 'presets',
    label: 'Presets',
    component: lazy(() => import('./PresetsTab')),
  },
]
