# Rerun the Android launch smoke check against a connected emulator or device.
# Requires adb on PATH, or ANDROID_HOME set to an SDK that contains platform-tools.
# Cold-starts the release activity and waits until the map controls are present.
$ErrorActionPreference = 'Stop'
$adb = if ($env:ANDROID_HOME) { Join-Path $env:ANDROID_HOME 'platform-tools\adb.exe' } else { 'adb' }
& $adb start-server | Out-Null
$devices = & $adb devices | Select-String 'device$'
if (-not $devices) { throw 'No Android device is connected.' }
& $adb shell am force-stop com.rscapp.metric
& $adb shell am start -n com.rscapp.metric/.MainActivity | Out-Null
$dump = Join-Path $env:TEMP 'rsc-smoke.xml'
$required = @('Open map tab', 'Open graph tab', 'Open education tab')
$text = ''
$ready = $false
for ($i = 0; $i -lt 12; $i++) {
  Start-Sleep -Seconds 2
  & $adb shell rm -f /sdcard/rsc-smoke.xml | Out-Null
  & $adb shell uiautomator dump /sdcard/rsc-smoke.xml | Out-Null
  & $adb pull /sdcard/rsc-smoke.xml $dump | Out-Null
  $text = Get-Content $dump -Raw
  $missing = @($required | Where-Object { $text -notmatch [regex]::Escape($_) })
  $mapReady = ($text -match 'Acercar mapa' -or $text -match 'Zoom in map') -and ($text -match 'text="Alerta"' -or $text -match 'text="Alert"')
  if ($missing.Count -eq 0 -and $mapReady) {
    $ready = $true
    break
  }
}
if (-not $ready) {
  throw 'The map controls were not ready. Expected the three tabs, the alert button, and Acercar mapa or Zoom in map.'
}
Write-Host 'SMOKE_PASS tabs=map,graph,education map=alert+zoom package=com.rscapp.metric'
