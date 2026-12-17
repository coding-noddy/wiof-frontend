<#
  Builds the WIOF Android app (a Trusted Web Activity: worldisonefamily.com in Chrome, full screen).

  Output, in android\:
    app-release-bundle.aab   upload this to Google Play
    app-release-signed.apk   install on a phone or emulator to try it

  Needs (set up once, see docs/ANDROID_APP.md):
    - Bubblewrap CLI in C:\Users\nmaul\wiof-app-tools
    - JDK 17 and the Android SDK in C:\Users\nmaul\.bubblewrap (config.json points at them)
    - the upload key in C:\Users\nmaul\wiof-android-keys (wiof-upload.jks + PASSWORD.txt); never in git

  Usage:
    .\scripts\build-android.ps1              build the version in android\twa-manifest.json
    .\scripts\build-android.ps1 -NextVersion bump the version (code +1, name you are asked for) first
#>
param(
  [switch]$NextVersion
)

$ErrorActionPreference = 'Continue'
$repo = Split-Path -Parent $PSScriptRoot
$android = Join-Path $repo 'android'
$bubblewrap = 'C:\Users\nmaul\wiof-app-tools\node_modules\@bubblewrap\cli\bin\bubblewrap.js'
$keys = 'C:\Users\nmaul\wiof-android-keys\PASSWORD.txt'

if (-not (Test-Path $bubblewrap)) { Write-Error "Bubblewrap not found at $bubblewrap"; exit 1 }
if (-not (Test-Path $keys)) { Write-Error "Upload key notes not found at $keys"; exit 1 }

$pw = ((Get-Content $keys | Select-String 'Password').ToString() -replace '.*: ', '')
$env:BUBBLEWRAP_KEYSTORE_PASSWORD = $pw
$env:BUBBLEWRAP_KEY_PASSWORD = $pw
# Bubblewrap runs "gradlew.bat" by name; make sure Windows finds the project's own copy.
$env:PATH = "$android;" + $env:PATH

Set-Location $android
if ($NextVersion) {
  # Asks for the new version name and raises the version code by one.
  node $bubblewrap update
  if ($LASTEXITCODE -ne 0) { Write-Error 'bubblewrap update failed'; exit 1 }
}

# Keep rules for the code shrinker (app\proguard-rules.pro). `bubblewrap update` regenerates
# app\build.gradle without them, and without them the app crashes on launch.
$gradle = Join-Path $android 'app\build.gradle'
$gradleText = Get-Content $gradle -Raw
if ($gradleText -notmatch 'proguard-rules\.pro') {
  $gradleText = $gradleText -replace "minifyEnabled true", "minifyEnabled true`r`n            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'"
  [System.IO.File]::WriteAllText($gradle, $gradleText)
  Write-Host 'Added the shrinker keep rules to app\build.gradle'
}
if (-not (Test-Path (Join-Path $android 'app\proguard-rules.pro'))) { Write-Error 'app\proguard-rules.pro is missing'; exit 1 }

# Bubblewrap's "Site settings" shortcut must stay on: turning it off crashes the app on Android 15
# ("Component class ...ManageDataLauncherActivity does not exist").
if ((Get-Content (Join-Path $android 'twa-manifest.json') -Raw) -match '"enableSiteSettingsShortcut":\s*false') {
  Write-Error 'Set "enableSiteSettingsShortcut": true in android\twa-manifest.json, then run with -NextVersion (or bubblewrap update).'; exit 1
}

# "n": the project is kept in git, so there is no need to regenerate it from the live manifest.
"n" | node $bubblewrap build --skipPwaValidation
if ($LASTEXITCODE -ne 0) { Write-Error 'Build failed'; exit 1 }

Get-ChildItem app-release-bundle.aab, app-release-signed.apk | Select-Object Name, Length, LastWriteTime
