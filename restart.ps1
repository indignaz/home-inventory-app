# Restarts the Home Inventory preview on this PC: frees port 8650, then starts
# the server hidden (no console window). Log: logs\server.log
# Open http://localhost:8650 afterwards.

$port = 8650
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$python = Join-Path $env:USERPROFILE '.python\cpython-3.12.15-windows-x86_64-none\python.exe'

if (-not (Test-Path $python)) { Write-Error "Python not found at $python"; exit 1 }

$listeners = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
foreach ($l in $listeners) {
    Stop-Process -Id $l.OwningProcess -Force -Confirm:$false -ErrorAction SilentlyContinue
}

$logs = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logs | Out-Null

Start-Process -FilePath $python `
    -ArgumentList "`"$(Join-Path $root 'scripts\serve.py')`"", "$port" `
    -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logs 'server.out.log') `
    -RedirectStandardError (Join-Path $logs 'server.log')

Write-Output "Home Inventory: http://localhost:$port"
