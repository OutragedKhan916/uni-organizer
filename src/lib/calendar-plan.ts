import { guessSemester, toKey } from './date'
import { semesterRank } from './gpa'
import { parseOfficeHours, type Slot } from './office-hours'
import type { Course, Data, Task } from './types'

/** Everything an event takes from its task. */
export const eventKey = (task: Task) => JSON.stringify([task.title, task.due, task.notes])

const safeId = (id: string) => id.toLowerCase().replace(/[^a-v0-9]/g, '')
/** Fixed per task and per office hours slot, so two devices cannot make two events for one thing. */
export const taskEventId = (task: Task) => task.eventId ?? `uo${safeId(task.id)}`
export const officeEventId = (course: Course, index: number) => `uoh${index}c${safeId(course.id)}`

/** Everything an office hours event shows, apart from the day the series starts. */
const officeKey = (c: Course, slot: Slot) =>
  JSON.stringify([slot, c.code, c.instructor, c.email, c.office, c.officeHours, c.room, c.schedule, c.notes])

export type Change =
  | { type: 'task'; id: string; task: Task }
  | { type: 'office'; id: string; course: Course; slot: Slot; key: string; from: string }
  | { type: 'delete'; id: string }

/**
 * What has to happen on Google Calendar so it matches the app. `data.calendar` lists the
 * events the app has put there; anything in it that the app no longer wants is deleted.
 */
export function planCalendar(data: Data, today: Date): Change[] {
  const sent = data.calendar ?? {}
  const wanted = new Set<string>()
  const changes: Change[] = []

  for (const task of data.tasks) {
    if (!task.due) continue
    const id = taskEventId(task)
    // A task finished before it ever reached the calendar does not need an event.
    if (!sent[id] && task.done) continue
    wanted.add(id)
    if (sent[id]?.key !== eventKey(task)) changes.push({ type: 'task', id, task })
  }

  const now = semesterRank(guessSemester(today))
  for (const course of data.courses) {
    const text = course.officeHours?.trim()
    if (!text) continue
    const slots = parseOfficeHours(text)
    // Hours that cannot be read leave the events as they were, rather than removing them.
    if (!slots) {
      Object.keys(sent).filter((id) => id.startsWith('uoh') && id.endsWith(`c${safeId(course.id)}`)).forEach((id) => wanted.add(id))
      continue
    }
    slots.forEach((slot, index) => {
      const id = officeEventId(course, index)
      // Past semesters get no new events, but the ones already there stay.
      if (!sent[id] && semesterRank(course.semester) < now) return
      wanted.add(id)
      const key = officeKey(course, slot)
      // The series keeps its first start, so an edit does not drop the weeks already passed.
      if (sent[id]?.key !== key) changes.push({ type: 'office', id, course, slot, key, from: sent[id]?.from ?? toKey(today) })
    })
  }

  const removals: Change[] = Object.keys(sent).filter((id) => !wanted.has(id)).map((id) => ({ type: 'delete', id }))
  return [...removals, ...changes]
}
