export const rate = (n, total) =>
  total ? ((100 * n) / total).toFixed(1) + '%' : '—'
export const ms = (n) =>
  n == null
    ? '—'
    : (n < 0 ? '−' : n > 0 ? '+' : '') + Math.abs(n).toFixed(1) + ' ms'
export function distribution(swaps) {
  const counts = Array(7).fill(0)
  for (const { MS } of swaps) {
    const time = Math.abs(MS)
    const distance = time > 64 ? 3 : time > 36 ? 2 : time > 16 ? 1 : 0
    counts[3 + Math.sign(MS) * distance]++
  }
  return counts
}
export function stats(swaps) {
  const values = swaps.map((s) => s.MS).sort((a, b) => a - b)
  const n = values.length,
    mid = Math.floor(n / 2)
  const median = n ? (values[mid] + values[Math.floor((n - 1) / 2)]) / 2 : null
  const bins = distribution(swaps)
  const counts = [
    bins[3],
    bins[0] + bins[1] + bins[2],
    bins[4] + bins[5] + bins[6],
  ]
  return {
    n,
    median,
    counts,
    pct: counts.map((v) => rate(v, n)),
    held: bins
      .slice(0, 3)
      .reverse()
      .map((v) => rate(v, n)),
  }
}

// Deterministic illustrative data, never written to match history.
export function example() {
  const Swaps = []
  for (const [Direction, perfect, overlap, gap] of [
    ['AD', 241, 75, 12],
    ['DA', 213, 88, 13],
  ]) {
    const times = []
    for (let i = 0; i < perfect; i++)
      times.push(-15.9 + 31.8 * (i / perfect) ** 1.55)
    for (let i = 0; i < overlap; i++) times.push(-17 - (i % 28) ** 1.2)
    for (let i = 0; i < gap; i++) times.push(18 + i * 3)
    times.forEach((MS, i) =>
      Swaps.push({
        Direction,
        MS,
        Round: 1 + ((i * 13 + Math.floor(i / 17)) % 22),
      }),
    )
  }
  return {
    Map: 'de_mirage',
    Rounds: 22,
    OpenRatingVersion: '1.0.0',
    Players: [{
      Name: 'Example', Swaps, Openings: 48, Moving: 7, Hits: 20,
      OpenRating: {
        All: { Rounds: 22, Rating: 1.18, Swing: 2.45, KAST: 77.27, MinKAST: 77.27, MaxKAST: 81.82 },
        T: { Rounds: 12, Rating: 1.38, Swing: 5.2, KAST: 83.33, MinKAST: 83.33, MaxKAST: 91.67 },
        CT: { Rounds: 10, Rating: 0.94, Swing: -0.85, KAST: 70, MinKAST: 70, MaxKAST: 70 },
      },
    }],
  }
}
