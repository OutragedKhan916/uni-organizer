import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sideBySide, textOn, timeRange } from './week-layout'

describe('week layout', () => {
  it('splits the column only between events that overlap', () => {
    const placed = sideBySide([{ from: 660, to: 735 }, { from: 700, to: 800 }, { from: 840, to: 900 }])
    assert.deepEqual(placed.map((p) => [p.left, p.width]), [[0, 0.5], [0.5, 0.5], [0, 1]])
  })
  it('writes times the short way', () => {
    assert.equal(timeRange(660, 735), '11am – 12:15pm')
    assert.equal(timeRange(840, 1010), '2 – 4:50pm')
  })
  it('picks readable text', () => {
    assert.equal(textOn('#f6bf26'), '#111111')
    assert.equal(textOn('#3f51b5'), '#ffffff')
  })
})
