import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import AccountSection from '../components/AccountSection'
import AppearanceSection from '../components/AppearanceSection'
import TermDates from '../components/TermDates'
import { semesterRank } from '../lib/gpa'
import { ConfirmDialog, download, Field, focusFirstError, PageHeader, useDraft } from '../components/ui'
import { todayKey } from '../lib/date'
import { useGoogle } from '../lib/google'
import { emptyData, parseData, useStore } from '../lib/store'
import type { Data } from '../lib/types'

const SECTIONS = [['account', 'Account'], ['appearance', 'Appearance'], ['terms', 'Semester dates'], ['gpa', 'Earlier credits'], ['google', 'Google Calendar'], ['data', 'Your data']]
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' })

export default function SettingsPage() {
  // Remount the forms after an import or erase so they show the new values.
  const [revision, setRevision] = useState(0)
  return (
    <>
      <PageHeader title="Settings" description="Account, appearance, earlier credits, Google Calendar and backups." />
      <div className="settings">
        <nav aria-label="Settings sections">
          {SECTIONS.map(([id, label]) => <button key={id} onClick={() => jump(id)}>{label}</button>)}
        </nav>
        <div className="settings-body">
          <AccountSection />
          <AppearanceSection />
          <TermSection key={`terms${revision}`} />
          <GpaForm key={`gpa${revision}`} />
          <GoogleForm key={`google${revision}`} />
          <DataSection onReplace={() => setRevision((r) => r + 1)} />
        </div>
      </div>
    </>
  )
}

function TermSection() {
  const { data } = useStore()
  const names = [...new Set([data.settings.currentSemester, ...(data.settings.semesters ?? []), ...data.courses.map((c) => c.semester)])]
    .sort((a, b) => semesterRank(b) - semesterRank(a))
  return (
    <section id="terms" className="panel section">
      <h2>Semester dates</h2>
      <p className="muted">Classes repeat on Google Calendar between these days. They save once both are filled in. Empty both to remove them.</p>
      {names.map((name) => <TermDates key={name} name={name} />)}
    </section>
  )
}

const SavedNote = ({ saved }: { saved: boolean }) => <span className="muted small" role="status">{saved ? 'Saved' : ''}</span>

function GpaForm() {
  const { data, update } = useStore()
  const s = data.settings
  const [form, set, clear] = useDraft('settings:earlier', { priorGpa: String(s.priorGpa), priorCredits: String(s.priorCredits), transfer: String(s.transferCredits ?? 0) })
  const [submitted, setSubmitted] = useState(false)
  const [saved, setSaved] = useState(false)
  const g = Number(form.priorGpa || 0)
  const c = Number(form.priorCredits || 0)
  const t = Number(form.transfer || 0)
  const max = Math.max(...s.scale.map((x) => x.points))
  const errors = {
    priorGpa: g >= 0 && g <= max ? '' : `Enter a GPA from 0 to ${max}.`,
    priorCredits: c >= 0 && c <= 1000 ? '' : 'Enter credits from 0 to 1000.',
    transfer: t >= 0 && t <= 1000 ? '' : 'Enter credits from 0 to 1000.',
  }
  const change = (patch: Partial<typeof form>) => { setSaved(false); set(patch) }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return focusFirstError(e.currentTarget)
    update((d) => ({ ...d, settings: { ...d.settings, priorGpa: g, priorCredits: c, transferCredits: t } }))
    clear()
    setSaved(true)
  }
  return (
    <section id="gpa" className="panel section">
      <h2>Earlier credits</h2>
      <p className="muted">Add what you earned before using uni-organizer. Leave out courses you add here, so nothing counts twice.</p>
      <form onSubmit={submit} noValidate>
        <div data-invalid={Boolean(errors.priorGpa)}><Field label="GPA before uni-organizer" type="number" value={form.priorGpa} onChange={(v) => change({ priorGpa: v })} error={errors.priorGpa} submitted={submitted} /></div>
        <div data-invalid={Boolean(errors.priorCredits)}><Field label="Credit hours in that GPA" type="number" value={form.priorCredits} onChange={(v) => change({ priorCredits: v })} error={errors.priorCredits} submitted={submitted} /></div>
        <div data-invalid={Boolean(errors.transfer)}><Field label="Transfer credit hours" type="number" help="Count toward your total hours but not your GPA." value={form.transfer} onChange={(v) => change({ transfer: v })} error={errors.transfer} submitted={submitted} /></div>
        <div className="actions"><button className="btn primary">Save earlier credits</button><SavedNote saved={saved} /></div>
      </form>
    </section>
  )
}

function GoogleForm() {
  const { data, update } = useStore()
  const google = useGoogle()
  const [clientId, setClientId] = useState(data.settings.googleClientId)
  const [saved, setSaved] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const error = clientId.trim() && !clientId.trim().endsWith('.apps.googleusercontent.com') ? 'Paste a client ID that ends in .apps.googleusercontent.com.' : ''
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
    if (error) return focusFirstError(e.currentTarget)
    update((d) => ({ ...d, settings: { ...d.settings, googleClientId: clientId.trim() } }))
    setSaved(true)
  }
  return (
    <section id="google" className="panel section">
      <h2>Google Calendar</h2>
      <p className="muted">Shows your calendars, puts your tasks on your main one, and makes separate calendars for classes and office hours. {google.stays ? 'Connect once and it stays connected.' : 'It stays connected for about an hour, even if you reload, then needs one click to reconnect.'}</p>
      <details>
        <summary>Show setup steps</summary>
        <ol>
          <li>In <a href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">Google Cloud Console</a>, create a project.</li>
          <li>Enable the Google Calendar API.</li>
          <li>Set up the OAuth consent screen and add your email as a test user.</li>
          <li>Create an OAuth client ID of type Web application.</li>
          <li>Under Authorized JavaScript origins, add <code>{window.location.origin}</code>.</li>
          <li>Paste the client ID below and save.</li>
        </ol>
      </details>
      <form onSubmit={submit} noValidate>
        <div data-invalid={Boolean(error)}>
          <Field label="OAuth client ID" value={clientId} onChange={(v) => { setClientId(v); setSaved(false) }} error={error} submitted={submitted}
            placeholder="1234-abc.apps.googleusercontent.com"
            help={GOOGLE_CLIENT_ID ? 'A client ID is built into this site. Fill this in only to override it.' : undefined} />
        </div>
        <div className="actions">
          <button className="btn primary">Save client ID</button>
          {google.connected
            ? <button type="button" className="btn" onClick={google.disconnect}>Disconnect Google Calendar</button>
            : google.configured && <button type="button" className="btn" onClick={google.connect}>Connect Google Calendar</button>}
          <SavedNote saved={saved} />
        </div>
        <p role="status" className="muted small">{google.connected ? 'Connected' : ''}</p>
        {google.error && <p className="field-error" role="alert">{google.error}</p>}
      </form>
    </section>
  )
}

function DataSection({ onReplace }: { onReplace: () => void }) {
  const { data, update } = useStore()
  const file = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<{ name: string; data: Data } | null>(null)
  const [erasing, setErasing] = useState(false)
  const [message, setMessage] = useState({ text: '', error: false })

  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0]
    e.target.value = ''
    if (!chosen) return
    try {
      setPending({ name: chosen.name, data: parseData(JSON.parse(await chosen.text())) })
      setMessage({ text: '', error: false })
    } catch {
      setMessage({ text: 'That file could not be imported, so your data is unchanged. Choose a .json backup exported from uni-organizer.', error: true })
    }
  }
  const replace = (next: Data, text: string) => {
    // The list of events already on Google Calendar is kept, so the ones no longer wanted get removed.
    // Only this account's own record of events is trusted: a file must not be able to name events to change or delete.
    update((d) => ({
      ...next,
      tasks: next.tasks.map((t) => (t.eventId && !d.calendar?.[t.eventId] ? { ...t, eventId: undefined, eventKey: undefined } : t)),
      calendar: d.calendar,
      calendars: d.calendars,
    }))
    setMessage({ text, error: false })
    onReplace()
  }

  return (
    <section id="data" className="panel section">
      <h2>Your data</h2>
      <p className="muted">Everything is saved in your account. Export a backup file if you want your own copy.</p>
      <div className="actions">
        <button className="btn" onClick={() => download(`uni-organizer-backup-${todayKey()}.json`, JSON.stringify(data, null, 2), 'application/json')}>Export backup</button>
        <button className="btn" onClick={() => file.current?.click()}>Import backup</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={read} />
      </div>
      <p className={message.error ? 'field-error' : 'muted small'} role="status">{message.text}</p>
      <div className="danger-zone">
        <h3>Danger zone</h3>
        <button className="btn danger-quiet" onClick={() => setErasing(true)}>Erase all data</button>
      </div>
      {pending && (
        <ConfirmDialog
          title={`Replace your data with “${pending.name}”?`}
          body={`The backup has ${pending.data.courses.length} courses and ${pending.data.tasks.length} tasks. Your current courses (${data.courses.length}) and tasks (${data.tasks.length}) are removed from your account.`}
          action="Replace data" onClose={() => setPending(null)}
          onConfirm={() => { replace(pending.data, 'Backup imported'); setPending(null) }} />
      )}
      {erasing && (
        <ConfirmDialog
          title="Erase all uni-organizer data?"
          body={`Your courses (${data.courses.length}), tasks (${data.tasks.length}) and settings are removed from your account, and the events the app added are removed from Google Calendar. This cannot be undone.`}
          action="Erase data" onClose={() => setErasing(false)}
          onConfirm={() => { replace(emptyData(), 'All data erased'); setErasing(false) }} />
      )}
    </section>
  )
}
