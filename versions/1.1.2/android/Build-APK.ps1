param(
 [string]$PackageVersion,
 [switch]$Debuggable,
 [switch]$SkipAssets,
 [switch]$QAArtifact,
 [switch]$CandidateArtifact,
 [string]$ToolchainRoot = $env:BZ_ANDROID_TOOLCHAIN,
 [string]$Python = $env:BZ_PYTHON
)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
if (!$PackageVersion) { throw 'Ask the user for this package version before building, then pass -PackageVersion.' }
if ($PackageVersion -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid package version.' }
$taskPackage=Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $taskRoot 'package.json') | ConvertFrom-Json
$taskSourceVersion=$taskPackage.version
$taskApkVersion=if ($taskPackage.apkVersion) { $taskPackage.apkVersion } else { $taskSourceVersion }
$taskRelease=Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $taskRoot 'server/offline-release.json') | ConvertFrom-Json
$taskXml=([xml](Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $PSScriptRoot 'AndroidManifest.xml'))).manifest
$taskCode=$taskXml.GetAttribute('versionCode','http://schemas.android.com/apk/res/android')
$taskManifestVersion=([xml](Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $PSScriptRoot 'AndroidManifest.xml'))).manifest.GetAttribute('versionName','http://schemas.android.com/apk/res/android')
if ($PackageVersion -ne $taskApkVersion -or $PackageVersion -ne $taskManifestVersion -or (Split-Path -Leaf $taskRoot) -ne $taskSourceVersion -or $taskRelease.version -ne $taskSourceVersion -or $taskRelease.build -ne [int]$taskCode -or ($taskPackage.apkVersion -and $taskRelease.apkVersion -ne $taskApkVersion)) { throw 'Offline framework, release and Android metadata must match.' }
$taskBuild=Join-Path $PSScriptRoot 'build'
if (!$ToolchainRoot) { $ToolchainRoot = Join-Path $taskRoot '../../ori/toolchain/android' }
$taskJdk=(Get-ChildItem -LiteralPath (Join-Path $ToolchainRoot 'jdk') -Directory | Select-Object -First 1).FullName
$taskZig=(Get-ChildItem -LiteralPath (Join-Path $ToolchainRoot 'zig') -Directory | Select-Object -First 1).FullName
$taskTools=(Get-ChildItem -LiteralPath (Join-Path $ToolchainRoot 'build-tools') -Directory | Select-Object -First 1).FullName
$taskPlatform=(Get-ChildItem -LiteralPath (Join-Path $ToolchainRoot 'platforms') -Filter android.jar -Recurse | Select-Object -First 1).FullName
$taskNode=(Get-ChildItem -LiteralPath (Join-Path $ToolchainRoot 'node') -Filter libnode.so -Recurse | Where-Object {$_.FullName -match 'arm64-v8a'} | Select-Object -First 1).Directory.Parent.FullName
if (!$Python) { $Python = (Get-Command python -ErrorAction Stop).Source }
$taskPython = $Python
function Invoke-Checked {param([string]$File,[string[]]$Arguments) & $File @Arguments; if($LASTEXITCODE -ne 0){throw "Build command failed: $File"}}
New-Item -ItemType Directory -Force -Path $taskBuild,(Join-Path $taskBuild 'classes'),(Join-Path $taskBuild 'dex'),(Join-Path $taskBuild 'jni'),(Join-Path $taskBuild 'jni-include'),(Join-Path $PSScriptRoot 'signing'),(Join-Path $taskRoot '../apk') | Out-Null
if(!$SkipAssets){Invoke-Checked $taskPython @((Join-Path $PSScriptRoot 'package-assets.py'))}
$taskJniMd=@'
#ifndef JNI_MD_H
#define JNI_MD_H
#define JNIEXPORT __attribute__((visibility("default")))
#define JNIIMPORT
#define JNICALL
typedef int jint;
typedef long long jlong;
typedef signed char jbyte;
#endif
'@
[IO.File]::WriteAllText((Join-Path $taskBuild 'jni-include\jni_md.h'),$taskJniMd,[Text.UTF8Encoding]::new($false))
[IO.File]::WriteAllText((Join-Path $taskBuild 'jni-include\stdio.h'),'',[Text.UTF8Encoding]::new($false))
$env:ZIG_GLOBAL_CACHE_DIR=Join-Path $taskBuild 'zig-global-cache'
$env:ZIG_LOCAL_CACHE_DIR=Join-Path $taskBuild 'zig-local-cache'
foreach($taskAbi in @('arm64-v8a','x86_64')){
 $taskTarget=if($taskAbi -eq 'arm64-v8a'){'aarch64-linux-android'}else{'x86_64-linux-android'}
 New-Item -ItemType Directory -Force -Path (Join-Path $taskBuild "jni\$taskAbi") | Out-Null
 Invoke-Checked (Join-Path $taskZig 'zig.exe') @('cc','-target',$taskTarget,'-shared','-fPIC','-nostdlib','-O2','-g0','-ffile-compilation-dir=.','-Wl,--strip-all',('-ffile-prefix-map='+$taskRoot+'=.'),('-fdebug-prefix-map='+$taskRoot+'=.'),'-Wl,-z,max-page-size=16384','-Wl,-soname,libbznode.so','-I',(Join-Path $taskBuild 'jni-include'),'-I',(Join-Path $taskJdk 'include'),(Join-Path $PSScriptRoot 'native\bridge.c'),(Join-Path $taskNode "$taskAbi\libnode.so"),'-o',(Join-Path $taskBuild "jni\$taskAbi\libbznode.so"))
 Copy-Item -LiteralPath (Join-Path $taskNode "$taskAbi\libnode.so") -Destination (Join-Path $taskBuild "jni\$taskAbi\libnode.so") -Force
 Copy-Item -LiteralPath (Join-Path $ToolchainRoot "cpp\$taskAbi\libc++_shared.so") -Destination (Join-Path $taskBuild "jni\$taskAbi\libc++_shared.so") -Force
}
Invoke-Checked $taskPython @((Join-Path $PSScriptRoot 'privacy.py'),'native',(Join-Path $taskBuild 'jni'))
$taskManifest=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'AndroidManifest.xml'))
if($Debuggable){$taskManifest=$taskManifest.Replace('android:debuggable="false"','android:debuggable="true"')}
[IO.File]::WriteAllText((Join-Path $taskBuild 'AndroidManifest.xml'),$taskManifest,[Text.UTF8Encoding]::new($false))
Invoke-Checked (Join-Path $taskTools 'aapt2.exe') @('compile','--dir',(Join-Path $PSScriptRoot 'res'),'-o',(Join-Path $taskBuild 'res.zip'))
Invoke-Checked (Join-Path $taskTools 'aapt2.exe') @('link','-I',$taskPlatform,'--manifest',(Join-Path $taskBuild 'AndroidManifest.xml'),'-o',(Join-Path $taskBuild 'resources.apk'),'--java',(Join-Path $taskBuild 'generated'),'--auto-add-overlay',(Join-Path $taskBuild 'res.zip'))
$taskJava=@(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src'),(Join-Path $taskBuild 'generated') -Filter '*.java' -Recurse | ForEach-Object {$_.FullName})
Invoke-Checked (Join-Path $taskJdk 'bin\javac.exe') (@('-g:none','-encoding','UTF-8','-source','8','-target','8','-bootclasspath',($taskPlatform+';'+(Join-Path $taskTools 'core-lambda-stubs.jar')),'-d',(Join-Path $taskBuild 'classes'))+$taskJava)
$taskClasses=@(Get-ChildItem -LiteralPath (Join-Path $taskBuild 'classes') -Filter '*.class' -Recurse | ForEach-Object {$_.FullName})
Invoke-Checked (Join-Path $taskJdk 'bin\java.exe') (@('-cp',(Join-Path $taskTools 'lib\d8.jar'),'com.android.tools.r8.D8','--min-api','26','--lib',$taskPlatform,'--output',(Join-Path $taskBuild 'dex'))+$taskClasses)
Invoke-Checked $taskPython @((Join-Path $PSScriptRoot 'assemble-apk.py'))
Invoke-Checked (Join-Path $taskTools 'zipalign.exe') @('-f','-P','16','4',(Join-Path $taskBuild 'unsigned.apk'),(Join-Path $taskBuild 'aligned.apk'))
$taskKeystore=Join-Path $PSScriptRoot 'signing\local-release.jks';$taskPassword=Join-Path $PSScriptRoot 'signing\password.txt'
if(!(Test-Path -LiteralPath $taskKeystore)){
 $taskSecret=-join ((1..64)|ForEach-Object { '{0:x}' -f (Get-Random -Minimum 0 -Maximum 16) });[IO.File]::WriteAllText($taskPassword,$taskSecret,[Text.UTF8Encoding]::new($false))
 Invoke-Checked (Join-Path $taskJdk 'bin\keytool.exe') @('-genkeypair','-keystore',$taskKeystore,'-storepass:file',$taskPassword,'-keypass:file',$taskPassword,'-alias','bzoffline','-dname','CN=MapleBZ Offline, O=Local Game, C=CN','-keyalg','RSA','-keysize','3072','-validity','10000')
}
$taskVersion=([xml]$taskManifest).manifest.GetAttribute('versionName','http://schemas.android.com/apk/res/android')
$taskOutput=Join-Path $taskRoot ('../apk/MapleBZ-Offline-'+$taskVersion+$(if($taskPackage.apkVersion){'-'+$taskCode})+$(if($QAArtifact){'-qa'}elseif($CandidateArtifact){'-candidate'}else{''})+'.apk')
$taskSigned=Join-Path $taskBuild 'signed.apk'
Invoke-Checked (Join-Path $taskJdk 'bin\java.exe') @('-jar',(Join-Path $taskTools 'lib\apksigner.jar'),'sign','--ks',$taskKeystore,'--ks-key-alias','bzoffline','--ks-pass',('file:'+$taskPassword),'--v1-signing-enabled','false','--v2-signing-enabled','true','--v3-signing-enabled','true','--v4-signing-enabled','false','--out',$taskSigned,(Join-Path $taskBuild 'aligned.apk'))
Invoke-Checked (Join-Path $taskJdk 'bin\java.exe') @('-jar',(Join-Path $taskTools 'lib\apksigner.jar'),'verify','--verbose',$taskSigned)
Invoke-Checked $taskPython @((Join-Path $PSScriptRoot 'privacy.py'),'audit',$taskSigned)
Move-Item -LiteralPath $taskSigned -Destination $taskOutput -Force
(Get-FileHash -LiteralPath $taskOutput -Algorithm SHA256).Hash.ToLower()+'  '+(Split-Path -Leaf $taskOutput) | Set-Content -LiteralPath ($taskOutput+'.sha256')
Write-Output "APK: $taskOutput"
