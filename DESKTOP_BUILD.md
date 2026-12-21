# ChunkStudio Native Builds (Windows, macOS, Linux, Arch, Android, iOS)

ChunkStudio builds natively for **6 platforms** via **Rust + Tauri v2** entirely inside GitHub Actions—no Mac, iPhone, or Android Studio required locally.

## Platforms Built Automatically

| Platform | Outputs | Runner |
| --- | --- | --- |
| **Windows 11 (x64)** | `*-setup.exe` (NSIS), `*.msi`, `.sig` | `windows-latest` |
| **macOS Universal (M-series + Intel)** | `*.dmg`, `*.app.tar.gz`, `.sig` | `macos-latest` |
| **Arch Linux (x86_64)** | `*.pkg.tar.zst` (real `makepkg`) | `archlinux:latest` |
| **Universal Linux (x64)** | `.AppImage`, `.deb`, `.rpm`, `.sig` | `ubuntu-22.04` |
| **Android** | `*_android-universal.apk`, `*.aab` | `ubuntu-latest` |
| **iOS (iPhone / iPad)** | `*.ipa` (signed with Apple secrets or unsigned for sideloading) | `macos-latest` |

Every release also publishes **`SHA256SUMS.txt`** (verified automatically by the desktop in-app updater before launching any installer) and **`latest.json`** when Tauri signing keys are configured.

## Triggering a Release

1. **Push to `main`** or **push a tag** (`git tag v1.4.0 && git push origin v1.4.0`).
2. Or open **GitHub → Actions → Build & Release → Run workflow**.
3. Make sure your repository is **public** if you want the in-app **Updates** button to detect and download releases without authentication.

## One-Time Signing Key Setup (Keep Private Keys Off GitHub Source)

Never commit private keys into the repository. Run the included helper script locally once:

- **Linux / macOS / WSL**:
  ```bash
  chmod +x scripts/generate-signing-keys.sh
  ./scripts/generate-signing-keys.sh
  ```
- **Windows (PowerShell)**:
  ```powershell
  .\scripts\generate-signing-keys.ps1
  ```

This generates keys outside the repo (`~/.tauri/` and `~/.android-keys/`) and prints the exact secrets to add under **GitHub → Settings → Secrets and variables → Actions**:

### Desktop In-Place Auto-Update (Windows, macOS, Linux AppImage)
- `TAURI_SIGNING_PRIVATE_KEY` → contents of `~/.tauri/chunkstudio.key`
- `TAURI_UPDATER_PUBKEY` → contents of `~/.tauri/chunkstudio.key.pub`
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` → chosen password (optional if blank)

### Android Release Signing (Optional — falls back to ephemeral CI key)
- `ANDROID_KEYSTORE_BASE64` → contents of `~/.android-keys/chunkstudio-release.jks.base64.txt`
- `ANDROID_KEYSTORE_PASSWORD` → keystore password
- `ANDROID_KEY_ALIAS` → `chunkstudio`
- `ANDROID_KEY_PASSWORD` → key password

> Tip: Add a permanent Android keystore once so future `.apk` updates install cleanly over older versions without uninstalling first.

### Apple macOS Notarization & iOS Signing (Optional)
- **macOS**: `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`
- **iOS**: `IOS_CERTIFICATE_BASE64`, `IOS_CERTIFICATE_PASSWORD`, `IOS_PROVISIONING_PROFILE_BASE64`, `APPLE_TEAM_ID`

Without Apple secrets, macOS still outputs a working universal `.dmg` (ad-hoc signed—use **Right-click → Open** on first launch), and iOS outputs `*-ios-unsigned.ipa` ready to sideload via **AltStore** or **Sideloadly**.

## Installing & Verifying

### Verify download checksum manually (optional)
```bash
# Linux / macOS
sha256sum -c SHA256SUMS.txt --ignore-missing
# Windows PowerShell
Get-FileHash .\ChunkStudio_* -Algorithm SHA256
```

### Install by OS
- **Windows 11**: Run `*-setup.exe` (or `.msi`).
- **macOS**: Open `*.dmg` and drag **ChunkStudio** to Applications. First launch of an ad-hoc build: **Right-click → Open** (or `xattr -cr /Applications/ChunkStudio.app`).
- **Arch Linux**: `sudo pacman -U chunkstudio-*.pkg.tar.zst`
- **Debian / Ubuntu**: `sudo dpkg -i ChunkStudio_*.deb`
- **Fedora / RHEL**: `sudo rpm -i ChunkStudio-*.rpm`
- **Android**: Download and open `ChunkStudio_*_android-universal.apk`.
- **iOS**: Install signed `.ipa`, or sideload `*-ios-unsigned.ipa` using AltStore or Sideloadly.

## Local Development (Optional)
```bash
npm install
npm run tauri:dev
npm run tauri:build
```
