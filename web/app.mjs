import { releaseLabel } from './rating.mjs'
import { movement, setupMovement, setupImpact, openings } from './report.mjs'
import { stats, example, ms } from './stats.mjs'
const $ = (s) => document.querySelector(s)
const main = $('main'),
  dialog = $('dialog'),
  file = $('#file')
const paths = {
  history: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v5l3 2"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14m0 3h.01"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  upload:
    '<path d="M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 002 2h12a2 2 0 002-2v-5"/>',
  folder: '<path d="M3 19V5q0-2 2-2h5l3 3h6q2 0 2 2v2M3 19l3-9h16l-3 10H4Z"/>',
  shield:
    '<path d="M12 2q4 3 9 3v6q0 7-9 11Q3 18 3 11V5q5 0 9-3Zm-4 9 3 3 5-5"/>',
  chart: '<path d="M4 20v-6m7 6V4m7 16V9" stroke-width="3"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  target:
    '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
  clock:
    '<circle cx="12" cy="13" r="8"/><path d="M10 2h4m-2 3V2m0 11 3-4m3-2 2-2"/>',
  swap: '<path d="M2 7h19l-5-5m6 15H3l5 5"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  overlap: '<circle cx="9" cy="12" r="7"/><circle cx="15" cy="12" r="7"/>',
  gap: '<path d="M8 5H3v14h5m8-14h5v14h-5M8 12h8"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M3 20h18"/>',
}
const icon = (k) =>
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  paths[k] +
  '</svg>'
document
  .querySelectorAll('[data-icon]')
  .forEach((i) => (i.outerHTML = icon(i.dataset.icon)))
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const mapName = (r) =>
  esc(
    r.Map?.replace(/^de_/, '').replace(/^./, (s) => s.toUpperCase()) ||
      'Unknown map',
  )
async function checkOpenRating() {
  const link = $('#release')
  try {
    const res = await fetch('/api/openrating')
    if (!res.ok) throw Error()
    const status = await res.json()
    link.textContent = releaseLabel(status)
    if (status.latest)
      link.dataset.current = String(status.installed === status.latest)
  } catch {
    link.textContent = 'OpenRating releases'
  }
}
checkOpenRating()
const sample = example()
let history = []
try {
  history = JSON.parse(localStorage.getItem('strafe-history') || '[]')
} catch {}
function save() {
  try {
    localStorage.setItem('strafe-history', JSON.stringify(history))
    return true
  } catch {
    return false
  }
}
function modal(title, body) {
  $('dialog h2').textContent = title
  $('#body').innerHTML = body
  if (!dialog.open) dialog.showModal()
}
$('#close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
const help = `<h3>1. Choose a CS2 demo</h3><p>Download a replay from a FACEIT match room. Drop the .dem, .dem.zst or .dem.gz file here. The replay must include player commands.</p>
<h3>2. Select your player</h3><p>Choose your in-game name to open the report. You can switch players from the report or reopen the match in History.</p>
<h3>3. Read your key swaps</h3><p>Each A → D or D → A reversal starts on one key and ends on the other. We ignore transitions longer than 250 ms, freeze time, warmup and time after a round ends.</p>
<p><b class="green">Perfect</b> means you switched within ±16 ms. <b class="red">Overlap</b> means both keys stayed down longer than 16 ms. A <b class="gold">gap</b> means neither was held for more than 16 ms.</p>
<p>Select a round in the chart to see its timing distribution and individual swaps. Select it again to return to the whole match.</p>
<p>Median swap is the middle signed time across swaps. Negative times show overlap, positive times show a gap.</p>`
$('#help').onclick = () => modal('How it works', help)
$('#privacy').onclick = () =>
  modal(
    'Your data',
    `<p>This local app processes replays on this computer. The parser reads the file without saving a copy. No Steam sign-in is required.</p><p>The app checks GitHub once per server session for the latest OpenRating release. This request contains no match or player data. Set STRAFEACCURACY_OFFLINE=1 before starting to disable it.</p><p>History stores the last 10 reports in this browser, including player names, timings and file names. You can remove individual reports from History.</p>`,
  )
const labels = ['Perfect', 'Overlap', 'Gap'],
  colors = ['green', 'red', 'gold']
function breakdown(player, heading) {
  const all = stats(player.Swaps)
  return (
    `<div class="breakdown"><div class="row"><${heading}>By direction</${heading}><div class="summary"><span>${icon('swap')} ${all.n.toLocaleString()} swaps</span><span>${icon('clock')} ${ms(all.median)} median</span></div></div>` +
    ['AD', 'DA']
      .map((dir) => {
        const s = stats(player.Swaps.filter((x) => x.Direction === dir))
        return `<div class="barrow"><div class="keys"><kbd>${dir[0]}</kbd>${icon('arrow')}<kbd>${dir[1]}</kbd></div><div class="bar">${s.counts.map((n, i) => (n ? `<span aria-label="${labels[i]} ${s.pct[i]}" title="${labels[i]} · ${s.pct[i]} · ${n} swaps" class="${colors[i]}" style="width:${(n / s.n) * 100}%">${n / s.n > 0.095 ? s.pct[i] : ''}</span>` : '')).join('')}</div><small>${s.n} swaps</small></div>`
      })
      .join('') +
    '</div>'
  )
}
function panel(p, heading = 'h2') {
  const s = stats(p.Swaps)
  const end = (i) =>
    s.n ? (360 * s.counts.slice(0, i).reduce((a, b) => a + b, 0)) / s.n : 0
  return `<div class="panel dashboard">
 <div class="overview">
 <div class="ring" style="--perfect:${end(1)}deg;--overlap:${end(2)}deg">
 <div><strong>${s.pct[0]}</strong><small>Perfect</small></div></div>
 <div class="totals">${labels.map((l, i) => `<div class="${colors[i]}"><em></em><span>${l}</span><b>${s.pct[i]}</b></div>`).join('')}</div>
 </div>
 ${breakdown(p, heading)}
 </div>`
}
function home() {
  main.innerHTML = `<section class="hero" data-enter>
 <div class="art"><div class="grid"></div><img src="keys.webp" alt=""><b></b><b></b><b></b><b></b></div>
 <div class="intro"><div class="eyebrow">Counter-Strike 2</div>
 <h1>Counter-strafe<br><span>analyzer</span></h1>
 <p>Drop in a CS2 demo to see how precisely you switch between A and D, down to the millisecond.</p>
 <div id="drop"><div class="uploadIcon">${icon('upload')}</div><div><strong>Drop your demo here</strong><small>.dem, .dem.zst or .dem.gz <span>·</span> Up to 450 MB</small></div><button class="primary" id="browse">Choose demo ${icon('arrow')}</button></div>
 <div class="local">${icon('shield')}Your demo stays on this device</div></div></section>
 <section class="sample"><div class="row"><h2>${icon('chart')}Sample report <small class="map">${icon('pin')} Mirage · 22 rounds</small></h2><a href="#sample" class="more">View full report ${icon('arrow')}</a></div>
 ${panel(sample.Players[0], 'h3')}</section>`
  const drop = $('#drop')
  drop.onclick = () => file.click()
  drop.ondragover = (e) => {
    e.preventDefault()
    drop.classList.add('over')
  }
  drop.ondragleave = () => drop.classList.remove('over')
  drop.ondrop = (e) => {
    e.preventDefault()
    drop.classList.remove('over')
    if (e.dataTransfer.files.length) upload(e.dataTransfer.files[0])
  }
}
file.onchange = () => {
  const f = file.files[0]
  file.value = ''
  if (f) upload(f)
}
async function upload(f) {
  if (
    !/\.dem(\.zst|\.gz)?$/i.test(f.name) ||
    f.size > 450 * 1024 ** 2 ||
    !f.size
  ) {
    modal(
      'Unsupported file',
      '<p>Choose a non-empty .dem, .dem.zst or .dem.gz file up to 450 MB.</p>',
    )
    return
  }
  const controller = new AbortController()
  modal(
    'Analyzing demo',
    `<p>${esc(f.name)}</p><progress></progress><p>Reading player inputs and round events. Large replays can take a minute.</p><button class="outline" id="cancel">Cancel analysis</button>`,
  )
  $('#cancel').onclick = () => dialog.close()
  const abort = () => controller.abort()
  dialog.addEventListener('close', abort, { once: true })
  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      body: f,
      signal: controller.signal,
    })
    if (!res.ok)
      throw Error(
        res.status === 404 || res.status === 405
          ? 'Start the local analyzer with npm start to process demos.'
          : (await res.text()).slice(0, 250),
      )
    const data = await res.json()
    if (data.error) throw Error(data.error)
    dialog.removeEventListener('close', abort)
    const id = Date.now()
    history = [{ ...data, id, file: f.name, index: 0 }, ...history.slice(0, 9)]
    const saved = save()
    modal(
      'Select your player',
      `<p>${mapName(data)} · ${data.Rounds} rounds · ${data.Players.length} players</p>${saved ? '' : '<p>Browser storage full. This report is available until reload.</p>'}` +
        data.Players.map(
          (p, i) =>
            `<button class="player" data-index="${i}">${esc(p.Name)}<small>${p.Swaps.length} swaps</small></button>`,
        ).join(''),
    )
    document.querySelectorAll('.player').forEach(
      (el) =>
        (el.onclick = () => {
          history[0].index = Number(el.dataset.index)
          save()
          dialog.close()
          location.hash = 'report/' + id
        }),
    )
  } catch (e) {
    if (!controller.signal.aborted)
      modal('Unable to analyze demo', '<p>' + esc(e.message) + '</p>')
  }
}
function table(headers, rows) {
  return (
    '<div class="scroll"><table><thead><tr>' +
    headers.map((h) => '<th>' + h + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (r) => '<tr>' + r.map((c) => '<td>' + c + '</td>').join('') + '</tr>',
      )
      .join('') +
    '</tbody></table></div>'
  )
}
const columns = ['Swaps', 'Perfect', 'Overlap', 'Gap', 'Median swap']
function historyBar(s) {
  return `<span aria-hidden="true" class="history-bar">${s.counts.map((n, i) =>
    `<i class="${colors[i]}" style="width:${s.n ? 100 * n / s.n : 0}%"></i>`
  ).join('')}</span>`
}
const summary = (s) => [
  s.n,
  ...s.pct.map((x, i) => '<span class="' + colors[i] + '">' + x + '</span>'),
  ms(s.median),
]
function impact(r, player) {
  if (!player.OpenRating) {
    const reason = r.RatingIssue || 'Analyze the original demo again to add OpenRating estimates.'
    return `<p>OpenRating unavailable. ${esc(reason)}</p>`
  }
  const scores = player.OpenRating
  const sides = ['All', 'T', 'CT'].filter((key) => scores[key]?.Rounds)
  return `<section class="panel timing impact">
    <div class="row"><h2>Match impact <small>OpenRating ${esc(r.OpenRatingVersion)}</small></h2>
      <div role="group" aria-label="Filter match impact by side" class="switch">
      ${sides.map((key) => `<button data-side="${key}">${key}</button>`).join('')}
      </div>
    </div>
    <div id="impact-values" aria-live="polite"></div>
  </section>`
}

function report(r) {
  const p = r.Players[r.index || 0]
  const options = r.Players.map(
    (x, i) =>
      `<option value="${i}" ${x === p ? 'selected' : ''}>${esc(x.Name)}</option>`,
  ).join('')
  main.innerHTML = `<section class="page"><div class="eyebrow">${r === sample ? 'Sample report' : 'Match report'}</div>
 <div class="row heading"><h1>${mapName(r)} <small>${r.Rounds} rounds</small></h1>
 <div class="tools">${r === sample ? '' : '<select aria-label="Player">' + options + '</select>'}<button class="outline" id="export">${icon('download')}Export CSV</button></div></div>
 ${panel(p)}
 ${movement()}
 ${impact(r, p)}
 ${openings(p)}
 <details class="panel raw-data">
 <summary>Direction and overlap tables</summary>
 <h2>Key swaps by direction</h2>
 ${table(
   ['Direction', ...columns],
   ['AD', 'DA'].map((d) => [
     d.split('').join(' → '),
     ...summary(stats(p.Swaps.filter((x) => x.Direction === d))),
   ]),
 )}
 <h2>Time holding both keys</h2>
 ${table(
   ['Direction', '16–36 ms', '36–64 ms', 'Over 64 ms'],
   ['All swaps', 'AD', 'DA'].map((d) => [
     d.length === 2 ? d.split('').join(' → ') : d,
     ...stats(p.Swaps.filter((x) => d.length !== 2 || x.Direction === d)).held,
   ]),
 )}
 <p>Overlap durations are percentages of all swaps in the row. The upper limit of each interval is included.</p>
 </details>
 <a href="#analyzer" class="primary">Analyze another demo</a></section>`
  setupImpact(main, p.OpenRating, r === sample)
  setupMovement(main, p.Swaps, r.Rounds)
  if ($('select'))
    $('select').onchange = (e) => {
      r.index = Number(e.target.value)
      save()
      report(r)
    }
  $('#export').onclick = () => {
    const csv = [
      'Round,Direction,Swap (ms),Result',
      ...p.Swaps.map((x) =>
        [
          x.Round,
          x.Direction,
          x.MS.toFixed(3),
          x.MS < -16 ? 'Overlap' : x.MS > 16 ? 'Gap' : 'Perfect',
        ].join(','),
      ),
    ].join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = 'counter-strafes.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
}
function past() {
  main.innerHTML = `<section class="page"><div class="eyebrow">Saved on this device</div><div class="row heading"><h1>History</h1><a class="primary" href="#analyzer">Analyze demo</a></div>${
    history.length
      ? table(
          ['Match', 'Player', 'Rating', ...columns, ''],
          history.map((r) => {
            const p = r.Players[r.index]
            const totals = stats(p.Swaps)
            return [
              `<a href="#report/${r.id}" title="${esc(r.file)}">${mapName(r)} · ${new Date(r.id).toLocaleDateString()}</a>${historyBar(totals)}`,
              esc(p.Name),
              p.OpenRating?.All.Rating.toFixed(2) ?? '\u2014',
              ...summary(totals),
              `<button data-remove="${r.id}" aria-label="Remove ${mapName(r)} report">${icon('close')}</button>`,
            ]
          }),
        )
      : '<div class="panel empty"><h2>No matches yet</h2><p>Analyze a demo to save your first report here.</p><a class="more" href="#sample">View sample report →</a></div>'
  }</section>`
  main.querySelectorAll('[data-remove]').forEach(
    (el) =>
      (el.onclick = () => {
        modal(
          'Remove this report?',
          '<p>This removes the report from this browser. You can analyze the original demo again.</p><button class="primary" id="remove">Remove report</button>',
        )
        $('#remove').onclick = () => {
          history = history.filter((r) => r.id !== Number(el.dataset.remove))
          save()
          dialog.close()
          past()
        }
      }),
  )
}
function render() {
  const [page, id] = location.hash.slice(1).split('/')
  if (page === 'history') past()
  else if (page === 'sample') report(sample)
  else if (page === 'report') {
    const r = history.find((x) => x.id === Number(id))
    if (r) report(r)
    else past()
  } else home()
  const active = page === 'report' || page === 'history' ? 'history' : 'analyzer'
  document.querySelectorAll('nav a').forEach((el) => {
    const current = el.hash === '#' + active
    el.classList.toggle('active', current)
    if (current) el.setAttribute('aria-current', 'page')
    else el.removeAttribute('aria-current')
  })
  window.scrollTo(0, 0)
}
document.querySelector('.skip').onclick = (e) => {
  e.preventDefault()
  main.focus()
}
window.onhashchange = render
render()
