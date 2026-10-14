# Eseguire come amministratore solo se il pannello non si apre da altri PC della LAN.
$ErrorActionPreference = 'Stop'
$nodeExe = 'C:\Users\User1\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
if (!(Get-NetFirewallRule -DisplayName 'ALNODE Web Console LAN' -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName 'ALNODE Web Console LAN' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8090 -RemoteAddress '192.168.1.0/24' -Program $nodeExe -Profile Any
}
