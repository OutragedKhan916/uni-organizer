import { courseColor } from './colors'
import { guessSemester, toKey } from './date'
import { semesterRank } from './gpa'
import { parseOfficeHours, type Slot } from './office-hours'
import type { Course, Data, Task } from './types'

/** Everything an event takes from its task. */
export const eventKey = (task: Task) => JSON.stringify([task.title, task.due, task.notes])

/** The two calendars the app makes, so each can be switched on and off in Google Calendar. */
export type CalendarKind = 'classes' | 'office'
export const CALENDAR_NAMES: Record<CalendarKind, string> = { classes: 'Class schedule', office: 'Office hours' }

const safeId = (id: string) => id.toLowerCase().replace(/[^a-v0-9]/g, '')
const PREFIX: Record<CalendarKind, string> = { classes: 'ucl', office: 'uof' }
/** Fixed per task and per weekly slot, so two devices cannot make two events for one thing. */
export const taskEventId = (task: Task) => task.eventId ?? `uo${safeId(task.id)}`
export const weeklyEventId = (kind: CalendarKind, course: Course, index: number) => `${PREFIX[kind]}${index}c${safeId(course.id)}`

export type Change =
  | { type: 'task'; id: string; task: Task }
  | { type: 'weekly'; id: string; cal: CalendarKind; course: Course; slot: Slot; key: string; from: string; until?: string }
  /** `cal` is missing for events on the main calendar. */
  | { type: 'delete'; id: string; cal?: CalendarKind }

/**
 * What has to happen on Google Calendar so it matches the app. `data.calendar` lists the
 * events the app has put there; anything in it that the app no longer wants is deleted.
 */
export function planCalendar(data: Data, today: Date): Change[] {
  const sent = data.calendar ?? {}
  const wanted = new Set<string>()
  const tasks: Change[] = []
  const weekly: Change[] = []

  for (const task of data.tasks) {
    if (!task.due) continue
    const id = taskEventId(task)
    // A task finished before it ever reached the calendar does not need an event.
    if (!sent[id] && task.done) continue
    wanted.add(id)
    if (sent[id]?.key !== eventKey(task)) tasks.push({ type: 'task', id, task })
  }

  const now = semesterRank(guessSemester(today))
  for (const course of data.courses) {
    const term = data.settings.terms?.[course.semester]
    for (const cal of ['classes', 'office'] as const) {
      const text = (cal === 'classes' ? course.schedule : course.officeHours)?.trim()
      // Classes need the semester's dates; without them they would repeat into the break.
      if (!text || (cal === 'classes' && !term)) continue
      const slots = parseOfficeHours(text)
      // Times that cannot be read leave the events as they were, rather than removing them.
      if (!slots) {
        Object.keys(sent).filter((id) => id.startsWith(PREFIX[cal]) && id.endsWith(`c${safeId(course.id)}`)).forEach((id) => wanted.add(id))
        continue
      }
      slots.forEach((slot, index) => {
        const id = weeklyEventId(cal, course, index)
        // Past semesters get no new events, but the ones already there stay.
        if (!sent[id] && semesterRank(course.semester) < now) return
        wanted.add(id)
        const key = JSON.stringify([
          slot, term, courseColor(course), course.code, course.instructor,
          ...(cal === 'office' ? [course.email, course.office, course.officeHours] : [course.name, course.room]),
        ])
        // Without semester dates the series keeps its first start, so an edit does not drop weeks already passed.
        const from = term?.start ?? sent[id]?.from ?? toKey(today)
        if (sent[id]?.key !== key) weekly.push({ type: 'weekly', id, cal, course, slot, key, from, until: term?.end })
      })
    }
  }

  const removals: Change[] = Object.keys(sent).filter((id) => !wanted.has(id)).map((id) => ({ type: 'delete', id, cal: sent[id].cal }))
  return [...removals, ...tasks, ...weekly]
}
