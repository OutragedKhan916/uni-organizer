import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { decodeShare, encodeShare, moveTo, showScore, storeScore } from './course-edit'
import type { Course } from './types'

const ids = (list: { id: string }[]) => list.map((x) => x.id).join('')

describe('moveTo', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  it('moves a row up or down', () => {
    assert.equal(ids(moveTo(list, 'a', 'c')), 'bca')
    assert.equal(ids(moveTo(list, 'c', 'a')), 'cab')
  })
  it('ignores a row that is not there', () => assert.equal(moveTo(list, 'z', 'a'), list))
})

describe('score views', () => {
  it('converts between percent and points both ways', () => {
    assert.equal(showScore(80, 25, false, 'pts'), 20)
    assert.equal(storeScore(20, 25, false, 'pts'), 80)
    assert.equal(showScore(20, 25, true, 'pct'), 80)
    assert.equal(storeScore(80, 25, true, 'pct'), 20)
  })
  it('leaves blanks and weightless items alone', () => {
    assert.equal(showScore(null, 25, false, 'pts'), null)
    assert.equal(storeScore(7, 0, false, 'pts'), 7)
  })
})

describe('sharing a course', () => {
  const course: Course = {
    id: 'x', code: 'MTH 213', name: 'Équations', credits: 3, semester: 'Fall 2026', instructor: 'Private', room: '', schedule: '', notes: 'secret',
    finalLetter: 'A', basis: 'percent', totalPoints: 100, scheme: [], bonus: 2,
    assessments: [{ id: 'h', name: 'Homework', weight: 10, score: null, items: [90, null], drop: 1 }, { id: 'f', name: 'Final', weight: 30, score: 84 }],
  }
  let n = 0
  const copy = decodeShare(encodeShare(course), 'Spring 2027', () => `id${++n}`)!
  it('keeps the setup', () => {
    assert.equal(copy.name, 'Équations')
    assert.equal(copy.semester, 'Spring 2027')
    assert.deepEqual(copy.assessments.map((a) => [a.name, a.weight, a.items?.length ?? 0]), [['Homework', 10, 2], ['Final', 30, 0]])
  })
  it('leaves out scores, bonus, final grade and notes', () => {
    assert.deepEqual(copy.assessments[0].items, [null, null])
    assert.equal(copy.assessments[1].score, null)
    assert.equal(copy.finalLetter, '')
    assert.equal(copy.notes, '')
    assert.equal(copy.bonus, undefined)
  })
  it('rejects a damaged link', () => assert.equal(decodeShare('not-a-course', 'Fall 2026', () => 'i'), null))
})
