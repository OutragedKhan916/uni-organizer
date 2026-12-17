import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseOfficeHours } from './office-hours'

describe('parseOfficeHours', () => {
  it('reads days and a shared pm', () => {
    assert.deepEqual(parseOfficeHours('Sun & Tue 2–3 pm'), [{ days: [0, 2], start: '14:00', end: '15:00' }])
  })
  it('starts in the morning when the range crosses noon', () => {
    assert.deepEqual(parseOfficeHours('Monday 11-1pm'), [{ days: [1], start: '11:00', end: '13:00' }])
  })
  it('reads day ranges, 24-hour times and several parts', () => {
    assert.deepEqual(parseOfficeHours('Sun-Tue 14:00-15:30; Thu 10:30am to 12pm'), [
      { days: [0, 1, 2], start: '14:00', end: '15:30' },
      { days: [4], start: '10:30', end: '12:00' },
    ])
  })
  it('takes bare small hours as the afternoon', () => {
    assert.deepEqual(parseOfficeHours('Wed 2-4'), [{ days: [3], start: '14:00', end: '16:00' }])
  })
  it('reads university day letters', () => {
    assert.deepEqual(parseOfficeHours('TR: 12:30 – 01:45 pm'), [{ days: [2, 4], start: '12:30', end: '13:45' }])
    assert.deepEqual(parseOfficeHours('MWF 10-11 am; U 1-2'), [
      { days: [1, 3, 5], start: '10:00', end: '11:00' },
      { days: [0], start: '13:00', end: '14:00' },
    ])
  })
  it('refuses text without a day or a time', () => {
    assert.equal(parseOfficeHours('By appointment'), null)
    assert.equal(parseOfficeHours('2-3 pm'), null)
    assert.equal(parseOfficeHours('Sun 3-2 pm; Mon 1-2'), null)
    assert.equal(parseOfficeHours(''), null)
  })
})
