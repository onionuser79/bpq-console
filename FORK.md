# Fork notes

| | |
|---|---|
| Upstream | https://git.tilaro.net/alberto/bpq_gui (Alberto IU2EUG) |
| Forked at | `bd8e521` — "Fix detached controls on LAN HTTP and late-loaded views" (2026-10-29) |
| Maintainer | IW2OHX |
| Deployment | iw2ohx-bpq (BPQ32 node IW2OHX-15), `C:\Users\iw2ohx\bpq_gui`, port 8090 |

## Syncing with upstream

```bash
git remote add upstream https://git.tilaro.net/alberto/bpq_gui.git   # once
git fetch upstream
git merge upstream/main
npm test
```

## Changes vs upstream

Steps 1-2 are tested in `stability-speed.test.mjs`, step 3 in `stability-step3.test.mjs`, step 4 in
`station-guard.test.mjs`.

Upstream merges: `9af3d52` (2026-12-10: HF forwarding, packet recovery, chat command queue)
merged on 2026-12-14 as `4c954c9`.

### Step 1: stability fixes, compression, config cache
- **SNR crash (upstream feedback #14):** ports other than the primary passed BPQ's S/N *text* to the
  panel (`'—'`, `'-8,2'`), which called `.toFixed()` on it. `snrValue()` in `radio-ports.mjs` now
  returns a number or `null`; `mission.js` formats only finite numbers.
- **Monitor stuck "offline":** `monitor.mjs` ignores `close`/`error`/`data` events from a socket that
  has already been replaced, so a quick disconnect/reconnect no longer marks the live session offline.
- **gzip + ETag (`http-delivery.mjs`):** JSON/JS/CSS/HTML replies of 1 KB or more are gzipped
  asynchronously; static files carry an ETag and answer `304` when unchanged; the polled
  `/api/messages` and `/api/winlink` lists revalidate with `304` (`Cache-Control: private, no-cache`).
  All other API replies stay `no-store`.
- **BPQ32.cfg cache (`file-cache.mjs`):** the file is re-read and re-parsed only when its size or
  mtime changes (logins, Telnet credentials, radio-control snapshots every 2 s).

### Step 2: send only changes, less background load on BPQ
- **Priority queue (`upstream-queue.mjs`):** BPQ HTTP requests stay strictly serial, but interactive
  requests run before queued background polling (port sampling, telemetry, APRS map data).
- **Pause when nobody is watching:** the all-port sampler runs only while an authenticated API call
  happened in the last 2 minutes. Primary-port telemetry keeps running (forwarding busy-checks
  depend on it) and the port pause/TX policy is loaded at startup.
- **Less polling per cycle:** `PortStats` is fetched every 15 s (`radioPortsStatsSeconds`), ports
  reporting offline are re-polled every 30 s (`radioPortsOfflineSeconds`).
- **Deltas:** `/api/radio/ports` and `/api/aprs/activity` accept `?after=<cursor>&epoch=<id>` and
  return only new history samples / events (`full:false`); the browser merges them. An unknown
  cursor, an old one, or a server restart (new `epoch`) returns the full state (`full:true`).

### Step 3: forwarding speed, state that survives a restart, diagnostics
- **Forwarding page (`forwarding.mjs`):** the page scanned all seven days of BBS logs (~12 MB on a
  busy node) once per partner, a few seconds of CPU per poll that blocked every other request.
  Log lines are now grouped by partner in one pass per file and only changed files are re-read.
  Partner queue counts (one `FwdDetails` POST each) are cached for 60 s and refreshed in the
  background at low priority; only the first load after a start waits for them. Each queue read
  is its own exclusive step, so it can never fall between a start's `FwdDetails` and
  `StartForward`, and a start during a refresh leaves the counts marked stale.
- **Message metadata (`persistent-store.mjs`):** the `MsgDetails` fields used by the lists
  (From, To, Title, VIA, EFROM, RX, Sent) are kept in `message-fields.cache.json` for 24 h, pruned
  to messages still listed, so a restart no longer refetches every message.
- **Login sessions (`sessions.mjs`):** kept in `sessions.json` across restarts. The file stores
  only a SHA-256 of each cookie token; sliding expiry is written lazily (every 10 min of use); a
  session is restored only while its BPQ sysop user still exists. An open terminal is not kept.
- **Crash log (`crash-log.mjs`):** `logs/console.log` records each start (pid, commit, Node),
  fatal exceptions before the process exits, unhandled rejections, and request errors (each
  distinct one once per 10 minutes). Rotates at 1 MB.
- **Deep health:** `GET /health?deep=1` returns commit, uptime, memory, event-loop p99, BPQ HTTP
  last success/error and queue depth, telemetry age and session count, with status `ok` (200) or
  `degraded` (503, no successful BPQ HTTP request for 60 s). Plain `/health` is unchanged.
- **Journal (`journal.mjs`, `public/journal.js`):** `/api/journal?days=1|7|30` sends one period
  without event timelines and answers `304` when nothing changed; a session's events load on
  demand from `/api/journal/session?id=`; the table renders 500 rows at a time.
- **State folder:** `sessions.json`, `message-fields.cache.json` and `logs/` go to
  `BPQ_CONSOLE_STATE_DIR` when set (default: the code folder). The upstream test that starts
  `server.mjs` from the code folder sets it, so a test run cannot prune live logins.

### Step 4: forwarding history cache, station guard
- **Forwarding history cache (`forwarding.mjs`):** after step 3 the remaining cost of a forwarding
  poll was re-parsing every partner's sessions (~90 ms for 41 partners and ~200k log lines,
  measured on a copy of the live logs). Parsed sessions are now cached per partner, keyed by line
  count and last line (the logs are append-only), so only partners with new lines are parsed again.
  The time-dependent status (`calling` / `connected` / `unknown` after 30 min) is still derived on
  every request. `BPQMail.cfg` profiles are re-parsed only when the file changes. A warm snapshot
  dropped from ~100 ms to ~1 ms on the same data.
- **Station guard (`config.mjs`, `server.mjs`, `public/aprs.js`):** `"stationGuard": true` drops
  `forwardingSchedules` and `manualForwardingRoutes`, forces `winlinkRadio.catControl` off and makes
  APRS "Save and apply" return `403` (the page shows read-only). Ignored keys go to
  `logs/console.log` and `/health?deep=1` (`guard`). See the README section "Station guard".
