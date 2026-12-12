import test from 'node:test'
import assert from 'node:assert/strict'
import { stats, example, distribution } from './web/stats.mjs'
test('timing chart mirrors the same inclusive cutoffs in both directions', () => {
  const values = [-65, -64, -36, -16, 0, 16, 36, 64, 65]
  assert.deepEqual(
    distribution(values.map((MS) => ({ MS }))),
    [1, 1, 1, 3, 1, 1, 1],
  )
})
test('16 ms boundary, signed median, held bins', () => {
  const s = stats([-65, -64, -36, -16, 16, 17].map((MS) => ({ MS })))
  assert.deepEqual(s.counts, [2, 3, 1])
  assert.equal(s.median, -26)
  assert.deepEqual(s.held, ['16.7%', '16.7%', '16.7%'])
})
test('example totals and missing measurements', () => {
  assert.equal(stats(example().Players[0].Swaps).n, 642)
  assert.equal(stats([]).median, null)
  assert.equal(stats([]).pct[0], '—')
})
