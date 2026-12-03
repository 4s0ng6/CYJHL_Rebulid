$ErrorActionPreference = 'Stop'
$taskData = if ($env:BZ_DATA_DIR) {[IO.Path]::GetFullPath($env:BZ_DATA_DIR)} else {Join-Path $PSScriptRoot 'data'}
$taskControlPath = Join-Path $taskData 'server-control.json'
$taskPidPath = Join-Path $taskData 'server.pid'
if (!(Test-Path -LiteralPath $taskControlPath)) { Write-Output '没有当前启动器记录的服务。'; exit }
$taskControl = Get-Content -Raw -LiteralPath $taskControlPath | ConvertFrom-Json
try { $taskHealth = Invoke-RestMethod ('http://127.0.0.1:' + $taskControl.port + '/api/health') -TimeoutSec 2 } catch { $taskHealth = $null }
if ($taskHealth) {
    if ($taskHealth.pid -ne $taskControl.pid -or !$taskControl.instance -or $taskHealth.instance -ne $taskControl.instance) { throw '服务身份不匹配，未停止任何进程。' }
    Stop-Process -Id ([int]$taskControl.pid)
    Write-Output '本版本服务已停止。'
}
Remove-Item -LiteralPath $taskControlPath
if (Test-Path -LiteralPath $taskPidPath) { Remove-Item -LiteralPath $taskPidPath }
