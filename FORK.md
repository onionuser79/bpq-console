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

Each change has unit tests in `stability-speed.test.mjs`.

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
