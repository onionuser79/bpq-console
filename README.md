# BPQ Console

> **Fork notice:** this is a fork of [**bpq_gui**](https://git.tilaro.net/alberto/bpq_gui) by
> **Alberto IU2EUG**, the original author of all upstream code. Forked at upstream `bd8e521`
> (2026-10-29) and maintained by IW2OHX for the IW2OHX-15 BPQ32 station. Upstream remains the
> reference project — please credit and report general issues there. Changes in this fork are
> listed in [FORK.md](FORK.md).

A local web dashboard for BPQ32: node status, BBS, Winlink, forwarding, chat, traffic monitor, contact journal and an amber Telnet terminal. Callsigns, aliases, locator and ports come from your station configuration. Node.js backend with no external npm dependencies; HTML/CSS/JavaScript frontend.

## Interface language

Use the Italian / UK flag switch in the login screen or dashboard header to select **Italiano** or **English**. Set `"language": "en"` or `"language": "it"` in `console.config.json` to choose the default for new browsers (or install with `-Language en` / `node install.mjs --language en`). If omitted, the first preferred browser language selects Italian for `it` / `it-*`, English otherwise. A language already saved in a browser takes precedence. After that the saved choice is used; there is no Auto mode. Switching language applies immediately, without signing out or interrupting a radio session. Dates and numbers follow the selected language; the local timezone is unchanged. Mail, bulletin subjects and bodies, chat messages, attachment contents, terminal output and radio traffic remain original. No online translation service is used.

Interface copy is maintained in `public/i18n.js`; add new UI phrases and parameterised status patterns there. Mark custom data widgets with `data-no-i18n` so their content is preserved.

## Sysop accounts

Every Telnet `USER=` account with the `SYSOP` flag in `BPQ32.cfg` can sign in with its own username and password. Usernames are case-insensitive; passwords are case-sensitive. Normal BPQ users cannot sign in. Each browser session has its own identity, cookie and CSRF token; signing out of one session leaves other sessions active. The profile shows the signed-in user's callsign.

`sysopUser` in `console.config.json` selects the station's service account. Terminal connections, the shared Chat, Monitor and native BBS operations continue to use that account. All authorised sysops administer the same station, BBS and Winlink mailbox; logging in with another callsign does not create a separate mailbox or change the station identity.

To restrict Console access to particular native sysops, add the optional `sysopUsers` allow-list:

```json
{
  "sysopUser": "admin",
  "sysopUsers": ["admin", "Marco"]
}
```

Use existing BPQ usernames, not callsigns. Every listed account must already have the native `SYSOP` flag. Entries are case-insensitive; credentials remain exclusively in `BPQ32.cfg`. Omitting `sysopUsers` allows all native sysops; an empty array allows nobody. Invalid lists stop startup/installation instead of being ignored. Restart BPQ Console after changing the list; BPQ does not need a restart. Reinstallation preserves the list for the same station folder and resets it when installing against another station.

### Station guard (fork)

On a station whose forwarding timers are managed outside the Console (for example by a propagation-driven scheduler that rewrites BPQMail profiles), set the optional `stationGuard` switch in `console.config.json`:

```json
"stationGuard": true
```

With the guard on, the Console:

- ignores `forwardingSchedules` (no forwards started by the Console on its own) and `manualForwardingRoutes` (no temporary rewrites of BPQMail forwarding profiles);
- forces `winlinkRadio.catControl` to `false` (no frequency changes through CAT), even after `-EnableRadioCAT`;
- refuses APRS **Save and apply** (`403`); the APRS page is read-only.

Ignored keys are listed in `logs/console.log` at startup and under `guard` in `GET /health?deep=1`. Manual **Sync** of an existing BPQ forwarding profile is still allowed. `stationGuard` must be `true` or `false`; any other value stops startup. Reinstallation preserves it.

## Bulletin comments and private replies

The BBS reader offers **Comment** for bulletins: it creates a new bulletin (`B`) addressed to the original category and distribution, for example `NEWS@WW`. **Reply** creates a personal message (`P`) addressed to the author. Personal messages only show Reply. Both actions open an editable draft with the original subject prefixed by `Re:` and the quoted text; nothing is published until Save and queue is selected. Comments use BPQ's normal bulletin forwarding rules and do not modify the original message.

## Message deletion

Deleting BBS or Winlink messages requires an authorised Console sysop login and that session's CSRF token. The Console opens a fresh BPQ WebMail session, issues the native delete action and verifies that the message disappeared or has status `K`. If WebMail rejects deleting another author’s bulletin, the authenticated sysop Console uses BPQ’s local administrative message action, preserving the other message fields and changing only status to `K`. BPQ updates its own database and forwarding flags. No account flags are changed. Already deleted messages are handled safely; failures are displayed inside the confirmation dialog.

## Winlink attachments

Incoming and queued Winlink messages show an attachment indicator in the list and file cards in the reader. Download original files or preview images, PDFs and plain text; HTML/SVG attachments are shown as text. Binary attachments use BPQ’s native B2 format.

In **New email**, use **Attach files** or drop files into the attachment panel. Review filenames, sizes and image thumbnails; remove files before saving. The Console accepts up to 10 files and 64 KiB total per outgoing email, with a combined message text/file limit of 80 KiB and the existing 32 KB body limit. These Console upload limits leave room for multipart headers within the native BPQ HTTP input buffer; BPQ, the receiving gateway and radio conditions may impose further limits. Small files are preferable over radio. Files stay in the browser until the message is saved and then use BPQ’s native WebMail attachment upload and normal Winlink queue, over Internet or radio. The Console verifies that BPQ stored the same filenames and file bytes before confirming success. If it reports a saved message with mismatched attachments, check the queue before retrying.

Use **Detach** in APRS, Monitor, Chat or Terminal to open a standalone window. The embedded section switches to a courtesy screen with **Show window** and **Bring back here**, and pauses its own polling. Returning or closing the detached window restores the embedded view without disconnecting the underlying service. Window ownership is coordinated per browser and origin; stale ownership expires if a window crashes. Popup blocking leaves the embedded view available.

Use **Detach** in the terminal toolbar to open a compact standalone window. Both views share the existing authenticated Telnet session and transcript; closing the window does not disconnect it. **Back to dashboard** returns to the original panel. Allow popups for the Console if the browser blocks the window. Amber, Green, Ice, Violet and White phosphor themes are saved per browser and synchronized between open views.

Terminal connections are not closed by BPQ Console for inactivity, including when another dashboard page is open. Disconnect or sign out to close the terminal. BPQ and remote applications may still enforce their own session limits.

## Telnet login compatibility

Terminal and Chat read `LOGINPROMPT` and `PASSWORDPROMPT` from the Telnet port in `BPQ32.cfg`. Standard `Username:`, `Login:`, `User:` and `Password:` prompts also work. `PASSWORD` is not the prompt setting. Custom CTEXT banners do not need the word Welcome or a node prompt; both `ALIAS:CALL>` and `ALIAS:CALL}` work. After the password, the clients wait for 400 ms of quiet after non-empty banner text; a repeated login/password prompt or explicit denial rejects the login. Password echoes are removed before displaying the terminal banner, and Chat discards the Telnet banner before sending `CHAT`. A server that sends no text at all after the password times out instead of reporting an unconfirmed login as successful. Restart BPQ Console after changing prompt settings.

## Requirements

- Windows and Windows PowerShell 5.1 or later.
- Node.js 20 or later. A portable `node.exe` can be selected with `-NodeExe`.
- BPQ32 installed and running, with `HTTPPORT` configured in its Telnet driver.
- A Telnet `USER` with the `sysop` role. The panel accepts native SYSOP accounts, subject to the optional `sysopUsers` allow-list; passwords stay in `BPQ32.cfg`.
- Optional: BPQMail for BBS/Winlink, BPQChat and `TCPPORT` for chat, `FBBPORT` for the monitor. The terminal only needs `TCPPORT`.

Service detection recognises the `BBS` and `CHAT` application command names, case-insensitively. Those applications must actually be running to use their pages. The installer does not install BPQ, configure a modem, change radio frequencies or create forwarding partners.

## Install

Clone or download and extract the project into a writable folder. Start BPQ first. Open PowerShell in the project folder and run a read-only check:

```powershell
.\Install.ps1 -CheckOnly
```

If your normal PowerShell policy blocks local scripts, after reviewing the files you can run them with a policy limited to that process:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Install.ps1 -CheckOnly
```

This does not change your user or machine execution policy. Downloaded files may still require unblocking after review; organisation Group Policy remains authoritative.

Install and start:

```powershell
.\Install.ps1
```

Open **http://127.0.0.1:8090** and sign in with an authorised BPQ Telnet SYSOP account. No `npm install` or build step is required.

Detection uses an explicit `-BpqRoot`, `BPQ_ROOT`, the previously saved data folder, `%APPDATA%\BPQ32`, or the folders of running BPQ processes. The HTTP check must identify BPQ before any configuration is written. `-CheckOnly` never saves configuration, starts the panel, registers a task or changes the firewall, even if other switches are present.

Explicit settings:

```powershell
.\Install.ps1 -BpqRoot 'D:\Radio\BPQ data' -Port 8095 -HttpPort 8080 -RadioPort 3 -SysopUser 'admin' -ForwardPeer 'N1TEST'
```

| Option | Purpose |
| --- | --- |
| `-BpqRoot` | Folder containing `BPQ32.cfg`, not necessarily the program installation folder. |
| `-Port` | Web panel port, 1024–65535; default 8090 on first install. |
| `-HttpPort` | BPQ HTTP port; defaults to the Telnet driver setting. Must differ from the panel port. |
| `-RadioPort` | Existing BPQ radio port number. The first is selected initially; multiple modems produce a warning. |
| `-SysopUser` | Native sysop account used by Terminal, Chat and station services; defaults to the first on initial installation. Console logins are controlled separately by `sysopUsers`. |
| `-ForwardPeer` | Existing BBS forwarding partner for the dashboard shortcut. No partner is created automatically. |
| `-CmsPeer` | Existing CMS forwarding profile; defaults to `RMS`. |
| `-NodeExe` | Full path to a Node.js 20+ `node.exe`. Saved for future startup. |
| `-VaraLogPath` | Optional local `VARAHF.log` used by the journal. A running local VARA log is detected when available. |
| `-EnableRadioCAT` / `-DisableRadioCAT` | Explicitly enable/disable Winlink radio tuning through BPQ. No tuning test or transmission is performed. |
| `-Restart` | Restart this project's web panel after installation/update. Does not restart BPQ or VARA. |

Without a selected forwarding partner the dashboard shortcut is disabled. The Forwarding page can still show and start other configured partners.

## Updates and local settings

Reinstalling for the same BPQ data folder preserves custom settings, including the panel port, CMS profile, VARA options and Winlink CAT opt-in. Changed configuration is backed up as `console.config.json.<timestamp>.backup`, then saved atomically. An unchanged configuration is not rewritten. Invalid JSON, missing selected ports/users or invalid explicit profiles stop installation with an error.

If you select a different station folder, station-specific selections are detected again. If the selected modem changes, CAT opt-in is cleared unless explicitly enabled. Use a separate project folder for each station so journals, caches and recovery state remain separate.

After updating the project:

```powershell
.\Install.ps1 -CheckOnly
.\Install.ps1 -Restart
```

For a normal start or restart without rerunning detection:

```powershell
.\Start-Console.ps1
.\Start-Console.ps1 -Restart
```

Startup checks the port, Node version and the new server's `/health` response. It reports failures instead of claiming success when Node exits. An existing panel on another port is not duplicated. Changed settings require a restart. A Winlink radio session awaiting profile restoration blocks `-Restart`; let that session finish first. Restarting the panel closes its browser/Telnet sessions.

Environment overrides: `BPQ_ROOT` selects the BPQ data folder; `BPQ_CONSOLE_PORT` selects the panel port; `BPQ_CONSOLE_CONFIG` selects a different local JSON configuration file. Install and startup scripts respect these overrides. Use the standard `console.config.json` without temporary environment overrides when registering automatic startup.

Station greetings, ASCII banners, radio schedules, routing and Winlink availability reports remain local BPQ settings. The installer does not overwrite them. Personal BPQ configuration and credentials are not part of this repository.

## Automatic startup and LAN

```powershell
# Start at this Windows user's logon
.\Install.ps1 -AutoStart

# Optional access from the local subnet; requires an administrator shell
.\Install.ps1 -EnableLAN
```

`-AutoStart` registers **BPQ-WebConsole** for the current user, with interactive logon and limited privileges. It uses the saved Node path and process-scoped `RemoteSigned` execution policy. Windows policy may restrict task registration. Remove the task to disable automatic startup. BPQ must have its own startup arrangement.

`-EnableLAN` creates a firewall rule for the selected Node executable and panel port, restricted to the **Private** profile and **LocalSubnet**. Existing rules are replaced only after the new rule is created successfully. From another computer use the BPQ PC's private IPv4 address and panel port. The panel accepts loopback and private IPv4 hosts, not arbitrary DNS hostnames or public addresses.

This is an administrative panel for a trusted PC/LAN, using HTTP. Do not expose it directly to the Internet. Authentication uses HttpOnly/SameSite cookies and writes require Origin/CSRF checks. Configuration, logs, mail files, station locations and runtime caches are excluded from Git.

## Modems and telemetry

VARA is optional. PACTOR, ARDOP, KISS and other BPQ ports show the information their driver exposes; missing data remains unavailable. VARA-specific controls are disabled for other drivers.

**TRAFFICO BPQ** derives TX/RX bit/s from BPQ byte-counter changes, rather than claiming to show the negotiated modem bitrate. The VARA CPU chart only applies to a local VARA process. Remote VARA CPU usage cannot be measured locally. Optional VARA bitrate diagnostics listen on loopback UDP 18514; change `varaSyslogPort` in local configuration if needed. The VARA version must emit bitrate records with CommandsLog enabled. The panel does not open a second VARA TCP control connection.

## BBS, mail and attachments

BBS and Winlink provide folders, search, composition, replies, deletion and B2 attachments, with the message list above the reader. Delete marks a message `K` in BPQ and does not recall mail already delivered elsewhere. The panel uses BPQ's interfaces for writes, never edits `DIRMES.SYS` or `.mes` files directly.

Image, PDF and text attachments have previews and downloads. HTML/SVG are treated as text. Multipart 7plus files are reconstructed from the original message bytes when all parts and CRC checks are valid. Matching uses sender, filename, size, part count, block size and 7plus timestamp, not just the subject. Missing/damaged parts prevent downloading a false result. COR/ERR repair is not implemented. Limits: 32 MB per reconstructed file, 255 parts, 2 MB per scanned message and a 64 MB memory cache. Reference format: [7PLUS 2.25 source](https://ponce.cc/slackware/sources/repo/7pl225sr.zip).

Concurrent readers share in-flight BPQ requests. Dashboard counters and Winlink avoid loading timestamp metadata for every bulletin. The first full BBS listing can take longer on a large archive while exact BPQ timestamps are loaded; subsequent reads reuse the timestamp cache.

Dates use the browser timezone. Arrival notifications distinguish downloaded bulletins and incoming mail from messages you composed; the first load does not announce old messages as new. Sound requires a browser gesture.

## Winlink Internet and radio

Winlink requires `CMS=1`, the BBS application and a configured CMS forwarding profile. **Sync Internet** starts that profile; it does not create a gateway or forwarding configuration.

**Sync Radio** opens the [official public Winlink gateway directory](https://cms.winlink.org:444/GatewayChannels.aspx), without an API key. Search callsign/locator/location, filter by band and opening hours, and sort by distance, callsign or frequency. The modem family selects the directory mode. Cache: 15 minutes; manual refresh is throttled to once per minute. Calls require a directory no older than 30 minutes, an open UTC schedule and a report within six hours. A report does not guarantee reachability or a clear channel. Distance is geographical, not a propagation prediction; VOACAP is not required.

Displayed frequencies are **USB dial**, calculated as the published centre frequency minus 1500 Hz. Verify this offset against your modem setup. Scheduling is UTC; report timestamps use the browser timezone.

Radio connection requires a supported HF modem, available telemetry and working BPQ `RADIO` CAT control. Enable this deliberately:

```powershell
.\Install.ps1 -EnableRadioCAT -Restart
```

Selecting a row does not transmit. **Connetti e sincronizza** explicitly starts the selected gateway. Busy modem/BBS sessions block startup and the panel does not override a busy channel. The CMS profile must normally use `RMS` or `C port CMS` as its Internet script.

Before changing that profile, the panel backs up `BPQMail.cfg` under `BPQMailChat/Backup-winlink-radio-*`. It temporarily disables the profile timer, sets an ATTACH/RADIO/CONNECT script and enables compressed B2 personal mail. Once BPQ streams are idle, it restores the original profile. `winlink-radio.session.json` retains recovery state across panel restarts. Concurrent manual profile edits suspend automatic restoration and expose a restore button. Keep the panel running during the exchange. The initial status confirms a request to BPQ; results and counts come from logs.

## Forwarding, chat and terminal

The home modem card shows the configured `RADIO` scan frequencies, mode, dwell time and current channel. With a compatible local scan controller, checkboxes include/exclude channels (at least one must remain selected). **Sospendi TX** stops the BPQ radio ports and closes radio sessions; **Riprendi radio** reopens them and restores scanning. Internet mail/chat remain available. The panel blocks new radio forwarding while paused or while a change is being applied. These controls change local listening; `WL2KREPORT` channel publication remains separately configured in BPQ.

Rig controls are optional and read-only when no fresh controller acknowledgement is available. Configure local `radioControl` with `rig`, absolute `requestFile` and `statusFile` paths. The panel writes `{revision,enabled:["7050000-USB"],txSuspended:false}`; IDs are integer Hz plus mode, derived from the actual BPQ scan list. The controller must validate requests, wait for radio sessions before changing scan frequencies, apply changes and publish fresh `{at,frequency,txSuspended,appliedRevision,error}` status. Only matching `appliedRevision` confirms completion. The station's controller backs up `BPQ32.cfg`, preserves disabled entries as `; CONSOLE-OFF ...`, reloads rig control and confirms CAT readiness. The installer does not guess CAT/PTT commands or enable this write interface for unknown hardware; supply a compatible controller for that station.

The Winlink radio directory also downloads **PUBLIC Packet** channels when a UZ7HO/KISS/AX.25 port is present. Band filters include VHF (2 m), UHF (70 cm), both, and all bands. Packet channels use the published FM frequency exactly; the 1500 Hz USB offset applies only to HF channels. The channel details show the selected local port. Unsupported packet speeds stay visible with an explanation and cannot be selected; local support defaults to 1200 baud.

Optional `winlinkRadio.packetPort` selects a specific local packet port and `winlinkRadio.packetBaud` declares its configured speed. These settings do not reprogram a TNC: its modem, audio and PTT must already be set up. The current packet client limits selection to 144–146 MHz and 430–440 MHz. Shared-radio installations may configure `winlinkRadio.packetController` with the same request/status file handshake described below. Their controller must acknowledge the requested frequency and keep the modem active while attached/connected. Internet forwarding is temporarily suspended and restored with the same recovery mechanism as HF radio sync. Directory downloads use Internet; the selected mail exchange uses radio.

To publish a local packet gateway, configure BPQ's native `WL2KREPORT` on the packet port (before its `CONFIG` block), using mode `PKT1200`, the exact FM frequency in Hz, the RMS application's callsign, locator and actual UTC hours. BPQ must expose its RMS application on that port. The panel does not publish gateways itself. Reload BPQ after editing and verify the public directory after its next report; saving a line alone does not confirm publication. See the [official BPQ reporting documentation](https://www.cantab.net/users/john.wiseman/Documents/WL2KReporting.html).

**Forwarding** shows configured partners in a compact table. Click a row (or Enter/Space) to expand routing rules, scripts, schedules, queue counts and recent exchanges. Only one row opens at a time; focus survives refresh. Sync buttons are authenticated, serialised and protected against duplicate requests, active sessions and modem use. The next attempt is a log-based estimate; BPQ owns the real timer. Sensitive script commands are masked. Rules remain editable in BPQ.

Optional `manualForwardingRoutes` in local `console.config.json` adds alternate radio paths to an existing BBS partner, without duplicating its queue or creating an automatic schedule:

```json
"manualForwardingRoutes": [
  {"id":"N0TEST-VHF","label":"N0TEST · VHF","peer":"N0TEST","port":3,"frequencyMHz":144.825,"mode":"DATA-FM","connectCall":"N0TEST-8"}
]
```

Use your partner's published frequency/callsign and a configured radio port. The button temporarily disables that partner's automatic timer and immediate forwarding, starts an ATTACH/RADIO/CONNECT script, then restores its original profile when BBS streams are idle. The panel saves a backup under `BPQMailChat/Backup-manual-forwarding-*` and recovery state in `manual-forwarding.session.json`; keep it running during the exchange. The normal path's schedule and all routing rules are preserved. Merely listing or expanding the path never calls the station.

Stations with an external scan controller may additionally supply absolute `controller.requestFile` and `controller.statusFile` paths. The panel writes `{id,frequencyMHz,expiresAt}` (90-second reservation); the controller must acknowledge the same `manualRequestId`, `phase:"vhf"`, matching MHz `frequency` and fresh ISO `at`. The selected BPQ port must report `Connected to TNC` and `1200bd` before forwarding starts. The controller must hold the frequency while attached/connected and release it after expiry or `expiresAt:0`. This handshake is intended for a locally configured packet scan controller; it is not installed automatically for other stations.

For an independent native KISS route (`nativeKiss:true`, `controller.independent:true`), the script connects directly through the BPQ port. Set the optional `application:"BBS"` and the remote node's `connectCall` to enter its BBS after connecting: `C 3 !N0TEST-15|PAUSE 3|BBS`. Application names must contain only uppercase letters and digits, start with a letter, and be at most 12 characters. Omit this option when connecting directly to a BBS callsign.

For a Hamlib backend that requires digital USB, set `winlinkRadio.hfMode` to `"PKTUSB"` in the local configuration. HF Winlink client scripts then preserve that mode when selecting a gateway; the default is `"USB"`. Packet VHF/UHF scripts keep their existing mode. Configure the matching listening mode in BPQ's RADIO block as well.

**Chat** uses the selected sysop's shared session, with rooms, connected users, peer links and private messages. **Monitor** uses BPQTermTCP, with port/direction filters and TXT export. They retain up to 300 chat events and 1000 monitor frames, and disconnect after two minutes without polling.

**Terminale** opens a real Telnet session to the local BPQ `TCPPORT`, automatically authenticating without returning login credentials to the browser. It has amber phosphor styling, scanlines, selectable text and a cursor that respects reduced-motion settings. Enter sends one command; Up/Down browse history. Pulisci clears the screen, Salva testo downloads it, and Disconnetti closes the socket. Scrolling upwards pauses following; the bottom button resumes it.

Each web login has its own terminal/socket and in-memory transcript. Logout/expiry closes it; so do 90 seconds without terminal polling or 15 minutes without commands. Limits: 1000 characters per command, 200,000 output characters and 100 history entries. It is a BPQ line terminal, not a full-screen VT100 or binary YAPP client. Remote HTML and ANSI controls are not executed.

## Journal and map

The journal reconstructs up to 30 days and 5000 sessions from BPQ BBS, Chat and CMSAccess logs, with optional VARA log enrichment. It shows service, direction, transport, outcome, recorded frequency, duration, SNR, attempts, counters and events; filters and CSV export apply to the visible records. Missing/rotated/incomplete logs may prevent reconstructing older contacts. Data is not invented; unknown transport is explained in details. Credential challenges, mail bodies and chat conversations are not exposed in journal events.

The local map uses [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) geometry without external tiles or API keys. Your position comes from BPQ's locator. Save remote Maidenhead locators supplied by stations in `station-locations.json` (4, 6 or 8 characters). Points represent locator centres; stations sharing a locator share the point, without artificial displacement. Click a point or trace for callsign, time and contact details. Wheel zoom, drag, zoom buttons and fit-to-network are supported. Traces join stations, not propagation paths or NET/ROM hops. Stations without known locators remain unplotted.

## Verification and troubleshooting

```powershell
npm test
# Or, without npm:
node --test
```

Tests cover protocol parsing, mail/attachments, journal, gateway validation, profile restoration, generic station detection and installer behaviour. Windows tests exercise the PowerShell wrappers in temporary folders, including paths with spaces/apostrophes, duplicate starts, restart and startup failure. They do not create scheduled tasks or firewall rules.

- **BPQ unreachable:** start BPQ and check its Telnet `HTTPPORT`; rerun `-CheckOnly`.
- **Missing service:** check the matching application/port and that BPQMail/BPQChat is running.
- **Wrong modem/sysop after BPQ changes:** rerun installation with the appropriate selection.
- **Port already in use:** choose a different `-Port`; do not reuse BPQ's HTTP port.
- **Changed settings:** use `Start-Console.ps1 -Restart` when no radio profile restoration is pending.
- **Startup fails:** inspect local `server-error.log`. A failed start is not reported as success.
- **Script/task policy blocks execution:** review the files and your Windows policy; organisation restrictions cannot be overridden by the installer.

Third-party PDF.js, font and CMap licences are retained under `public/vendor/pdfjs`; map attribution is in `public/WORLD-MAP-LICENSE.txt`.

Packet controller integrations must acknowledge a reserved slot with `pttReady: true`, after checking that their BPQ PTT backend responds. A modem TCP connection alone is insufficient. The slot status must also contain the matching request ID, frequency, VHF phase and a fresh timestamp. Manual alternate routes share the partner queue; their native HF row is reserved during use and is not counted as a second active session.

The local packet controller can use `packet-preparation.mjs` to prioritize an idle manual Packet request by advancing BPQ's native scan toward its configured packet entry. This retains the native modem interlock (for example VARA V0/LISTEN OFF), rather than directly retuning from an HF receive slot. Do not advance while attached, connecting, transmitting, or paused. Forwarding and Winlink share the same slot handshake; its measured `preparationMs` is saved with the reservation. A single radio still requires exclusive access to the selected frequency.

Manual forwarding and Winlink sync buttons open a live progress dialog (preparation, calling, message exchange, restoration and outcome). Minimize keeps the session running. Interrupt cancels pending packet preparation or disconnects only the matching native BBS partner, then restores the temporary radio profile. Progress jobs are kept by the Console process; restarting the Console clears their visual history. Mail column headings share the same scroll area as their rows.

Sync status responses carry a revision; the browser rejects late responses for previous jobs and never revives a terminal session. The local radio controller can use `canRecoverIdleScan` to release stale scan holds only after eight seconds of verified RF inactivity, without overriding active links, manual packet reservations or TX pause.

Manual packet sync is independent of the listening scan selection. When the packet channel is excluded from scanning, the local station adapter can reserve it directly: stop the idle HF modem, verify the packet frequency and DATA-FM mode through CAT, and start the packet modem. After release, restore HF and the original scan selection without editing the scan configuration. TX pause and active radio sessions still prevent transmission. Forwarding and Winlink use the same reservation path.

### Multiple radio ports

Overview discovers all radio ports in BPQ32.cfg. Each port has separate telemetry and history; select its tab to view charts. Packet ports show BPQ AX.25 frame and timeout counters instead of unsupported SNR/modem CPU readings. Missing telemetry is displayed as unavailable.

Independent controls require an installed station controller. Configure `radioPortsControl` in the private `console.config.json`:

```json
"radioPortsControl": {
  "requestFile": "C:/BPQ32/Automation/RadioPorts-request.json",
  "ports": [
    { "port": 1, "kind": "native", "independent": true },
    {
      "port": 3, "kind": "packet", "independent": true,
      "statusFile": "C:/BPQ32/Automation/Packet-status.json",
      "channels": [
        { "id": "144950000-FM", "frequencyMHz": 144.95, "mode": "FM", "dwellSeconds": 15, "enabled": true }
      ]
    }
  ]
}
```

The `native` integration uses the existing primary `radioControl` controller. The shared request file contains `ports[portNumber]` with `revision`, `listening`, `txSuspended` and `channels`. Controllers must honor both per-port policy and the existing global TX suspension. Packet status includes a fresh `at`, `frequency`, `pttReady`, `connections`, `appliedPortRevision` and optional `txBytes`, `rxBytes`, `sessionActive`, `caller`, `called`, `scanning`, `busy`. Only expose controls after the controller acknowledges readiness. Keep frequencies fixed during active links and manual reservations; resume the selected listening channels after release. Packet scan edits accept 144–146 or 430–440 MHz with a dwell of 5–300 seconds. Native HF scan selection retains BPQ's configured channels and dwell times.

The Windows Bluetooth adapter and HF station scripts are local integrations, not installed by the generic installer. Without compatible controllers, additional ports remain visible for statistics and their control buttons are disabled. The browser sampling interval does not start transmissions. Native KISS radio connect scripts use `C <port> !<call>` to force RF and bypass an existing NET/ROM route.

### APRS configuration

The APRS page edits station identity, beacon, APRS-IS server and per-port routing. Listening, RF → APRS-IS, RF digipeating, APRS-IS messages → RF and RF beacons are independent choices. Saving creates a native configuration backup and requests `APRS RECONFIG` over authenticated BPQ Telnet; a rejected request restores the previous native file. Existing passcodes remain private and are retained when the password field is empty. Changes are applied only when **Save and apply** is selected.

APRS frequency controls are exposed for packet controllers explicitly advertising `aprsGuard: true` in their `radioPortsControl.ports` descriptor. That controller must enforce `Automation/AprsConsole-policy.json` at the RF boundary: APRS UI frames are allowed only on the selected APRS frequency and only in the configured direction, including separate handling of third-party Internet messages and the station's own beacons. Connected AX.25 sessions remain available for manual sync on other frequencies. Merely advertising the flag without implementing the RF guard is unsupported. The local VR-N7500 integration includes this guard; generic installers do not install hardware-specific adapters or enable APRS retransmission.

Enabling APRS listening selects that port's APRS frequency as its fixed listening channel. Manual Winlink/BBS reservations temporarily override it, then restore the port's listening selection. Disabling APRS routing does not power down the radio; listening channels remain manageable from Overview. Native APRS digipeating handles paths, hop limits and duplicates. Broad geographic APRS-IS → RF forwarding is not enabled by this page.

APRS RX monitoring can optionally use a receive-only TCP KISS endpoint that explicitly supports multiple clients: set aprsKissMonitor to an array of objects with port (BPQ port number), host and tcpPort in console.config.json. This connection never sends data or commands. Do not enable it on a single-client TNC. Radio TX still comes from the BPQ monitor; historical native station entries are not counted as received packets.

### Scheduled packet forwarding

Optional `forwardingSchedules` in the private `console.config.json` schedules an existing `manualForwardingRoutes` entry, for example:

```json
"forwardingSchedules": [
  { "route": "N0TEST-VHF", "enabled": true, "intervalSeconds": 3600 }
]
```

The Console server must remain running. Hourly calls start on hour boundaries, independently of the browser. The scheduler uses the same radio reservation, BBS queue, routing rules and recovery as a manual call. It does not edit listening channels: after completion, failure or cancellation, the packet adapter releases the temporary frequency and resumes the current listening/APRS selection. TX suspension, active radio links and BBS sessions still block calls; a blocked attempt is skipped until the next boundary. Persisted schedule state prevents replay after a server restart. Disable the native HF forwarding timer for that partner when replacing it with a packet schedule, to avoid competing calls. The Forwarding table shows the interval and next attempt.

An optional schedule hours object, for example { "timeZone": "Europe/Rome", "start": 7, "end": 24 }, limits attempts to local operating hours. The next attempt skips closed hours and follows daylight-saving changes. Hardware power scheduling is provided by the local station adapter; the generic installer does not create power-off tasks.
