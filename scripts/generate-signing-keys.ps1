# Generates local signing keys for ChunkStudio releases outside the repository.
# Run in PowerShell: .\scripts\generate-signing-keys.ps1

$ErrorActionPreference = "Stop"

$TauriDir = Join-Path $HOME ".tauri"
$AndroidDir = Join-Path $HOME ".android-keys"
New-Item -ItemType Directory -Force -Path $TauriDir, $AndroidDir | Out-Null

Write-Host "==> 1. Tauri Updater Keypair (Windows / macOS / Linux)"
$TauriKey = Join-Path $TauriDir "chunkstudio.key"
if (Test-Path $TauriKey) {
  Write-Host "    Already exists at $TauriKey (skipping)."
} else {
  npx --yes @tauri-apps/cli@^2 signer generate -w $TauriKey
}

Write-Host ""
Write-Host "==> 2. Android Release Keystore (.apk / .aab)"
$Keystore = Join-Path $AndroidDir "chunkstudio-release.jks"
if (Test-Path $Keystore) {
  Write-Host "    Already exists at $Keystore (skipping)."
} elseif (-not (Get-Command keytool -ErrorAction SilentlyContinue)) {
  Write-Host "    keytool not found (install JDK 17+ to generate Android keystore)."
} else {
  $Secure = Read-Host "    Enter new Android keystore password (min 6 chars)" -AsSecureString
  $Bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
  $Pass = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($Bstr)
  [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Bstr)
  if ($Pass.Length -lt 6) {
    throw "Password must be at least 6 characters."
  }
  & keytool -genkeypair -v `
    -keystore $Keystore `
    -alias chunkstudio `
    -keyalg RSA -keysize 2048 -validity 10000 `
    -storepass $Pass -keypass $Pass `
    -dname "CN=ChunkStudio, O=ChunkStudio, C=US"
  $Bytes = [System.IO.File]::ReadAllBytes($Keystore)
  $B64 = [Convert]::ToBase64String($Bytes)
  Set-Content -Path (Join-Path $AndroidDir "chunkstudio-release.jks.base64.txt") -Value $B64 -NoNewline
  Write-Host "    Saved keystore and base64 secret file under $AndroidDir"
}

Write-Host ""
Write-Host "==> GitHub Actions Secrets (Settings -> Secrets and variables -> Actions):"
Write-Host "    TAURI_SIGNING_PRIVATE_KEY          <- contents of $TauriKey"
Write-Host "    TAURI_UPDATER_PUBKEY               <- contents of $TauriKey.pub"
Write-Host "    TAURI_SIGNING_PRIVATE_KEY_PASSWORD <- your Tauri key password (optional)"
Write-Host "    ANDROID_KEYSTORE_BASE64            <- contents of $(Join-Path $AndroidDir 'chunkstudio-release.jks.base64.txt')"
Write-Host "    ANDROID_KEYSTORE_PASSWORD          <- your Android keystore password"
Write-Host "    ANDROID_KEY_ALIAS                  <- chunkstudio"
Write-Host "    ANDROID_KEY_PASSWORD               <- your Android keystore password"
