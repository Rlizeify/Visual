import { passwordProblems } from '../../lib/password'

const RULES = passwordProblems('')

/** Live checklist under a new-password field. */
export default function PasswordRules({ id, password, problems }: { id: string; password: string; problems: string[] }) {
  return (
    <ul id={id} className="auth__rules">
      {RULES.map(rule => (
        <li key={rule} className={password && !problems.includes(rule) ? 'is-ok' : undefined}>{rule}</li>
      ))}
      {password && problems.filter(p => !RULES.includes(p)).map(p => <li key={p} className="is-bad">{p}</li>)}
    </ul>
  )
}
