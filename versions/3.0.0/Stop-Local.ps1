$ErrorActionPreference = 'Stop'
$taskData = if ($env:BZ_DATA_DIR) {$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($env:BZ_DATA_DIR)} else {Join-Path $PSScriptRoot 'data'}
$taskControlPath = Join-Path $taskData 'server-control.json'
$taskPidPath = Join-Path $taskData 'server.pid'
if (!(Test-Path -LiteralPath $taskControlPath)) { Write-Output '没有当前启动器记录的服务。'; return }
$taskControl = Get-Content -Raw -LiteralPath $taskControlPath | ConvertFrom-Json
try { $taskHealth = Invoke-RestMethod ('http://127.0.0.1:' + $taskControl.port + '/api/health') -TimeoutSec 2 } catch { $taskHealth = $null }
if (!$taskHealth -and (Get-Process -Id $taskControl.pid -ErrorAction SilentlyContinue)) {
    throw '记录的进程仍在运行，无法确认服务身份，已保留启动记录。'
}
if ($taskHealth) {
    if (($taskControl.root -and $taskControl.root -ne $PSScriptRoot) -or
        ($taskControl.controlPath -and $taskControl.controlPath -ne $taskControlPath) -or
        $taskHealth.mode -ne 'original-client-local-server' -or $taskHealth.pid -ne $taskControl.pid -or
        !$taskControl.instance -or $taskHealth.instance -ne $taskControl.instance) {
        throw '服务身份不匹配，未停止任何进程。'
    }
    Stop-Process -Id ([int]$taskControl.pid)
    Write-Output '本版本服务已停止。'
}
Remove-Item -LiteralPath $taskControlPath
if (Test-Path -LiteralPath $taskPidPath) { Remove-Item -LiteralPath $taskPidPath }
