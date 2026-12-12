# StrafeAccuracy

[![Tests](https://github.com/axel0806/strafeaccuracy/actions/workflows/test.yml/badge.svg)](https://github.com/axel0806/strafeaccuracy/actions/workflows/test.yml)

**Measure counter-strafing in Counter-Strike 2 demos.** See how often you press the opposite key early, switch cleanly, or leave a gap. Compare A → D with D → A, find the rounds where your timing changed, and export every swap to CSV.

The parser runs on your computer. No Steam login or remote upload is required.

![StrafeAccuracy analyzer showing a synthetic Mirage report with separate A to D and D to A timing bars](docs/analyzer.png)

## Run locally

Install [Go](https://go.dev/dl/) 1.26.7 or later and Git. The first run downloads the Go dependencies. The interface, fonts and artwork are embedded in the executable.

```sh
git clone https://github.com/axel0806/strafeaccuracy.git
cd strafeaccuracy
go run .
```

Open [127.0.0.1:5173](http://127.0.0.1:5173). Leave the terminal running while you use the app. Press Ctrl+C to stop it. Set the `PORT` environment variable before starting to use a different port.

**Try it without a demo** by opening [the sample report](http://127.0.0.1:5173/#sample) on the running app. Its synthetic data stays out of your match history.

<details>
<summary>Preview the full match report</summary>

![Sample Mirage report with round timing, side comparisons and rifle openings](docs/report.png)

</details>

## OpenRating 1.0

StrafeAccuracy includes [OpenRating 1.0](https://github.com/axel0806/openrating/releases/tag/v1.0.0) in the executable. No separate installation, Python environment or account is required. The analyzer calculates movement and player scores in one local pass.

In **Match impact**, compare the T and CT bars for each metric. Switch between **All**, **T** and **CT** to see the selected split and its round count. Rating estimates overall performance. Round Swing shows the average change in round win probability credited to the player, expressed as a signed percentage. A gain from 50% to 55% contributes +5% before credit is split between players. KAST is the percentage of rounds with a kill, assist, survival or traded death. A range appears when trade timing could change the result. These are [independent estimates](https://github.com/axel0806/openrating/blob/v1.0.0/SWING.md).

Scoring requires every round and a stable 5v5 lineup. Other demos can still show movement results. Reanalyze older demos to add scores to History.

The footer shows the embedded version and checks the latest public GitHub release once per server session. This check sends no replay, player or report data. It never installs updates. If GitHub is unreachable, analysis still runs locally. Set `STRAFEACCURACY_OFFLINE=1` before starting to disable the check. The command-line parser always runs offline.

## Analyze a match

1. Download a CS2 server replay that includes player commands, such as a compatible FACEIT demo. Drop a `.dem`, `.dem.zst` or `.dem.gz` file onto the analyzer. Compressed files work as-is.
2. Search for your player name. Press Enter when one result remains, or use the arrow keys to choose a player. You can switch players from the report.
3. Select **Perfect**, **Overlap** or **Gap** in the overview to highlight it and see the exact percentage for each direction. Select it again to reset.
4. Use the direction controls in **Round breakdown** to compare A → D and D → A. Each column shows the share of perfect swaps, overlaps and gaps. Striped columns have no matching swaps.
5. Select a round to inspect its timing distribution and individual swaps. Select the same round again or choose **All rounds** to reset. Expand the tables for exact values.
6. **Export CSV** saves the selected player's round, direction, signed time in milliseconds and result for each swap.

### Reading the numbers

The analyzer subtracts the old key’s release time from the new key’s press time. For example, a swap of **−24 ms** means you pressed D while still holding A for another 24 ms, or vice versa.

| Result | Signed time | Interpretation |
| --- | ---: | --- |
| Overlap | Below −16 ms | Both keys stayed down together. |
| Perfect | −16 to +16 ms inclusive | The switch fell inside the timing window. |
| Gap | Above +16 ms | Neither key was held between directions. |

The **median** is the middle signed time across the selected swaps. The overlap duration table reports percentages of all swaps in each direction. The upper bounds of 36 and 64 ms are inclusive.

<details>
<summary>Measurement rules and limitations</summary>

- The parser reads full and delta server commands at 64 commands per second. It uses fractional move times where available and command boundaries otherwise. These are replay inputs. They cannot establish a keyboard’s hardware latency or actuation settings.
- A swap starts on A alone or D alone and ends on the opposite key alone. The parser ignores reversals longer than 250 ms, taps that return to the same direction, and transitions across missing commands. It excludes warmup, freeze time, dead players and time after a round ends.
- Rifle metrics are estimates. An opening is a grounded AK or M4 shot following at least 500 ms without firing and with forward and back released. Movement above 80 units/s counts as running. Enemy rifle damage within two ticks in either event order counts as a hit. This approximation also includes shots outside duels.

</details>

## Privacy and troubleshooting

The web server listens on loopback only. It streams the replay to a separate local parser process and does not save a copy. **History** keeps up to ten reports in browser storage, including file names, player names and timings. Remove reports there or clear site data. Export important results before clearing storage.

| Problem | What to check |
| --- | --- |
| No A/D swaps found | The demo may lack recorded player commands. Try a different server replay. |
| Analysis fails or stops | Check that the download finished. Limits are 450 MiB per file, 3 GiB decompressed and five minutes per analysis. |
| Another demo is being analyzed | The server processes one replay at a time. Wait for the active job to finish. |
| History disappears | Use the same browser, hostname and port. Private browsing and storage limits can prevent persistence. |

## Development

[demoinfocs](https://github.com/markus-wa/demoinfocs-golang) reads the replay. [input.go](input.go) decodes button transitions, [analyze.go](analyze.go) associates events with players and rounds, and [web/stats.mjs](web/stats.mjs) calculates report statistics.

```sh
go test ./...
go vet ./...
node --test stats.test.mjs
go build .
```

Node.js 22+ is only needed for the JavaScript tests. No npm install is required. Restart `go run .` after editing files under [web](web) to refresh the embedded assets.

For automated analysis, the executable accepts a replay on standard input and writes a JSON report or an object containing an `error` field. In a POSIX shell, run `./strafeaccuracy parse < match.dem.zst > report.json`. Treat exported reports as private data.

When [reporting a bug](https://github.com/axel0806/strafeaccuracy/issues), include your operating system, file format, replay source and error message. Remove player names and private match links.

## Credits

The interface uses [Inter](web/Inter-LICENSE.txt) and [Barlow Condensed](web/Barlow-LICENSE.txt) under the SIL Open Font License, with generated keycap artwork. StrafeAccuracy is an independent project with no affiliation to Valve, FACEIT or StrafeFinder.
