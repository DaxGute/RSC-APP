# Rerun the Android launch smoke check against a connected emulator or device.
# Requires adb on PATH, or ANDROID_HOME set to an SDK that contains platform-tools.
$ErrorActionPreference = 'Stop'
$adb = if ($env:ANDROID_HOME) { Join-Path $env:ANDROID_HOME 'platform-tools\adb.exe' } else { 'adb' }
& $adb start-server | Out-Null
$devices = & $adb devices | Select-String 'device$'
if (-not $devices) { throw 'No Android device is connected.' }
& $adb shell am start -n com.rscapp.metric/.MainActivity | Out-Null
& $adb shell 'sleep 8; echo BOOTED' | Out-Null
$dump = Join-Path $env:TEMP 'rsc-smoke.xml'
& $adb shell uiautomator dump /sdcard/rsc-smoke.xml | Out-Null
& $adb pull /sdcard/rsc-smoke.xml $dump | Out-Null
$text = Get-Content $dump -Raw
$required = @('Open map tab', 'Open graph tab', 'Open education tab')
$missing = @($required | Where-Object { $text -notmatch [regex]::Escape($_) })
if ($missing.Count -gt 0) {
  throw ("Missing UI labels: " + ($missing -join ', '))
}
Write-Host 'SMOKE_PASS tabs=map,graph,education package=com.rscapp.metric'
