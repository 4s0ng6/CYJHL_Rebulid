param(
 [string]$PackageVersion,
 [string]$PublicOrigin = $env:BZ_PUBLIC_ORIGIN,
 [string]$LoopbackCA,
 [long]$ContentSequence = 0,
 [switch]$Debuggable,
 [switch]$SkipAssets,
 [switch]$QAArtifact,
 [switch]$IncludeBuildNumber,
 [string]$ToolchainRoot = $env:BZ_ANDROID_TOOLCHAIN,
 [string]$Python = $env:BZ_PYTHON
)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
if (!$PackageVersion) { throw 'Ask the user for this package version before building, then pass -PackageVersion.' }
if ($PackageVersion -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid package version.' }
$taskSourceVersion=(Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $taskRoot 'package.json') | ConvertFrom-Json).version
$taskManifestVersion=([xml](Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $PSScriptRoot 'AndroidManifest.xml'))).manifest.GetAttribute('versionName','http://schemas.android.com/apk/res/android')
if ($PackageVersion -ne $taskSourceVersion -or $PackageVersion -ne $taskManifestVersion -or (Split-Path -Leaf $taskRoot) -ne $PackageVersion) { throw 'Confirmed version, version directory, package.json and AndroidManifest.xml must match.' }
$taskBuild=Join-Path $PSScriptRoot 'build'
if (!$ToolchainRoot) { $ToolchainRoot = Join-Path $taskRoot '../../ori/toolchain/android' }
if (!(Test-Path -LiteralPath (Join-Path $ToolchainRoot 'jdk'))) { throw 'Run android/download-online-toolchain.cjs and android/unpack-online-toolchain.py, or pass -ToolchainRoot.' }
$taskJdk=(Get-ChildItem -LiteralPath (Join-Path $ToolchainRoot 'jdk') -Directory | Select-Object -First 1).FullName
$taskTools=(Get-ChildItem -LiteralPath (Join-Path $ToolchainRoot 'build-tools') -Directory | Select-Object -First 1).FullName
$taskPlatform=(Get-ChildItem -LiteralPath (Join-Path $ToolchainRoot 'platforms') -Filter android.jar -Recurse | Select-Object -First 1).FullName
if (!$Python) { $Python = (Get-Command python -ErrorAction Stop).Source }
$taskPython = $Python
function Invoke-Checked {param([string]$File,[string[]]$Arguments) & $File @Arguments; if($LASTEXITCODE -ne 0){throw "Build command failed: $File"}}
$taskEndpointArgs = @((Join-Path $taskRoot '../tools/endpoint-config.cjs'),'--version',$PackageVersion)
if ($PublicOrigin) { $taskEndpointArgs += @('--origin',$PublicOrigin) }
if ($LoopbackCA) { $taskEndpointArgs += @('--loopback-ca',(Resolve-Path -LiteralPath $LoopbackCA).Path) }
$taskNode = if ($env:BZ_NODE_BIN) { $env:BZ_NODE_BIN } else { Join-Path $taskRoot '../../ori/toolchain/node.exe' }
Invoke-Checked $taskNode $taskEndpointArgs
New-Item -ItemType Directory -Force -Path $taskBuild,(Join-Path $taskBuild 'classes'),(Join-Path $taskBuild 'dex'),(Join-Path $taskBuild 'jni'),(Join-Path $taskBuild 'jni-include'),(Join-Path $PSScriptRoot 'signing'),(Join-Path $taskRoot '../apk') | Out-Null
# Game assets stay in the APK; no server, saves or credentials are packaged.
if (!$SkipAssets) { Invoke-Checked $taskPython @((Join-Path $PSScriptRoot 'package-online-assets.py')) }
$taskSequence=([xml](Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $PSScriptRoot 'AndroidManifest.xml'))).manifest.GetAttribute('versionCode','http://schemas.android.com/apk/res/android')
# A native-only release must not raise the updater's anti-rollback floor
# above the retained server. Source kits can specify their own sequence.
$taskRegistry=Join-Path $taskRoot '../manifest.json'
if (Test-Path -LiteralPath $taskRegistry) {
 $taskRow=(Get-Content -LiteralPath $taskRegistry -Raw -Encoding utf8 | ConvertFrom-Json).versions | Where-Object { $_.mode -eq 'online' -and $_.version -eq $PackageVersion }
 $taskApkName=if ($taskRow.targetApk) { $taskRow.targetApk } else { $taskRow.apk }
 if ($taskApkName -like "*-$taskSequence.apk") { $IncludeBuildNumber=$true }
 if ($taskRow.serverSnapshotSha256 -and !$ContentSequence) {
  $taskServerBuild=if ($taskRow.sourceServerBuild) { $taskRow.sourceServerBuild } else { $taskRow.serverBuild }
  if ($taskServerBuild -lt [long]$taskSequence) { $ContentSequence=$taskServerBuild }
 }
}
if ($ContentSequence -gt 0) { $taskSequence=[string]$ContentSequence }
Invoke-Checked $taskNode @((Join-Path $taskRoot '../tools/build-update.cjs'),'--version',$PackageVersion,'--sequence',$taskSequence)
Invoke-Checked $taskPython @((Join-Path $PSScriptRoot 'verify-update-inputs.py'))
$taskManifest=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'AndroidManifest.xml'))
if($Debuggable){$taskManifest=$taskManifest.Replace('android:debuggable="false"','android:debuggable="true"')}
if($LoopbackCA){$taskManifest=$taskManifest.Replace('<application ','<application android:networkSecurityConfig="@xml/loopback_trust" ')}
[IO.File]::WriteAllText((Join-Path $taskBuild 'AndroidManifest.xml'),$taskManifest,[Text.UTF8Encoding]::new($false))
Invoke-Checked (Join-Path $taskTools 'aapt2.exe') @('compile','--dir',(Join-Path $PSScriptRoot 'res'),'-o',(Join-Path $taskBuild 'res.zip'))
$taskResourceFiles = @((Join-Path $taskBuild 'res.zip'))
if($LoopbackCA) {
 $taskTrustResources=Join-Path $taskBuild 'loopback-res.zip'
 Invoke-Checked (Join-Path $taskTools 'aapt2.exe') @('compile','--dir',(Join-Path $taskBuild 'loopback-res'),'-o',$taskTrustResources)
 $taskResourceFiles += $taskTrustResources
}
Invoke-Checked (Join-Path $taskTools 'aapt2.exe') (@('link','-I',$taskPlatform,'--manifest',(Join-Path $taskBuild 'AndroidManifest.xml'),'-o',(Join-Path $taskBuild 'resources.apk'),'--java',(Join-Path $taskBuild 'generated'),'--custom-package','com.maple.bzonline','--auto-add-overlay')+$taskResourceFiles)
$taskJava=@(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src\com\maple\bzonline'),(Join-Path $taskBuild 'generated') -Filter '*.java' -Recurse | ForEach-Object {$_.FullName})
Invoke-Checked (Join-Path $taskJdk 'bin\javac.exe') (@('-g:none','-encoding','UTF-8','-source','8','-target','8','-bootclasspath',($taskPlatform+';'+(Join-Path $taskTools 'core-lambda-stubs.jar')),'-d',(Join-Path $taskBuild 'classes'))+$taskJava)
$taskClasses=@(Get-ChildItem -LiteralPath (Join-Path $taskBuild 'classes\com\maple\bzonline') -Filter '*.class' -Recurse | ForEach-Object {$_.FullName})
Invoke-Checked (Join-Path $taskJdk 'bin\java.exe') (@('-cp',(Join-Path $taskTools 'lib\d8.jar'),'com.android.tools.r8.D8','--min-api','26','--lib',$taskPlatform,'--output',(Join-Path $taskBuild 'dex'))+$taskClasses)
Invoke-Checked $taskPython @((Join-Path $PSScriptRoot 'assemble-apk.py'))
Invoke-Checked (Join-Path $taskTools 'zipalign.exe') @('-f','-P','16','4',(Join-Path $taskBuild 'unsigned.apk'),(Join-Path $taskBuild 'aligned.apk'))
$taskKeystore=Join-Path $PSScriptRoot 'signing\local-release.jks';$taskPassword=Join-Path $PSScriptRoot 'signing\password.txt'
if(!(Test-Path -LiteralPath $taskKeystore)){
 $taskSecret=-join ((1..64)|ForEach-Object { '{0:x}' -f (Get-Random -Minimum 0 -Maximum 16) });[IO.File]::WriteAllText($taskPassword,$taskSecret,[Text.UTF8Encoding]::new($false))
 Invoke-Checked (Join-Path $taskJdk 'bin\keytool.exe') @('-genkeypair','-keystore',$taskKeystore,'-storepass:file',$taskPassword,'-keypass:file',$taskPassword,'-alias','bzoffline','-dname','CN=MapleBZ Offline, O=Local Game, C=CN','-keyalg','RSA','-keysize','3072','-validity','10000')
}
$taskVersion=([xml]$taskManifest).manifest.GetAttribute('versionName','http://schemas.android.com/apk/res/android')
$taskAppName=-join @([char]0x66b4,[char]0x8d70,[char]0x82f1,[char]0x96c4,[char]0x575b)
$taskSuffix=if ($IncludeBuildNumber) { '-' + ([xml]$taskManifest).manifest.GetAttribute('versionCode','http://schemas.android.com/apk/res/android') } else { '' }
$taskOutput=Join-Path $taskRoot ('../apk/'+$taskAppName+'-'+$taskVersion+$taskSuffix+$(if($QAArtifact){'-qa'}else{''})+'.apk')
$taskSigned=Join-Path $taskBuild 'signed.apk'
Invoke-Checked (Join-Path $taskJdk 'bin\java.exe') @('-jar',(Join-Path $taskTools 'lib\apksigner.jar'),'sign','--ks',$taskKeystore,'--ks-key-alias','bzoffline','--ks-pass',('file:'+$taskPassword),'--v1-signing-enabled','false','--v2-signing-enabled','true','--v3-signing-enabled','true','--v4-signing-enabled','false','--out',$taskSigned,(Join-Path $taskBuild 'aligned.apk'))
Invoke-Checked (Join-Path $taskJdk 'bin\java.exe') @('-jar',(Join-Path $taskTools 'lib\apksigner.jar'),'verify','--verbose',$taskSigned)
Move-Item -LiteralPath $taskSigned -Destination $taskOutput -Force
[IO.File]::WriteAllText(($taskOutput+'.sha256'),(Get-FileHash -LiteralPath $taskOutput -Algorithm SHA256).Hash.ToLower()+'  '+(Split-Path -Leaf $taskOutput)+[Environment]::NewLine,[Text.UTF8Encoding]::new($false))
Write-Output "APK: $taskOutput"
