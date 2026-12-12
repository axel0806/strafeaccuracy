import { byRound, ms, rate } from './stats.mjs'
import { impactValues } from './rating.mjs'

const kinds = ['Perfect', 'Overlap', 'Gap']
const tones = ['green', 'red', 'gold']
const bucketKind = (i) => i < 3 ? 1 : i === 3 ? 0 : 2
const ranges = ['>64', '36–64', '16–36', '±16', '16–36', '36–64', '>64']

export function movement() {
  return `<section class="panel timing movement">
    <div class="row">
      <h2>Round breakdown</h2>
      <div role="group" aria-label="Filter movement by direction" class="switch">
        <button data-dir="">All swaps</button>
        <button data-dir="AD">A → D</button>
        <button data-dir="DA">D → A</button>
      </div>
    </div>
    <div class="plots">
      <div class="rounds-plot">
        <div class="round-readout" id="readout"></div>
        <div class="chart-area">
          <div class="scale" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div>
          <div class="chart-scroll"><div id="round-bars" role="group" aria-label="Select a round to inspect swap timing"></div></div>
        </div>
      </div>
      <div class="timing-plot">
        <div class="plot-title"><h3>Swap timing <small>(ms)</small></h3><span id="scope"></span></div>
        <div id="histogram"></div>
        <div class="axis"><span class="red">Overlap</span><span class="green">Perfect</span><span class="gold">Gap</span></div>
      </div>
    </div>
    <div class="plot-footer">
      <div id="selection" aria-live="polite"></div>
      <button id="clear-round" hidden>All rounds ×</button>
    </div>
    <details class="exact"><summary id="table-title">Round data</summary>
      <div class="scroll"><table id="round-table"></table></div>
    </details>
  </section>`
}

function bars(rounds) {
  return rounds.map((s) => {
    const summary = s.n
      ? kinds.map((label, i) => label + ' ' + s.pct[i]).join(', ') + ', median ' + ms(s.median)
      : 'No swaps'
    const title = `Round ${s.number}, ${s.n} swaps, ${summary}`
    return `<button class="round" data-round="${s.number}" aria-label="${title}" aria-pressed="false">
      <span class="stack" aria-hidden="true">${s.n ? s.counts.map((n, i) =>
        `<i class="${tones[i]}" style="height:${100 * n / s.n}%"></i>`
      ).join('') : ''}</span>
      <span>${s.number}</span></button>`
  }).join('')
}

function readout(s) {
  return `<b>${s.number ? 'R' + s.number : 'Match'}</b>${kinds.map((label, i) =>
    `<span class="${tones[i]}"><i></i>${label} <strong>${s.pct[i]}</strong></span>`
  ).join('')}`
}

// Keep each bucket in place across filters so a change can animate from its last value.
function updateHistogram(chart, s) {
  if (!s.n) {
    chart.innerHTML = '<p>No swaps in this selection.</p>'
    return
  }
  if (chart.childElementCount !== ranges.length) {
    chart.innerHTML = ranges.map((label, i) => {
      const tone = tones[bucketKind(i)]
      return `<div class="bucket ${tone}" role="img"><b></b><i></i><small>${label}</small></div>`
    }).join('')
  }
  s.bins.forEach((n, i) => {
    const bucket = chart.children[i]
    const kind = bucketKind(i)
    const pct = rate(n, s.n)
    bucket.title = `${kinds[kind]} ${ranges[i]} ms, ${n} of ${s.n} swaps`
    bucket.setAttribute('aria-label', bucket.title + ', ' + pct)
    bucket.querySelector('b').textContent = pct
    bucket.querySelector('i').style.height = 152 * n / s.n + 'px'
  })
}

function dataTable(rounds, selected) {
  const headers = selected
    ? ['Swap', 'Direction', 'Timing', 'Result']
    : ['Round', 'Swaps', ...kinds, 'Median']
  const rows = selected
    ? selected.items.map((item, i) => {
      const k = item.MS < -16 ? 1 : item.MS > 16 ? 2 : 0
      return [i + 1, item.Direction === 'AD' ? 'A → D' : 'D → A', ms(item.MS),
        `<span class="${tones[k]}">${kinds[k]}</span>`]
    })
    : rounds.map((s) => [s.number, s.n, ...s.pct, ms(s.median)])
  return `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((row) => `<tr>${row.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody>`
}

export function setupMovement(root, swaps, roundCount) {
  const find = (selector) => root.querySelector(selector)
  const directions = root.querySelectorAll('[data-dir]')
  const chart = find('#round-bars')
  const clear = find('#clear-round')
  const exact = find('.exact')
  let series, selected

  function preview(s) {
    find('#readout').innerHTML = readout(s)
  }

  function showTable() {
    if (exact.open && exact.isConnected)
      exact.querySelector('table').innerHTML = dataTable(series.rounds, selected)
  }

  function select(round) {
    selected = round
    const s = selected || series.all
    for (const button of chart.children)
      button.setAttribute('aria-pressed', String(Number(button.dataset.round) === selected?.number))
    preview(s)
    clear.hidden = !selected
    find('#scope').textContent = selected ? 'Round ' + s.number : 'All rounds'
    updateHistogram(find('#histogram'), s)
    const name = selected ? 'Round ' + s.number : 'All rounds'
    find('#selection').innerHTML = `<strong>${name}</strong> · ${s.n} swaps · Median ${ms(s.median)}` +
      (selected ? '' : '<span>Select a column to inspect a round.</span>')
    find('#table-title').textContent = selected ? 'Swaps in round ' + s.number : 'Round data'
    exact.hidden = !s.n
    showTable()
  }

  function draw(dir) {
    for (const b of directions) b.setAttribute('aria-pressed', String(b.dataset.dir === dir))
    series = byRound(swaps, roundCount, dir)
    chart.style.setProperty('--columns', Math.min(12, series.rounds.length))
    chart.innerHTML = bars(series.rounds)
    for (const b of chart.children) {
      const s = series.rounds[Number(b.dataset.round) - 1]
      b.onmouseenter = b.onfocus = () => preview(s)
      b.onmouseleave = b.onblur = () => preview(selected || series.all)
      b.onclick = () => select(selected === s ? null : s)
      b.onkeydown = (e) => {
        if (e.key === 'Escape') select(null)
        const next = {
          ArrowRight: b.nextElementSibling,
          ArrowLeft: b.previousElementSibling,
          Home: chart.firstElementChild,
          End: chart.lastElementChild,
        }[e.key]
        if (next) {
          e.preventDefault()
          next.focus()
        }
      }
    }
    select(selected && series.rounds[selected.number - 1])
  }

  clear.onclick = () => select(null)
  exact.ontoggle = showTable
  directions.forEach((b) => (b.onclick = () => draw(b.dataset.dir)))
  draw('')
}

const metrics = [
  ['Rating', 'Rating', 'rating'],
  ['Round Swing', 'Swing', 'swing'],
  ['KAST', 'KAST', 'kast'],
]

// Each pair uses one domain. Swing diverges around zero, KAST spans 0–100%.
export function comparisonBars(scores, metric) {
  const sides = ['T', 'CT'].filter((s) => scores[s]?.Rounds)
  const values = sides.map((s) => scores[s][metric])
  const extent = Math.max(1, ...values.map(Math.abs))
  const signed = metric === 'Swing' || values.some((v) => v < 0)
  const unit = signed ? 50 / extent : metric === 'KAST' ? 1 : 100 / Math.max(2, extent)
  return sides.map((side, i) => ({
    side, signed,
    start: (signed ? 50 : 0) + Math.min(0, values[i] * unit),
    width: Math.abs(values[i]) * unit,
  }))
}

export function setupImpact(root, scores, sampleReport) {
  if (!scores) return
  const buttons = root.querySelectorAll('[data-side]')
  function draw(side) {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.side === side)))
    const score = scores[side]
    const values = impactValues(score)
    const cells = metrics.map(([label, metric, key]) => {
      const bars = comparisonBars(scores, metric).map((b) =>
        `<span class="side-value" data-team="${b.side}" data-active="${side === 'All' || side === b.side}">
         ${b.side}<span class="track ${b.signed ? 'diverging' : ''}"><i style="left:${b.start}%;width:${b.width}%"></i></span>
         <b>${impactValues(scores[b.side])[key]}</b></span>`
      ).join('')
      return `<div><dt>${label}</dt><dd><strong>${values[key]}</strong><span class="side-bars">${bars}</span></dd></div>`
    })
    root.querySelector('#impact-values').innerHTML = `<dl>${cells.join('')}</dl>
    <p>${sampleReport ? 'Illustrative data' : 'Independent estimates'} for ${Number(score.Rounds)} rounds. ${values.range ? values.range + '.' : ''}</p>`
  }
  buttons.forEach((b) => (b.onclick = () => draw(b.dataset.side)))
  draw('All')
}

export function openings(player) {
  const n = Number(player.Openings)
  const bars = [['Run and gun', Number(player.Moving)], ['First bullet hit', Number(player.Hits)]].map(
    ([label, count]) => `<div><div class="row"><span>${label}</span><b>${rate(count, n)}</b></div>
      <div class="track"><i style="width:${n ? 100 * count / n : 0}%"></i></div>
      <small>${Number(count)} of ${Number(n)} openings</small></div>`
  )
  return `<section class="panel timing rifle">
    <h2>Rifle openings <small>Estimated</small></h2>
    ${n ? `<div class="rifle-bars">${bars.join('')}</div>` : '<p>No qualifying rifle openings.</p>'}
    <details><summary>How openings are counted</summary>
    <p>Grounded AK-47 and M4 shots count after a 500 ms pause with W and S released. Movement above 80 units per second counts as running. Enemy damage within two ticks counts as a hit.</p></details>
  </section>`
}
