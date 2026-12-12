// The local build stays usable even if GitHub is unreachable.
export function releaseLabel({ installed, latest, offline }) {
  const name = 'OpenRating ' + installed
  if (offline) return name + ' · Offline'
  if (!latest) return name + ' · Check unavailable'
  if (installed === latest) return name + ' · Up to date'
  return name + ' · Latest ' + latest
}

export function impactValues(score) {
  const { Rating, Swing, KAST, MinKAST, MaxKAST } = score
  // OpenRating already scales each player's average probability change by 100.
  const swing = Swing.toFixed(2).replace('-0.00', '0.00')
  return {
    rating: Rating.toFixed(2),
    swing: (Number(swing) > 0 ? '+' : '') + swing + '%',
    kast: KAST.toFixed(1) + '%',
    range: MinKAST < MaxKAST
      ? 'Possible KAST range ' + MinKAST.toFixed(1) + '% to ' + MaxKAST.toFixed(1) + '%'
      : '',
  }
}
