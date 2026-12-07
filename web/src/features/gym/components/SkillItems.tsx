// "Calisthenics · tonight at home": brief.skills[] under the lifts on
// Today and in the day preview. Teal (--skill), apart from gym lifts.

import type { SkillItem } from '../lib/api'
import { cap, shortDay } from '../lib/format'
import { Section } from './TabStatus'

export function SkillItems({ items }: { items: SkillItem[] | null | undefined }) {
  if (!items?.length) return null
  return (
    <Section title="Calisthenics · tonight at home">
      <ol className="gym-lifts gym-skills">
        {items.map(s => (
          <li key={s.node_id} className="gym-lift gym-skill">
            <p className="gym-skill__line">
              <span className="gym-skill__name">{s.track}: {s.exercise}</span>
              {s.goal && <span className="gym-num"> · {s.goal}</span>}
              <span className="faint gym-num"> · step {s.step}/{s.steps}</span>
            </p>
            {s.call && <p className="gym-lift__call">{cap(s.call)}</p>}
            <p className="gym-small">
              {s.last_sets
                ? <><span className="faint">Last{s.last_date ? ` ${shortDay(s.last_date)}` : ''}:</span> <span className="gym-num">{s.last_sets}</span></>
                : <span className="faint">No history yet</span>}
            </p>
            {s.cues && <p className="faint gym-small">{s.cues}</p>}
          </li>
        ))}
      </ol>
    </Section>
  )
}
