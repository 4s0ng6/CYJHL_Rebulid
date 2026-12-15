param([switch]$Admin, [switch]$Accounts, [switch]$NoBrowser, [ValidateRange(1,65535)][int]$Port = $(if ($env:BZ_LAUNCH_PORT) {[int]$env:BZ_LAUNCH_PORT} else {8782}))
$ErrorActionPreference = 'Stop'
$taskRoot = $PSScriptRoot
$taskData = if ($env:BZ_DATA_DIR) {$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($env:BZ_DATA_DIR)} else {Join-Path $taskRoot 'data'}
if ($env:BZ_NO_BROWSER -eq '1') { $NoBrowser = $true }
$taskNodePath = Join-Path $taskRoot '../../ori/toolchain/node.exe'
if (!(Test-Path -LiteralPath $taskNodePath)) {
    $taskNodePath = (Get-Command node -ErrorAction Stop).Source
}
$taskUrl = 'http://127.0.0.1:' + $Port
$taskControlPath = Join-Path $taskData 'server-control.json'
$taskControl = if (Test-Path -LiteralPath $taskControlPath) {
    Get-Content -Raw -LiteralPath $taskControlPath | ConvertFrom-Json
}
try { $taskHealth = Invoke-RestMethod "$taskUrl/api/health" -TimeoutSec 2 } catch { $taskHealth = $null }
if ($taskHealth) {
    if (($taskControl.controlPath -and $taskControl.controlPath -ne $taskControlPath) -or
        $taskHealth.mode -ne 'original-client-local-server' -or !$taskControl.instance -or
        $taskControl.port -ne $Port -or $taskHealth.pid -ne $taskControl.pid -or
        $taskHealth.instance -ne $taskControl.instance -or ($taskControl.root -and $taskControl.root -ne $taskRoot)) {
        throw '该端口已有其他服务，无法确认属于当前版本和数据目录。'
    }
} else {
    if ($taskControl.pid -and (Get-Process -Id $taskControl.pid -ErrorAction SilentlyContinue)) {
        throw '此数据目录记录的服务进程仍在运行，请先核对原服务和端口。'
    }
    New-Item -ItemType Directory -Force -Path $taskData | Out-Null
    $taskPrevious = $env:BZ_PUBLIC,$env:BZ_FETCH_ASSETS,$env:PORT,$env:BZ_DATA_DIR,$env:BZ_INSTANCE
    $taskInstance = [guid]::NewGuid().ToString()
    try {
        $env:BZ_PUBLIC = '0'
        $env:BZ_FETCH_ASSETS = '0'
        $env:PORT = [string]$Port
        $env:BZ_DATA_DIR = $taskData
        $env:BZ_INSTANCE = $taskInstance
        $taskServerPath = Join-Path $taskRoot 'server\main.cjs'
        $taskProcess = Start-Process -FilePath $taskNodePath -ArgumentList ('"' + $taskServerPath + '"') -WorkingDirectory $taskRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskData 'server.log') -RedirectStandardError (Join-Path $taskData 'server-error.log')
    } finally {
        $env:BZ_PUBLIC,$env:BZ_FETCH_ASSETS,$env:PORT,$env:BZ_DATA_DIR,$env:BZ_INSTANCE = $taskPrevious
    }
    $taskHealthy = $false
    for ($taskAttempt = 0; $taskAttempt -lt 40; $taskAttempt++) {
        Start-Sleep -Milliseconds 250
        try {
            $taskHealth = Invoke-RestMethod "$taskUrl/api/health" -TimeoutSec 1
            $taskHealthy = $taskHealth.mode -eq 'original-client-local-server' -and
                $taskHealth.pid -eq $taskProcess.Id -and $taskHealth.instance -eq $taskInstance
            if ($taskHealthy) { break }
        } catch {}
        if ($taskProcess.HasExited) { break }
    }
    if (!$taskHealthy) {
        if (!$taskProcess.HasExited) { $taskProcess.Kill() }
        throw "服务启动失败，请查看 $taskData/server-error.log。"
    }
    $taskProcess.Id | Set-Content -LiteralPath (Join-Path $taskData 'server.pid')
    @{pid=$taskProcess.Id;port=$Port;instance=$taskInstance;root=$taskRoot;controlPath=$taskControlPath} | ConvertTo-Json | Set-Content -LiteralPath $taskControlPath -Encoding utf8
}
if ($Accounts) { $taskUrl += '/accounts' } elseif ($Admin) { $taskUrl += '/admin' } else { $taskUrl += '/' }
if (!$NoBrowser) { Start-Process $taskUrl }
Write-Output $taskUrl
