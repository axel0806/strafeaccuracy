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
    '<path d="M12 16V3m-5 5 5-5 5 5"/><path d="M4 14v5a2 2 0 002 2h12a2 2 0 002-2v-5"/>',
  search: '<circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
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
  download: '<path d="M12 3v13m-5-5 5 5 5-5"/><path d="M3 20h18"/>',
}
const icon = (k) =>
  `<svg data-glyph="${k}" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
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
    if (!status.installed) throw Error()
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
  dialog.scrollTop = 0
}
$('#close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target !== dialog) return
  const { left, right, top, bottom } = dialog.getBoundingClientRect()
  if (
    e.clientX < left ||
    e.clientX > right ||
    e.clientY < top ||
    e.clientY > bottom
  )
    dialog.close()
}
const help = `<h3>1. Choose a CS2 demo</h3><p>Download a replay from a FACEIT match room. Drop the .dem, .dem.zst or .dem.gz file here. The replay must include player commands.</p>
<h3>2. Select your player</h3><p>Choose your in-game name to open the report. You can switch players from the report or reopen the match in History.</p>
<h3>3. Read your key swaps</h3><p>Each A → D or D → A reversal starts on one key and ends on the other. We ignore transitions longer than 250 ms, freeze time, warmup and time after a round ends.</p>
<p><b class="green">Perfect</b> means you switched within ±16 ms. <b class="red">Overlap</b> means both keys stayed down longer than 16 ms. A <b class="gold">gap</b> means neither was held for more than 16 ms.</p>
<p>Select Perfect, Overlap or Gap to compare its share in both directions. Select it again to reset.</p>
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
function breakdown(all, sides, heading) {
  return (
    `<div class="breakdown"><div class="row"><${heading}>By direction</${heading}><div class="summary"><span>${icon('swap')} ${all.n.toLocaleString()} swaps</span><span>${icon('clock')} ${ms(all.median)} median</span></div></div>` +
    ['AD', 'DA']
      .map((dir) => {
        const s = sides[dir]
        return `<div class="barrow"><div class="keys"><kbd>${dir[0]}</kbd>${icon('arrow')}<kbd>${dir[1]}</kbd></div><div class="bar">${s.counts.map((n, i) => (n ? `<span aria-label="${labels[i]} ${s.pct[i]}" title="${labels[i]} · ${s.pct[i]} · ${n} swaps" class="${colors[i]}" style="width:${(n / s.n) * 100}%"><b>${s.pct[i]}</b></span>` : '')).join('')}</div><small data-count="${dir}">${s.n} swaps</small></div>`
      })
      .join('') +
    '</div>'
  )
}
function panel(p, heading = 'h2') {
  const s = stats(p.Swaps)
  const sides = {
    AD: stats(p.Swaps.filter((x) => x.Direction === 'AD')),
    DA: stats(p.Swaps.filter((x) => x.Direction === 'DA')),
  }
  const end = (i) =>
    s.n ? (360 * s.counts.slice(0, i).reduce((a, b) => a + b, 0)) / s.n : 0
  return `<div class="panel dashboard">
 <div class="overview">
 <div class="ring${s.n ? '' : ' unavailable'}" style="--perfect:${end(1)}deg;--overlap:${end(2)}deg">
 <div><strong>${s.pct[0]}</strong><small>Perfect</small></div></div>
 <div class="totals" role="group" aria-label="Highlight a result by direction">${labels
   .map(
     (l, i) =>
       `<button type="button" class="${colors[i]}" aria-pressed="false" aria-label="${l}, ${s.counts[i]} of ${s.n} swaps, ${s.pct[i]}. Highlight by direction" data-tone="${colors[i]}" data-ad="${sides.AD.pct[i]}" data-da="${sides.DA.pct[i]}" data-count="${s.counts[i]}"><em></em><span>${l}</span><b>${s.pct[i]}</b></button>`,
   )
   .join('')}</div>
 </div>
 ${breakdown(s, sides, heading)}
 </div>`
}

function setupOverview() {
  const panel = $('.dashboard')
  const buttons = panel.querySelectorAll('.totals button')
  const counts = [...panel.querySelectorAll('.barrow small')]
  const original = counts.map((el) => el.textContent)
  let pinned = null
  function highlight(button) {
    panel.dataset.highlight = button?.dataset.tone || ''
    panel.querySelector('.ring strong').textContent = (
      button || buttons[0]
    ).querySelector('b').textContent
    panel.querySelector('.ring small').textContent = button
      ? button.dataset.count + ' swaps'
      : 'Perfect'
    counts.forEach((el, i) => {
      el.textContent = button
        ? button.dataset[el.dataset.count.toLowerCase()]
        : original[i]
    })
  }
  for (const b of buttons) {
    b.onpointerenter = (e) => {
      if (e.pointerType === 'mouse') highlight(b)
    }
    b.onpointerleave = b.onblur = () => highlight(pinned)
    b.onfocus = () => {
      if (b.matches(':focus-visible')) highlight(b)
    }
    b.onclick = () => {
      pinned = pinned === b ? null : b
      for (const el of buttons)
        el.setAttribute('aria-pressed', String(el === pinned))
      highlight(pinned)
    }
  }
}

const homeTitle = document.title
function home() {
  document.title = homeTitle
  main.innerHTML = `<section class="hero" data-enter>
 <div class="art"><div class="grid"></div><img src="keys.webp" fetchpriority="high" alt=""><b></b><b></b><b></b><b></b></div>
 <div class="intro"><div class="eyebrow">Counter-Strike 2</div>
 <h1>Counter-strafe<br><span>analyzer</span></h1>
 <p>See how precisely you switch between A and D, down to the millisecond. Compare both directions round by round.</p>
 <div id="drop"><div class="uploadIcon">${icon('upload')}</div><div class="drop-label"><strong>Drop your demo here</strong><small id="formats">.dem, .dem.zst or .dem.gz <span>·</span> Up to 450 MB</small></div><button class="primary" id="browse" aria-describedby="formats">Choose demo ${icon('arrow')}</button></div>
 <button class="local">${icon('shield')}Your demo stays on this device</button></div></section>
 <section class="sample"><div class="row"><h2>${icon('chart')}Sample report <small class="map">${icon('pin')} Mirage · 22 rounds</small></h2><a href="#sample" class="more">View full report ${icon('arrow')}</a></div>
 ${panel(sample.Players[0], 'h3')}</section>`
  setupOverview()
  $('.local').onclick = $('#privacy').onclick
  const drop = $('#drop')
  drop.onclick = () => file.click()
}
// Keep files dropped outside the target from navigating away from a report.
function dragState(active) {
  const drop = $('#drop')
  if (!drop || dialog.open || drop.classList.contains('over') === active) return
  drop.classList.toggle('over', active)
  drop.querySelector('strong').textContent = active
    ? 'Release to analyze'
    : 'Drop your demo here'
}
function receiveDemo(e) {
  e.preventDefault()
  dragState(false)
  const files = e.dataTransfer.files
  if (!files.length || dialog.open || !$('#drop')) return
  if (files.length > 1)
    return uploadError(
      'Choose one demo',
      'You can analyze one match at a time.',
    )
  upload(files[0])
}
window.ondragover = (e) => {
  if (!e.dataTransfer.types.includes('Files')) return
  e.preventDefault()
  e.dataTransfer.dropEffect = $('#drop') && !dialog.open ? 'copy' : 'none'
  dragState(true)
}
window.ondragleave = (e) => {
  if (!e.relatedTarget) dragState(false)
}
window.ondrop = receiveDemo
file.onchange = () => {
  const f = file.files[0]
  file.value = ''
  if (f) upload(f)
}
function uploadError(title, message) {
  modal(
    title,
    `<p>${esc(message)}</p><button class="primary" id="retry">Choose another demo ${icon('folder')}</button>`,
  )
  $('#retry').onclick = () => {
    dialog.close()
    file.click()
  }
  $('#retry').focus()
}
function searchBox(placeholder) {
  return `<label class="search">${icon('search')}<input type="search" autocomplete="off" placeholder="${placeholder}" aria-label="${placeholder}"></label>`
}
function pickPlayer(report, saved) {
  const players = report.Players.map((p, index) => {
    const s = stats(p.Swaps)
    return `<button class="player" data-index="${index}">
      <span class="player-name">${esc(p.Name)}<small>${s.n.toLocaleString()} swaps</small></span>
      <span class="player-score">${s.pct[0]} perfect${historyBar(s)}</span>${icon('arrow')}
    </button>`
  }).join('')
  modal(
    'Select your player',
    `<div class="match-meta">${icon('pin')}${mapName(report)} · ${report.Rounds} rounds · ${report.Players.length} players</div>
    ${saved ? '' : '<p>Browser storage full. This report is available until reload.</p>'}
    ${searchBox('Find a player')}
    <div class="roster">${players}<p hidden role="status">No players match your search.</p></div>`,
  )
  const input = dialog.querySelector('.search input')
  const rows = [...dialog.querySelectorAll('.player')]
  input.oninput = () => {
    const text = input.value.trim().toLowerCase()
    for (const row of rows)
      row.hidden =
        !report.Players[row.dataset.index].Name.toLowerCase().includes(text)
    $('.roster p').hidden = rows.some((row) => !row.hidden)
  }
  input.onkeydown = (e) => {
    const visible = rows.filter((row) => !row.hidden)
    if (e.key === 'Enter' && visible.length === 1) visible[0].click()
    if (e.key === 'ArrowDown' && visible.length) {
      e.preventDefault()
      visible[0].focus()
    }
  }
  for (const row of rows) {
    row.onkeydown = (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
      e.preventDefault()
      const visible = [input, ...rows.filter((item) => !item.hidden)]
      const step = e.key === 'ArrowDown' ? 1 : -1
      visible[visible.indexOf(row) + step]?.focus()
    }
    row.onclick = () => {
      report.index = Number(row.dataset.index)
      save()
      dialog.close()
      location.hash = 'report/' + report.id
    }
  }
  input.focus()
}
async function upload(f) {
  if (!/\.dem(\.zst|\.gz)?$/i.test(f.name))
    return uploadError(
      'Unsupported file',
      'Choose a .dem, .dem.zst or .dem.gz replay. Extract ZIP or RAR archives first.',
    )
  if (!f.size)
    return uploadError(
      'Empty demo',
      'This file is empty. Download the replay again.',
    )
  if (f.size > 450 * 1024 ** 2)
    return uploadError(
      'Demo exceeds 450 MB',
      'Choose a smaller replay or use its compressed .dem.zst or .dem.gz file.',
    )
  const controller = new AbortController()
  modal(
    'Analyzing demo',
    `<div class="file-info">${icon('folder')}<b>${esc(f.name)}</b><small>${(f.size / 1024 ** 2).toFixed(1)} MB</small></div>
     <progress aria-label="Analyzing demo"></progress>
     <p>Reading player inputs and round events. Large replays can take a minute.</p>
     <div class="row"><small id="elapsed" role="timer">0:00 elapsed</small><button class="outline" id="cancel">Cancel analysis</button></div>`,
  )
  const started = Date.now()
  const elapsed = $('#elapsed')
  const timer = setInterval(() => {
    const seconds = Math.floor((Date.now() - started) / 1000)
    elapsed.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} elapsed`
  }, 1000)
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
    if (controller.signal.aborted || !dialog.open) return
    if (!data.Players?.length)
      throw Error('This replay has no recorded player inputs.')
    const report = { ...data, id: Date.now(), file: f.name, index: 0 }
    history = [report, ...history.slice(0, 9)]
    pickPlayer(report, save())
  } catch (e) {
    if (!controller.signal.aborted && dialog.open)
      uploadError('Unable to analyze demo', e.message)
  } finally {
    clearInterval(timer)
    dialog.removeEventListener('close', abort)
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
  return `<span aria-hidden="true" class="history-bar">${s.counts
    .map(
      (n, i) =>
        `<i class="${colors[i]}" style="width:${s.n ? (100 * n) / s.n : 0}%"></i>`,
    )
    .join('')}</span>`
}
const summary = (s) => [
  s.n,
  ...s.pct.map((x, i) => '<span class="' + colors[i] + '">' + x + '</span>'),
  ms(s.median),
]
function impact(r, player) {
  if (!player.OpenRating) {
    const reason =
      r.RatingIssue ||
      'Analyze the original demo again to add OpenRating estimates.'
    return `<aside class="notice">${icon('help')}<p><b>OpenRating unavailable.</b> ${esc(reason)}</p></aside>`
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
    <details><summary>How to read these scores</summary>
      <p><b>Rating</b> summarizes the selected player’s performance. The bars compare their T and CT rounds.</p>
      <p><b>Round Swing</b> measures the average change in round win probability credited to the player. A change from 50% to 55% contributes +5% before credit is split.</p>
      <p><b>KAST</b> counts a round once if you got a kill or assist, survived, or a teammate traded your death. If you died without any of those, the round lowers your KAST. A range shows how uncertain trades could affect the result.</p>
    </details>
  </section>`
}

function report(r) {
  const p = r.Players[r.index || 0]
  document.title =
    (r === sample ? 'Sample report' : p.Name) +
    ' · ' +
    (r.Map || 'Match').replace(/^de_/, '') +
    ' — StrafeAccuracy'
  const options = r.Players.map(
    (x, i) =>
      `<option value="${i}" ${x === p ? 'selected' : ''}>${esc(x.Name)}</option>`,
  ).join('')
  const picker = `<label class="picker">${icon('user')}<select aria-label="Player">${options}</select>${icon('down')}</label>`
  main.innerHTML = `<section class="page">
 <div class="row heading">
   <div class="headline"><div class="eyebrow">${r === sample ? 'Sample report' : 'Match report'}</div>
   <h1>${mapName(r)} <small>${r.Rounds} rounds</small></h1></div>
   <div class="tools">${r === sample ? '' : picker}<button class="outline" id="export" aria-live="polite">${icon('download')}Export CSV</button></div>
 </div>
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
  setupOverview()
  setupImpact(main, p.OpenRating, r === sample)
  setupMovement(main, p.Swaps, r.Rounds)
  if ($('.picker select'))
    $('.picker select').onchange = (e) => {
      r.index = Number(e.target.value)
      save()
      report(r)
      $('.picker select').focus({ preventScroll: true })
    }
  const download = $('#export')
  const exportLabel = download.innerHTML
  let reset
  download.onclick = () => {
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
    const filename = [
      r === sample ? 'sample' : p.Name,
      r.Map,
      'counter-strafes',
    ].join('-')
    a.download =
      filename.replace(/[^\p{L}\p{N}_.-]+/gu, '_').slice(0, 100) + '.csv'
    a.click()
    download.classList.add('exported')
    download.innerHTML = icon('check') + 'Exported'
    clearTimeout(reset)
    reset = setTimeout(() => {
      download.classList.remove('exported')
      download.innerHTML = exportLabel
    }, 1800)
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
}
function matchRow(r) {
  const p = r.Players[r.index || 0]
  const totals = stats(p.Swaps)
  const date = new Date(r.id).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
  const values = [
    p.OpenRating?.All?.Rating.toFixed(2) ?? '—',
    ...summary(totals),
  ]
  return `<li class="match">
    <a class="match-link" href="#report/${r.id}" title="${esc(r.file)}">
      <span class="match-name"><b>${mapName(r)} ${icon('arrow')}</b><small>${date}</small></span>
      <span class="owner">${esc(p.Name)}${historyBar(totals)}</span>
      ${values.map((v, i) => `<span class="metric"><small>${['Rating', ...columns][i]}</small>${v}</span>`).join('')}
    </a>
    <button data-remove="${r.id}" aria-label="Remove ${mapName(r)} report for ${esc(p.Name)}">${icon('trash')}</button>
  </li>`
}
function past() {
  document.title = 'History — StrafeAccuracy'
  main.innerHTML = `<section class="page">
    <div class="row heading">
      <div class="headline"><div class="eyebrow">Saved on this device</div><h1>History</h1></div>
      ${history.length ? `<a class="primary" href="#analyzer">${icon('upload')} Analyze demo</a>` : ''}
    </div>
    ${
      history.length
        ? `<ul class="panel matches">${history.map(matchRow).join('')}</ul>
        <p class="history-note">${icon('shield')}This browser keeps your last 10 reports.</p>`
        : `<div class="panel empty">${icon('history')}<h2>No matches yet</h2>
          <p>Analyze a demo to save your first report here.</p>
          <a class="primary" href="#analyzer">${icon('upload')} Analyze demo</a>
          <a class="more" href="#sample">View sample report ${icon('arrow')}</a></div>`
    }
    </section>`
  main.querySelectorAll('[data-remove]').forEach((el, i) => {
    el.onclick = () => {
      const match = history[i]
      modal(
        'Remove this report?',
        `<div class="match-meta">${icon('pin')}${mapName(match)} · ${esc(match.Players[match.index || 0].Name)}</div>
         <p>Remove <b>${esc(match.file)}</b> from this browser’s history? Your original demo will stay on this device.</p>
         <div class="actions"><button class="outline" id="keep">Cancel</button><button class="primary" id="remove">Remove report</button></div>`,
      )
      $('#keep').onclick = () => dialog.close()
      $('#keep').focus()
      $('#remove').onclick = () => {
        history = history.filter((r) => r !== match)
        const saved = save()
        dialog.close()
        past()
        const rows = main.querySelectorAll('.match-link')
        const next =
          rows[i] || rows[i - 1] || main.querySelector('.empty .primary')
        next.focus()
        if (!saved)
          modal(
            'History unavailable',
            '<p>The browser could not save this change. The report may return when you reload.</p>',
          )
      }
    }
  })
}
function render() {
  if (dialog.open) dialog.close()
  const [page, id] = location.hash.slice(1).split('/')
  if (page === 'history') past()
  else if (page === 'sample') report(sample)
  else if (page === 'report') {
    const r = history.find((x) => x.id === Number(id))
    if (r) report(r)
    else past()
  } else home()
  const active =
    page === 'report' || page === 'history' ? 'history' : 'analyzer'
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
