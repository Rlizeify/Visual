// /gym — coach dashboard. Five tabs (bottom bar on phones, top row on
// wider screens), each reading one owner-gated gym_* function. Tabs stay
// mounted once opened so switching between sets doesn't refetch; each
// gets `active` so page-wide effects (the skill tree's scroll lock) stop
// while it's hidden.

import { useEffect, useState, type ComponentType } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon, type IconName } from '../../app/icons'
import TodayTab from './tabs/TodayTab'
import SkillsTab from './tabs/SkillsTab'
import BodyTab from './tabs/BodyTab'
import TrainingTab from './tabs/TrainingTab'
import RanksTab from './tabs/RanksTab'
import './gym.css'
import './ranks.css'

const TABS = [
  { key: 'today', label: 'Today', icon: 'sun', Comp: TodayTab },
  { key: 'skills', label: 'Skills', icon: 'tree', Comp: SkillsTab },
  { key: 'ranks', label: 'Ranks', icon: 'trophy', Comp: RanksTab },
  { key: 'body', label: 'Body', icon: 'scale', Comp: BodyTab },
  { key: 'training', label: 'Training', icon: 'dumbbell', Comp: TrainingTab },
] as const satisfies readonly { key: string; label: string; icon: IconName; Comp: ComponentType<{ active: boolean }> }[]

type TabKey = (typeof TABS)[number]['key']
const isTab = (k: string | null): k is TabKey => TABS.some(t => t.key === k)

export default function GymPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('tab')
  const tab: TabKey = isTab(q) ? q : 'today'
  const [opened, setOpened] = useState<Set<TabKey>>(() => new Set([tab]))

  useEffect(() => {
    setOpened(s => (s.has(tab) ? s : new Set(s).add(tab)))
    window.scrollTo(0, 0)
  }, [tab])

  // Private health data: keep it out of search indexes (header in
  // vercel.json covers /gym too).
  useEffect(() => {
    const m = document.createElement('meta')
    m.name = 'robots'
    m.content = 'noindex, nofollow'
    document.head.appendChild(m)
    return () => { m.remove() }
  }, [])

  const select = (k: TabKey) => setParams(k === 'today' ? {} : { tab: k }, { replace: true })

  return (
    <main className="page gym">
      <div className="container gym__inner">
        <nav className="gym-tabs" aria-label="Gym sections">
          {TABS.map(t => (
            <button key={t.key} type="button" className={`gym-tabs__btn${tab === t.key ? ' is-on' : ''}`}
              aria-current={tab === t.key ? 'page' : undefined} onClick={() => select(t.key)}>
              <Icon name={t.icon} size={20} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
        {TABS.map(({ key, Comp }) => opened.has(key) && (
          <div key={key} hidden={tab !== key}><Comp active={tab === key} /></div>
        ))}
      </div>
    </main>
  )
}
