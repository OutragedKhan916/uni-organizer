import { useEffect, useState } from 'react'
import { eventKey, saveEvent, unsynced, useGoogle } from '../lib/google'
import { useStore } from '../lib/store'

/**
 * Keeps dated tasks on Google Calendar while connected. Google's sign-in cannot be renewed
 * without a click, so when it is not connected this asks for one.
 */
export default function CalendarSync({ prompt }: { prompt: boolean }) {
  const { data, update } = useStore()
  const google = useGoogle()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState({ token: '', error: '' })
  const waiting = unsynced(data.tasks)
  const next = waiting[0]
  const error = failed.token === google.token ? failed.error : ''

  useEffect(() => {
    // One at a time; a failure stops the queue until reconnected or retried.
    if (!google.token || !next || busy || error) return
    setBusy(true)
    saveEvent(next).then(
      (eventId) => update((d) => ({
        ...d,
        tasks: d.tasks.map((t) => (t.id === next.id ? { ...t, eventId, eventKey: eventKey(next) } : t)),
      })),
      (e: Error) => setFailed({ token: google.token, error: e.message }),
    ).finally(() => setBusy(false))
  }, [google.token, next, busy, error, update])

  if (error) {
    return (
      <div className="notice error calendar-sync" role="alert">
        <span>{error}</span>
        <button className="btn" onClick={() => setFailed({ token: '', error: '' })}>Try again</button>
      </div>
    )
  }
  if (!prompt || !waiting.length || google.connected || !google.configured) return null
  return (
    <div className="notice calendar-sync" role="status">
      <span>{google.error || `${waiting.length === 1 ? '1 task is' : `${waiting.length} tasks are`} not on your Google Calendar yet.`}</span>
      <button className="btn" onClick={google.connect}>Connect Google Calendar</button>
    </div>
  )
}
