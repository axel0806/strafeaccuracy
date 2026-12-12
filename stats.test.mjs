import { releaseLabel, impactValues } from './web/rating.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { comparisonBars, openings } from './web/report.mjs'
import { stats, example, distribution, byRound } from './web/stats.mjs'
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
test('match impact renders signed percentages and timing uncertainty', () => {
  const splits = example().Players[0].OpenRating
  assert.deepEqual(impactValues(splits.All), {
    rating: '1.18', swing: '+2.45%', kast: '77.3%',
    range: 'Possible KAST range 77.3% to 81.8%',
  })
  assert.equal(impactValues(splits.T).swing, '+5.20%')
  assert.equal(impactValues({ ...splits.CT, Swing: -0.003 }).swing, '0.00%')
  assert.equal(impactValues(splits.CT).range, '')
  assert.equal(impactValues(splits.CT).swing, '-0.85%')
})

test('round filters preserve empty rounds, overtime and timing boundaries', () => {
  const swaps = [
    { Round: 1, MS: -16, Direction: 'AD' },
    { Round: 1, MS: 16, Direction: 'DA' },
    { Round: 2, MS: -38, Direction: 'DA' },
    { Round: 25, MS: 24, Direction: 'AD' },
  ]
  const { rounds, all } = byRound(swaps, 26, 'AD')
  assert.equal(rounds.length, 26)
  assert.equal(rounds[0].number, 1)
  assert.equal(rounds[0].pct[0], '100.0%')
  assert.equal(rounds[1].n, 0)
  assert.equal(rounds[1].median, null)
  assert.equal(rounds[24].pct[2], '100.0%')
  assert.equal(rounds[25].items.length, 0)
  assert.deepEqual(all.counts, [1, 0, 1])
  assert.equal(all.median, 4)
  assert.equal(byRound(swaps, 24).rounds.length, 25)
})

test('chart totals agree with all 642 sample swaps in each direction filter', () => {
  const { Players, Rounds } = example()
  for (const dir of ['', 'AD', 'DA']) {
    const { rounds, all } = byRound(Players[0].Swaps, Rounds, dir)
    assert.equal(rounds.length, Rounds)
    for (const [i, total] of all.bins.entries())
      assert.equal(rounds.reduce((sum, r) => sum + r.bins[i], 0), total)
  }
})

test('T and CT share scales and negative Swing extends left of zero', () => {
  const scores = example().Players[0].OpenRating
  const [t, ct] = comparisonBars(scores, 'Swing')
  assert.equal(t.start, 50)
  assert.equal(t.width, 50)
  assert.ok(ct.start < 50)
  assert.equal(ct.start + ct.width, 50)
  assert.equal(comparisonBars(scores, 'KAST')[1].width, 70)
  const oneSide = { T: { Rounds: 10, Swing: 0 }, CT: { Rounds: 0 } }
  assert.deepEqual(comparisonBars(oneSide, 'Swing'), [
    { side: 'T', signed: true, start: 50, width: 0 },
  ])
  assert.match(openings({ Openings: 0, Moving: 0, Hits: 0 }), /No qualifying/)
})
