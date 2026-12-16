import { useSync, type SaveState } from '../lib/sync'

export const SAVE_LABEL: Record<SaveState, string> = {
  saved: 'Saved to your account',
  saving: 'Saving…',
  offline: 'Offline. Changes are not saved yet. Keep this tab open.',
}

export default function AccountSection() {
  const sync = useSync()
  return (
    <section id="account" className="panel section">
      <h2>Account</h2>
      <p>Signed in as <strong>{sync.email}</strong>. Your courses, grades and tasks are saved in your account, not on this device.</p>
      <p className="muted small" role="status">{SAVE_LABEL[sync.save]}</p>
      <div className="actions">
        <button className="btn" onClick={() => void sync.signOut()}>Sign out</button>
      </div>
    </section>
  )
}
