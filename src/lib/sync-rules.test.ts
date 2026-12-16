import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { emptyData } from './store'
import { hasContent, hashOf } from './sync-rules'

describe('hashOf', () => {
  it('differs when the text differs', () => {
    assert.notEqual(hashOf('{"a":1}'), hashOf('{"a":2}'))
    assert.equal(hashOf('same'), hashOf('same'))
  })
})

describe('hasContent', () => {
  it('is false for a fresh account', () => {
    assert.equal(hasContent(emptyData()), false)
  })
  it('is true once there is a course, a task or earlier credits', () => {
    const withCredits = emptyData()
    withCredits.settings.transferCredits = 12
    assert.equal(hasContent(withCredits), true)
    const withTask = emptyData()
    withTask.tasks.push({ id: 't', title: 'x', kind: 'todo', courseId: '', due: '', notes: '', done: false })
    assert.equal(hasContent(withTask), true)
  })
})
