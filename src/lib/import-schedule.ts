import { weeklyEventId } from './calendar-plan'
import type { Data } from './types'

/**
 * Marks this semester's class times, office hours and open tasks as not sent, so calendar sync
 * sends them all again. Event IDs stay the same: nothing is doubled, and events deleted in Google return.
 */
export function resendSchedule(data: Data): Data {
  const current = data.courses.filter((c) => c.semester === data.settings.currentSemester)
  // A weekly event's ID is its kind, the slot number, then the course.
  const courses = new Set(current.map((c) => weeklyEventId('classes', c, 0).replace(/^ucl0c/, '')))
  const isCurrent = (id: string) => {
    const course = /^(?:ucl|uof)\d+c(.*)$/.exec(id)?.[1]
    return course !== undefined && courses.has(course)
  }
  const openTasks = new Set(data.tasks.filter((t) => !t.done && t.eventId).map((t) => t.eventId))
  const calendar = Object.fromEntries(Object.entries(data.calendar ?? {}).map(([id, entry]) =>
    [id, openTasks.has(id) || isCurrent(id) ? { ...entry, key: '' } : entry]))
  return { ...data, calendar }
}
