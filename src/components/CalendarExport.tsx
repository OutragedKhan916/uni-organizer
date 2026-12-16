import { useEffect, useState } from 'react'
import { eventKey, saveEvent, saveOfficeHours, useGoogle } from '../lib/google'
import { IMPORT_PLACEHOLDER } from '../lib/import-schedule'
import { parseOfficeHours } from '../lib/office-hours'
import { useStore } from '../lib/store'

type Kind = 'tasks' | 'office'

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`

/** Two buttons: dated tasks, and weekly office hours with the instructor's details. */
export default function CalendarExport() {
  const { data, update } = useStore()
  const google = useGoogle()
  const [wanted, setWanted] = useState<Kind | null>(null)
  const [busy, setBusy] = useState<Kind | null>(null)
  const [message, setMessage] = useState({ text: '', error: false })

  const exportTasks = async () => {
    const dated = data.tasks.filter((t) => t.due)
    if (!dated.length) return { text: 'No tasks have a due date yet, so there is nothing to export.', error: false }
    for (const task of dated) {
      const eventId = await saveEvent(task)
      update((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === task.id ? { ...t, eventId, eventKey: eventKey(task) } : t)) }))
    }
    return { text: `Exported ${count(dated.length, 'task')} to Google Calendar.`, error: false }
  }

  const exportOffice = async () => {
    const courses = data.courses.filter((c) => c.semester === data.settings.currentSemester && c.officeHours)
    if (!courses.length) return { text: 'No office hours yet. Add them under a course, on its Details tab.', error: false }
    let added = 0
    const unread: string[] = []
    for (const course of courses) {
      const slots = parseOfficeHours(course.officeHours ?? '')
      if (!slots) { unread.push(course.code); continue }
      for (const [i, slot] of slots.entries()) await saveOfficeHours(course, slot, i)
      added += slots.length
    }
    const done = added ? `Exported ${count(added, 'weekly office hour event')}, repeating for 16 weeks.` : ''
    const failed = unread.length ? `Could not read the office hours for ${unread.join(', ')}. Write them like “Sun, Tue 2:00-3:00 pm”.` : ''
    return { text: `${done} ${failed}`.trim(), error: Boolean(failed) }
  }

  // Runs once Google is connected, so one press both connects and exports.
  useEffect(() => {
    if (!wanted || !google.token || busy) return
    setWanted(null)
    setBusy(wanted)
    setMessage({ text: '', error: false })
    ;(wanted === 'tasks' ? exportTasks() : exportOffice())
      .then(setMessage, (e: Error) => setMessage({ text: e.message, error: true }))
      .finally(() => setBusy(null))
  }, [wanted, google.token, busy])

  const press = (kind: Kind) => {
    if (!google.configured) return setMessage({ text: 'Link Google Calendar first: add your client ID under Settings, Google Calendar.', error: true })
    setWanted(kind)
    if (!google.connected) google.connect()
  }
  return (
    <>
      <div className="actions">
        <button className="btn" disabled={Boolean(busy)} onClick={() => press('tasks')}>
          {busy === 'tasks' ? 'Exporting tasks…' : 'Export tasks to Google Calendar'}
        </button>
        <button className="btn" disabled={Boolean(busy)} onClick={() => press('office')}>
          {busy === 'office' ? 'Exporting office hours…' : 'Export office hours'}
        </button>
        <button className="btn" onClick={() => setMessage({ text: IMPORT_PLACEHOLDER, error: false })}>Import schedule</button>
      </div>
      {google.error && <p className="notice error" role="alert">{google.error}</p>}
      {message.text && <p className={message.error ? 'notice error' : 'notice'} role="status">{message.text}</p>}
    </>
  )
}
