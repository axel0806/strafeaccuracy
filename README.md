# StrafeFinder local CS2 analyzer

Run `npm start` or `go run .` with Go 1.26.7 or later, then open http://127.0.0.1:5173. The Go server embeds the web files at build time. Restart after editing. Set PORT to use another local port. On Windows, `npm run build` creates a standalone strafeaccuracy.exe.

Drop a CS2 .dem, .dem.gz or .dem.zst replay up to 450 MiB, then select a player. Use a FACEIT or competition server replay containing recorded player commands. Replays without that stream cannot provide key timings. The server reads one file at a time, caps decompressed input at 3 GiB, and stops after five minutes. It listens only on loopback. Keep the server local.

Reports include per-direction and per-round statistics and a raw swap CSV. The last ten reports, subject to browser storage quota, are saved in local storage, including player names. The demo itself is never persisted by the server. History allows deletion. The landing report is synthetic. Pro settings transcribes the four donk setups in the supplied December 2026 screenshot. It does not infer hardware, actuation or HLTV ratings.

## Measurement

- demoinfocs decodes the replay. The analyzer reads full and delta server commands and fractional button changes, using the command boundary for changes without fractional timing. Assumes 64 commands per second. Events are demo inputs, not physical switch timestamps.
- For living players outside warmup, freeze time and round ends, count A-only to D-only or the reverse. Ignore missing command intervals, transitions over 250 ms and taps that return to the same direction. The cutoff is an implementation choice.
- Signed milliseconds = new press minus old release. Within ±16 ms inclusive is perfect. More negative is overlap. More positive is a gap. Held-time buckets use the percentage of all swaps, with upper bounds of 36 and 64 ms inclusive.
- Rifle metrics approximate opening shots, not confirmed duels. Count grounded AK and M4 shots after at least 32 ticks without firing and with forward/back released. Estimate speed from preceding position updates. Above 80 units/s counts as moving. Match enemy rifle damage within two ticks in either event order.
- These independent rules have not been calibrated against the reference site's private algorithm. No Steam account, email, payments or hosted account services are used.

## Checks

`npm test` runs Go decoder and reversal tests plus Node statistics tests. `go vet ./...` checks the backend. The local parser can also be used from a shell with stdin redirection via `strafeaccuracy.exe parse` to emit a JSON report.

The interface uses Inter (see web/Inter-LICENSE.txt) and original generated keycap artwork.
