import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { eventKey, planCalendar, type Change } from './calendar-plan'
import { courseColor, nextColor } from './colors'
import { weeklyEvent } from './google'
import { parseData } from './store'
import type { Data } from './types'

const TODAY = new Date(2026, 8, 1)
const data = (over: Record<string, unknown>) => parseData({ version: 1, courses: [], tasks: [], ...over })
const task = { id: 't1', title: 'Lab', kind: 'todo', courseId: '', due: '2026-12-20', notes: '', done: false }
const course = { id: 'c1', code: 'ABC 101', credits: 3, semester: 'Fall 2026', officeHours: 'TR 2-3 pm; Mon 1-2 pm' }
const settings = { terms: { 'Fall 2026': { start: '2026-08-25', end: '2026-11-26' } } }
const summary = (d: Data) => planCalendar(d, TODAY).map((c) => `${c.type} ${c.id}`)
const recorded = (changes: Change[]) =>
  Object.fromEntries(changes.flatMap((c) => (c.type === 'weekly' ? [[c.id, { key: c.key, from: c.from, cal: c.cal }]] : [])))

describe('planCalendar', () => {
  it('adds new dated tasks and leaves unchanged ones alone', () => {
    assert.deepEqual(summary(data({ tasks: [task, { ...task, id: 't2', due: '' }, { ...task, id: 't3', done: true }] })), ['task uot1'])
    assert.deepEqual(summary(data({ tasks: [task], calendar: { uot1: { key: eventKey(task as never) } } })), [])
  })
  it('updates an edited task and removes a deleted or undated one', () => {
    const calendar = { uot1: { key: 'old' }, uogone: { key: 'x' } }
    assert.deepEqual(summary(data({ tasks: [task], calendar })), ['delete uogone', 'task uot1'])
    assert.deepEqual(summary(data({ tasks: [{ ...task, due: '' }], calendar })), ['delete uot1', 'delete uogone'])
  })
  it('remembers events sent before this list existed, so deleting still removes them', () => {
    const loaded = data({ tasks: [{ ...task, eventId: 'abc', eventKey: eventKey(task as never) }] })
    assert.deepEqual(summary(loaded), [])
    assert.deepEqual(summary({ ...loaded, tasks: [] }), ['delete abc'])
  })
  it('keeps office hours in step with the course', () => {
    const added = planCalendar(data({ courses: [course] }), TODAY)
    assert.deepEqual(added.map((c) => c.id), ['uof0cc1', 'uof1cc1'])
    const calendar = recorded(added)
    assert.deepEqual(summary(data({ courses: [course], calendar })), [])
    assert.deepEqual(summary(data({ courses: [{ ...course, officeHours: 'TR 2-3 pm' }], calendar })), ['delete uof1cc1', 'weekly uof0cc1'])
    assert.deepEqual(summary(data({ courses: [{ ...course, color: '11' }], calendar })), ['weekly uof0cc1', 'weekly uof1cc1'])
    assert.deepEqual(summary(data({ courses: [{ ...course, officeHours: 'ask me' }], calendar })), [])
    assert.deepEqual(planCalendar(data({ calendar }), TODAY)[0], { type: 'delete', id: 'uof0cc1', cal: 'office' })
  })
  it('adds classes only once the semester has dates', () => {
    const withClass = { ...course, officeHours: '', schedule: 'Tue, Thu 11:00 am - 12:15 pm' }
    assert.deepEqual(summary(data({ courses: [withClass] })), [])
    const [first] = planCalendar(data({ courses: [withClass], settings }), TODAY)
    assert.ok(first.type === 'weekly')
    assert.deepEqual([first.cal, first.from, first.until, first.slot.days], ['classes', '2026-08-25', '2026-11-26', [2, 4]])
  })
  it('keeps the first start date and adds nothing for a past semester', () => {
    const [first] = planCalendar(data({ courses: [course], calendar: { uof0cc1: { key: 'old', from: '2026-08-25', cal: 'office' } } }), TODAY)
    assert.equal(first.type === 'weekly' && first.from, '2026-08-25')
    assert.deepEqual(summary(data({ courses: [{ ...course, semester: 'Spring 2026' }] })), [])
  })
})

describe('weekly events', () => {
  const full = data({ courses: [{ ...course, color: '3', room: 'Hall 1' }] }).courses[0]
  const slot = { days: [2, 4], start: '11:00', end: '12:15' }
  it('runs to the last day of the semester in the course colour', () => {
    const event = weeklyEvent('classes', full, slot, '2026-08-23', '2026-11-26', 'Asia/Dubai')
    assert.deepEqual([event?.summary, event?.location, event?.colorId], ['ABC 101', 'Hall 1', '3'])
    assert.equal(event?.start.dateTime, '2026-08-25T11:00:00')
    assert.deepEqual(event?.recurrence, ['RRULE:FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261126T235959Z'])
  })
  it('gives nothing when no class falls inside the dates', () => {
    assert.equal(weeklyEvent('classes', full, slot, '2026-08-28', '2026-08-30', 'Asia/Dubai'), null)
  })
  it('hands out an unused colour', () => {
    assert.notEqual(nextColor([full]), courseColor(full))
  })
})
