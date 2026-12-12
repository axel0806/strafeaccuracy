import { releaseLabel, impactValues } from './web/rating.mjs'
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

test('release label distinguishes offline, unknown and newer releases', () => {
  const installed = '1.0.0'
  assert.match(releaseLabel({ installed, latest: installed }), /Up to date/)
  assert.match(releaseLabel({ installed, latest: '1.1.0' }), /Latest 1.1.0/)
  assert.match(releaseLabel({ installed }), /Check unavailable/)
  assert.match(releaseLabel({ installed, offline: true }), /Offline/)
})
test('match impact renders signed points and timing uncertainty', () => {
  const splits = example().Players[0].OpenRating
  assert.deepEqual(impactValues(splits.All), {
    rating: '1.18', swing: '+2.45 pp', kast: '77.3%',
    range: 'Possible KAST range 77.3% to 81.8%',
  })
  assert.equal(impactValues(splits.CT).range, '')
  assert.equal(impactValues(splits.CT).swing, '-0.85 pp')
})
