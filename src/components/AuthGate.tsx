import { useState, type FormEvent, type ReactNode } from 'react'
import { useSync } from '../lib/sync'
import { Field } from './ui'

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="gate" id="main">
      <div className="gate-card panel">
        <p className="brand"><img src="./icon.svg" alt="" width="24" height="24" />uni-organizer</p>
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  )
}

function SignInForm() {
  const sync = useSync()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [message, setMessage] = useState({ text: '', error: false })
  const [working, setWorking] = useState(false)

  const errors = {
    email: /^\S+@\S+\.\S+$/.test(email.trim()) ? '' : 'Enter your email, such as you@school.edu.',
    password: password.length >= 8 ? '' : 'Use at least 8 characters.',
  }
  const withGoogle = async () => {
    setWorking(true)
    const { error } = await sync.google()
    // On success the browser leaves for Google, so the buttons stay disabled.
    if (!error) return
    setWorking(false)
    setMessage({ text: error, error: true })
  }
  const run = async (kind: 'in' | 'up' | 'link') => {
    setSubmitted(true)
    if (errors.email || (kind !== 'link' && errors.password)) return
    setWorking(true)
    const mail = email.trim()
    const result = kind === 'in' ? await sync.signIn(mail, password) : kind === 'up' ? await sync.signUp(mail, password) : await sync.emailLink(mail)
    setWorking(false)
    setMessage({ text: result.error || result.notice || '', error: Boolean(result.error) })
    if (!result.error) setPassword('')
  }

  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); void run('in') }} noValidate>
      <button className="btn" type="button" disabled={working} onClick={() => void withGoogle()}>Continue with Google</button>
      <p className="muted small">Or use your email:</p>
      <Field label="Email" type="email" autoComplete="email" autoFocus value={email} onChange={setEmail} error={errors.email} submitted={submitted} />
      <Field label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} error={errors.password} submitted={submitted} />
      <div className="actions">
        <button className="btn primary" type="submit" disabled={working}>Sign in</button>
        <button className="btn" type="button" disabled={working} onClick={() => void run('up')}>Create account</button>
      </div>
      <button className="btn quiet gate-link" type="button" disabled={working} onClick={() => void run('link')}>Email me a sign-in link instead</button>
      <p className={message.error ? 'field-error' : 'muted small'} role="status">{message.text}</p>
    </form>
  )
}

/** Shows the app only to someone who is signed in and whose data has loaded. Nothing works without an account. */
export default function AuthGate({ children }: { children: ReactNode }) {
  const sync = useSync()

  if (!sync.configured) {
    return (
      <Page title="Cloud setup needed">
        <p className="muted">uni-organizer keeps everything in your account, not on this device, so it needs a Supabase project to run. Follow “Accounts and cloud sync” in the README, then restart the site.</p>
      </Page>
    )
  }
  if (sync.phase === 'checking' || sync.phase === 'loading') {
    return <Page title={sync.phase === 'loading' ? 'Loading your data…' : 'Checking your sign-in…'}><div className="skeleton" role="status"><span className="sr-only">Loading</span><i /><i /></div></Page>
  }
  if (sync.phase === 'signed-out') {
    return (
      <Page title="Sign in to uni-organizer">
        <p className="muted">Your courses, grades and tasks live in your account, so you can use them on any device.</p>
        <SignInForm />
      </Page>
    )
  }
  if (sync.phase === 'error') {
    return (
      <Page title="Could not load your data">
        <p className="muted">We could not reach your account. Check your connection, then try again. Nothing was changed.</p>
        <div className="actions">
          <button className="btn primary" onClick={sync.retry}>Try again</button>
          <button className="btn" onClick={() => void sync.signOut()}>Sign out</button>
        </div>
      </Page>
    )
  }
  if (sync.phase === 'import' && sync.legacy) {
    const { courses, tasks } = sync.legacy
    return (
      <Page title="Bring your data into your account?">
        <p>An earlier version saved {courses.length} {courses.length === 1 ? 'course' : 'courses'} and {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'} in this browser. Import them so they move into your account, and the copy in this browser is deleted.</p>
        <div className="actions">
          <button className="btn primary" onClick={() => void sync.importLegacy()}>Import into my account</button>
          <button className="btn" onClick={() => void sync.startFresh()}>Start fresh</button>
        </div>
      </Page>
    )
  }
  return <>{children}</>
}
