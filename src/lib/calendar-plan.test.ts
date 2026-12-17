import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { eventKey, planCalendar } from './calendar-plan'
import { parseData } from './store'
import type { Data } from './types'

const TODAY = new Date(2026, 8, 1)
const data = (over: Record<string, unknown>) => parseData({ version: 1, courses: [], tasks: [], ...over })
const task = { id: 't1', title: 'Lab', kind: 'todo', courseId: '', due: '2026-12-20', notes: '', done: false }
const course = { id: 'c1', code: 'ABC 101', credits: 3, semester: 'Fall 2026', officeHours: 'TR 2-3 pm; Mon 1-2 pm' }
const summary = (d: Data) => planCalendar(d, TODAY).map((c) => `${c.type} ${c.id}`)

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
    assert.deepEqual(added.map((c) => c.id), ['uoh0cc1', 'uoh1cc1'])
    const calendar = Object.fromEntries(added.map((c) => [c.id, c.type === 'office' ? { key: c.key, from: c.from } : { key: '' }]))
    assert.deepEqual(summary(data({ courses: [course], calendar })), [])
    assert.deepEqual(summary(data({ courses: [{ ...course, officeHours: 'TR 2-3 pm' }], calendar })), ['delete uoh1cc1', 'office uoh0cc1'])
    assert.deepEqual(summary(data({ courses: [{ ...course, officeHours: 'ask me' }], calendar })), [])
    assert.deepEqual(summary(data({ calendar })), ['delete uoh0cc1', 'delete uoh1cc1'])
  })
  it('keeps the first start date and adds nothing for a past semester', () => {
    const [first] = planCalendar(data({ courses: [course], calendar: { uoh0cc1: { key: 'old', from: '2026-08-25' } } }), TODAY)
    assert.equal(first.type === 'office' && first.from, '2026-08-25')
    assert.deepEqual(summary(data({ courses: [{ ...course, semester: 'Spring 2026' }] })), [])
  })
})
