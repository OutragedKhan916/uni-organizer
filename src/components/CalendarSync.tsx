import { useEffect, useMemo, useState } from 'react'
import { eventKey, planCalendar, type Change } from '../lib/calendar-plan'
import { deleteEvent, findOrCreateCalendar, saveEvent, saveWeekly, touchCalendar, useGoogle, weeklyEvent } from '../lib/google'
import { useStore } from '../lib/store'
import type { Data } from '../lib/types'

/** Sends one change to Google, then says how to record that it arrived. */
async function send(change: Change, data: Data): Promise<(data: Data) => Data> {
  if (change.type === 'delete') {
    const calendarId = change.cal ? data.calendars?.[change.cal] : 'primary'
    if (calendarId) await deleteEvent(change.id, calendarId)
    return (d) => {
      const { [change.id]: _, ...calendar } = d.calendar ?? {}
      return { ...d, calendar }
    }
  }
  if (change.type === 'weekly') {
    const { id, cal, key, from, until } = change
    // The calendar is made first and remembered, so the next pass can put events on it.
    const calendarId = data.calendars?.[cal]
    if (!calendarId) {
      const made = await findOrCreateCalendar(cal)
      return (d) => ({ ...d, calendars: { ...d.calendars, [cal]: made } })
    }
    const event = weeklyEvent(cal, change.course, change.slot, from, until, Intl.DateTimeFormat().resolvedOptions().timeZone)
    try {
      if (event) await saveWeekly(calendarId, id, event)
      else await deleteEvent(id, calendarId)
    } catch (e) {
      if ((e as { status?: number }).status !== 404) throw e
      // The calendar was deleted in Google, so forget it and everything that was on it.
      return (d) => ({
        ...d,
        calendars: { ...d.calendars, [cal]: undefined },
        calendar: Object.fromEntries(Object.entries(d.calendar ?? {}).filter(([, entry]) => entry.cal !== cal)),
      })
    }
    return (d) => ({ ...d, calendar: { ...d.calendar, [id]: { key, from, cal } } })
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
    send(next, data).then(
      (record) => {
        update(record)
        // Re-read Google's events once the last change is through.
        if (waiting.length === 1) touchCalendar()
      },
      (e: Error) => setFailed({ token: google.token, error: e.message }),
    ).finally(() => setBusy(false))
  }, [google.token, next, data.calendars, busy, error, update])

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
