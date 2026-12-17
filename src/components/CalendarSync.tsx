import { useEffect, useMemo, useState } from 'react'
import { eventKey, planCalendar, type Change } from '../lib/calendar-plan'
import { deleteEvent, saveEvent, saveOfficeHours, touchCalendar, useGoogle } from '../lib/google'
import { useStore } from '../lib/store'
import type { Data } from '../lib/types'

/** Sends one change to Google, then says how to record that it arrived. */
async function send(change: Change): Promise<(data: Data) => Data> {
  if (change.type === 'delete') {
    await deleteEvent(change.id)
    return (d) => {
      const { [change.id]: _, ...calendar } = d.calendar ?? {}
      return { ...d, calendar }
    }
  }
  if (change.type === 'office') {
    await saveOfficeHours(change.course, change.slot, change.id, change.from)
    return (d) => ({ ...d, calendar: { ...d.calendar, [change.id]: { key: change.key, from: change.from } } })
  }
  const eventId = await saveEvent(change.task)
  const key = eventKey(change.task)
  return (d) => {
    const calendar = { ...d.calendar, [eventId]: { key } }
    // Google gave a new ID because the old event was gone for good.
    if (eventId !== change.id) delete calendar[change.id]
    return { ...d, calendar, tasks: d.tasks.map((t) => (t.id === change.task.id ? { ...t, eventId, eventKey: key } : t)) }
  }
}

/**
 * Keeps Google Calendar matching the app while connected. Google's sign-in cannot be renewed
 * without a click, so when it is not connected changes wait and this asks for one.
 */
export default function CalendarSync() {
  const { data, update } = useStore()
  const google = useGoogle()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState({ token: '', error: '' })
  const waiting = useMemo(() => planCalendar(data, new Date()), [data])
  const next = waiting[0]
  const error = failed.token === google.token ? failed.error : ''

  useEffect(() => {
    // One at a time; a failure stops the queue until reconnected or retried.
    if (!google.token || !next || busy || error) return
    setBusy(true)
    send(next).then(
      (record) => {
        update(record)
        // Re-read Google's events once the last change is through.
        if (waiting.length === 1) touchCalendar()
      },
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
  if (!waiting.length || google.connected || !google.configured) return null
  return (
    <div className="notice calendar-sync" role="status">
      <span>{google.error || `${waiting.length === 1 ? '1 change is' : `${waiting.length} changes are`} waiting to reach your Google Calendar.`}</span>
      <button className="btn" onClick={google.connect}>Connect Google Calendar</button>
    </div>
  )
}
