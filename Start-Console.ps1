$ErrorActionPreference='Stop'
$configPath=Join-Path $PSScriptRoot 'console.config.json'
$port=8090
if(Test-Path -LiteralPath $configPath){$settings=Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json;if($settings.port){$port=$settings.port}}
if($env:BPQ_CONSOLE_PORT){$port=[int]$env:BPQ_CONSOLE_PORT}
$listener=Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if($listener){$proc=Get-CimInstance Win32_Process -Filter "ProcessId=$($listener[0].OwningProcess)";if($proc.Name -eq 'node.exe' -and $proc.CommandLine.Contains((Join-Path $PSScriptRoot 'server.mjs'))){exit 0};throw "Porta $port occupata da un altro processo"}
$nodeExe=if($settings.nodeExe -and (Test-Path -LiteralPath $settings.nodeExe)){$settings.nodeExe}else{(Get-Command node.exe -ErrorAction Stop).Source}
Start-Process -FilePath $nodeExe -ArgumentList ('"'+(Join-Path $PSScriptRoot 'server.mjs')+'"') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'server.log') -RedirectStandardError (Join-Path $PSScriptRoot 'server-error.log')
