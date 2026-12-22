param([switch]$Admin, [switch]$Accounts, [switch]$NoBrowser, [int]$Port = $(if ($env:BZ_LAUNCH_PORT) {[int]$env:BZ_LAUNCH_PORT} else {8783}))
$ErrorActionPreference = 'Stop'
$taskRoot = $PSScriptRoot
$taskData = if ($env:BZ_DATA_DIR) {[IO.Path]::GetFullPath($env:BZ_DATA_DIR)} else {Join-Path $taskRoot 'data'}
if ($env:BZ_NO_BROWSER -eq '1') { $NoBrowser = $true }
$taskNodePath = Join-Path $taskRoot '../../ori/toolchain/node.exe'
if (!(Test-Path -LiteralPath $taskNodePath)) {
    $taskNodePath = (Get-Command node -ErrorAction Stop).Source
}
$taskUrl = 'http://127.0.0.1:' + $Port
$taskVersion = (Get-Content -LiteralPath (Join-Path $taskRoot 'package.json') -Raw | ConvertFrom-Json).version
$taskHealthy = $false
try { $taskHealth = Invoke-RestMethod "$taskUrl/api/health" -TimeoutSec 2; $taskHealthy = $taskHealth.mode -eq 'original-client-local-server' } catch {}
if ($taskHealthy -and $taskHealth.version -ne $taskVersion) { throw '该端口运行着其他版本，请先手动停止旧服务或使用独立端口；未停止任何进程。' }
if ($taskHealthy) {
    $taskControlPath = Join-Path $taskData 'server-control.json'
    if (!(Test-Path -LiteralPath $taskControlPath)) { throw '该端口已有其他数据目录的服务，请使用独立端口；未停止任何进程。' }
    $taskControl = Get-Content -LiteralPath $taskControlPath -Raw | ConvertFrom-Json
    if ($taskHealth.pid -ne $taskControl.pid -or !$taskControl.instance -or $taskHealth.instance -ne $taskControl.instance) { throw '现有服务身份与指定数据目录不匹配；未停止任何进程。' }
}
if (!$taskHealthy) {
    if (Test-Path -LiteralPath (Join-Path $taskRoot 'framework.json')) {
        & python -B (Join-Path $taskRoot '../tools/offline_framework.py') prepare
        if ($LASTEXITCODE -ne 0) { throw 'Standalone source preparation failed.' }
    }
    New-Item -ItemType Directory -Force $taskData | Out-Null
    $env:BZ_PUBLIC = '0'
    $env:BZ_OFFLINE_PACKAGE = '1'
    $env:BZ_FETCH_ASSETS = '0'
    $env:PORT = [string]$Port
    $env:BZ_DATA_DIR = $taskData
    $env:BZ_INSTANCE = [guid]::NewGuid().ToString()
    $taskServerPath = Join-Path $taskRoot 'server\main.cjs'
    $taskProcess = Start-Process -FilePath $taskNodePath -ArgumentList ('"' + $taskServerPath + '"') -WorkingDirectory $taskRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskData 'server.log') -RedirectStandardError (Join-Path $taskData 'server-error.log')
    $taskProcess.Id | Set-Content -LiteralPath (Join-Path $taskData 'server.pid')
    @{pid=$taskProcess.Id;port=$Port;instance=$env:BZ_INSTANCE} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $taskData 'server-control.json')
    for ($taskAttempt = 0; $taskAttempt -lt 40; $taskAttempt++) {
        Start-Sleep -Milliseconds 250
        try { $taskHealth = Invoke-RestMethod "$taskUrl/api/health" -TimeoutSec 1; $taskHealthy = $taskHealth.mode -eq 'original-client-local-server'; if ($taskHealthy) { break } } catch {}
        if ($taskProcess.HasExited) { break }
    }
    if (!$taskHealthy) { throw '服务启动失败，请查看 data\server-error.log。' }
}
if ($Accounts) { $taskUrl += '/accounts' } elseif ($Admin) { $taskUrl += '/admin' } else { $taskUrl += '/' }
if (!$NoBrowser) { Start-Process $taskUrl }
Write-Output $taskUrl
