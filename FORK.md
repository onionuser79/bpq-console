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

_None yet — the fork is identical to upstream `bd8e521` apart from this file and the README notice._
