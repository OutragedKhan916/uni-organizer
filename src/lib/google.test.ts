import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { eventKey, templateLink, toEvent, unsynced } from './google'
import type { Task } from './types'

describe('toEvent', () => {
  it('treats the all-day end date as exclusive', () => {
    const e = toEvent({ id: '1', start: { date: '2026-12-30' }, end: { date: '2027-01-02' } })
    assert.deepEqual(e?.days, ['2026-12-30', '2026-12-31', '2027-01-01'])
  })
  it('keeps an event ending at midnight on one day', () => {
    const e = toEvent({ id: '2', start: { dateTime: '2026-12-01T22:00:00' }, end: { dateTime: '2026-12-02T00:00:00' } })
    assert.deepEqual(e?.days, ['2026-12-01'])
  })
  it('skips events with no start', () => {
    assert.equal(toEvent({ id: '3' }), null)
  })
})

describe('templateLink', () => {
  it('builds a one-day all-day event', () => {
    const url = new URL(templateLink('Quiz & lab', '2026-12-31', ''))
    assert.equal(url.searchParams.get('dates'), '20261231/20270101')
    assert.equal(url.searchParams.get('text'), 'Quiz & lab')
  })
})

describe('unsynced', () => {
  const task: Task = { id: '1', title: 'Lab', kind: 'todo', courseId: '', due: '2026-12-20', notes: '', done: false }
  const synced = { ...task, eventId: 'e', eventKey: eventKey(task) }
  it('lists new and edited dated tasks only', () => {
    const edited = { ...synced, id: '2', due: '2026-12-21' }
    const list = unsynced([task, synced, edited, { ...task, due: '' }, { ...task, done: true }])
    assert.deepEqual(list, [task, edited])
  })
})
