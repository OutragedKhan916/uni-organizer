import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { planCalendar } from './calendar-plan'
import { resendSchedule } from './import-schedule'
import { parseData } from './store'
import type { Data } from './types'

const TODAY = new Date(2026, 8, 1)
const course = (id: string, semester: string) => ({ id, code: id, semester, officeHours: 'TR 2-3 pm', schedule: 'MW 9-10 am' })
const start = parseData({
  version: 1,
  courses: [course('now', 'Fall 2026'), course('old', 'Spring 2026')],
  tasks: [
    { id: 't1', title: 'Lab', due: '2026-10-01', done: false },
    { id: 't2', title: 'Done', due: '2026-10-02', done: true },
  ],
  settings: { currentSemester: 'Fall 2026', terms: { 'Fall 2026': { start: '2026-08-25', end: '2026-11-26' } } },
})
/** The record sync would hold once everything had been sent. */
function sent(data: Data): Data {
  const calendar = Object.fromEntries(planCalendar({ ...data, tasks: data.tasks.map((t) => ({ ...t, done: false })) }, TODAY)
    .flatMap((c) => (c.type === 'weekly' ? [[c.id, { key: c.key, from: c.from, cal: c.cal }]] : c.type === 'task' ? [[c.id, { key: JSON.stringify([c.task.title, c.task.due, c.task.notes]) }]] : [])))
  return { ...data, calendar: { ...calendar, uof0cold: { key: 'x', cal: 'office' } }, tasks: data.tasks.map((t) => ({ ...t, eventId: `uo${t.id}` })) }
}

describe('resendSchedule', () => {
  it('sends this semester and open tasks again under the same IDs, and nothing else', () => {
    const synced = sent(start)
    const before = planCalendar(synced, TODAY).map((c) => c.id)
    const after = planCalendar(resendSchedule(synced), TODAY).map((c) => c.id).filter((id) => !before.includes(id))
    assert.deepEqual(after.sort(), ['ucl0cno', 'uof0cno', 'uot1'])
  })
})
