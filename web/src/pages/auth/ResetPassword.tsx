// /reset-password — where a password reset email lands. The link has
// already signed the user in; all that's left is picking a new password.

import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { PASSWORD_MAX, isBreachedPassword, passwordProblems } from '../../lib/password'
import LoadingScreen from '../../components/LoadingScreen'
import Notice from '../../components/Notice'
import PasswordRules from './PasswordRules'
import './auth.css'

export default function ResetPassword() {
  const { user, loading } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [state, setState] = useState<'edit' | 'saving' | 'done'>('edit')
  const problems = passwordProblems(password, [user?.email])

  if (loading) return <LoadingScreen />
  if (!user) {
    return (
      <Notice title="This link has expired" actions={<Link className="btn" to="/login">Sign in</Link>}>
        Reset links work once, for a limited time. Ask for a new one.
      </Notice>
    )
  }
  if (state === 'done') {
    return <Notice title="Password changed" actions={<Link className="btn btn--primary" to="/">Continue</Link>}>Use it next time you sign in.</Notice>
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (problems.length) { setError(`Password needs: ${problems.join(', ').toLowerCase()}.`); return }
    if (password !== confirm) { setError('Passwords do not match.'); return }
    setState('saving')
    const failed = await isBreachedPassword(password)
      ? 'That password has shown up in a data breach. Pick a different one.'
      : (await supabase.auth.updateUser({ password })).error?.message
    if (failed) { setError(failed); setState('edit') } else setState('done')
  }

  return (
    <main className="page auth">
      <div className="container container--narrow">
        <section className="card auth__card">
          <p className="eyebrow">{user.email}</p>
          <h1 className="auth__title">New password</h1>
          <form className="stack" onSubmit={submit}>
            <label className="field"><span>Password</span>
              <input className="input" type="password" autoComplete="new-password" value={password} maxLength={PASSWORD_MAX}
                aria-describedby="pw-rules" onChange={e => setPassword(e.target.value)} required />
            </label>
            <PasswordRules id="pw-rules" password={password} problems={problems} />
            <label className="field"><span>Confirm password</span>
              <input className="input" type="password" autoComplete="new-password" value={confirm}
                onChange={e => setConfirm(e.target.value)} required />
            </label>
            {error && <p className="alert" role="alert">{error}</p>}
            <button type="submit" className="btn btn--primary btn--block" disabled={state === 'saving'}>
              {state === 'saving' ? 'Saving…' : 'Save password'}
            </button>
          </form>
        </section>
      </div>
    </main>
  )
}
