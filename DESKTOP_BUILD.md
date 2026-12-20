# ChunkStudio Desktop Builds (Rust + Tauri v2)

ChunkStudio ships as a lightweight native desktop application powered by **Rust + Tauri v2** for **Windows 11** and **Arch Linux** (plus universal Linux AppImage, DEB, and RPM).

## Automatic GitHub Actions Builds

Push this project to GitHub. The workflow in `.github/workflows/release-desktop.yml` automatically builds:

- **Windows 11 (x64)**: `ChunkStudio_<ver>_x64-setup.exe` (NSIS) and `.msi`
- **Arch Linux (x86_64)**: native `chunkstudio-<ver>-1-x86_64.pkg.tar.zst` built inside `archlinux:latest` via `makepkg`
- **Universal Linux**: `.AppImage`, `.deb`, and `.rpm`
- **Checksums**: `SHA256SUMS.txt` for every file

### How to trigger a release
1. **Push to `main`**: Builds all three targets and saves installers under **Actions → Artifacts**.
2. **Push a version tag** (creates a full **GitHub Release** with attached installers):
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
3. **Manual run**: Open **GitHub → Actions → Build & Release Desktop → Run workflow**.

## Installing

### Arch Linux
Install the downloaded native package with `pacman`:
```bash
sudo pacman -U chunkstudio-*.pkg.tar.zst
```

Or build and install directly from source on Arch Linux:
```bash
sudo pacman -S --needed base-devel webkit2gtk-4.1 gtk3 librsvg libappindicator-gtk3 libsoup3 openssl patchelf nodejs npm rust
cd packaging/arch
makepkg -si
```

Or run the portable AppImage directly:
```bash
chmod +x ChunkStudio_*.AppImage
./ChunkStudio_*.AppImage
```

### Windows 11
1. Download `ChunkStudio_<ver>_x64-setup.exe` (recommended) or `ChunkStudio_<ver>_x64_en-US.msi` from the GitHub Release or Actions artifact.
2. Run the installer. Windows 11 includes Microsoft Edge WebView2 by default, so startup is instant and no separate runtime is required.

> Note: Unsigned installers may show a Windows SmartScreen prompt on first run—click **More info → Run anyway** (or add code-signing secrets to the workflow for signed releases).

## Automatic In-Place Updates (Public / Private Keys)

Never commit a private signing key to GitHub. Generate your keypair privately once:

```bash
npx --yes @tauri-apps/cli@^2 signer generate -w ~/.tauri/chunkstudio.key
```

This creates two files on your computer:
- `~/.tauri/chunkstudio.key` — **private key** (keep secret)
- `~/.tauri/chunkstudio.key.pub` — **public key**

Add them under **GitHub Repository → Settings → Secrets and variables → Actions**:
1. `TAURI_SIGNING_PRIVATE_KEY` → full contents of `~/.tauri/chunkstudio.key`
2. `TAURI_UPDATER_PUBKEY` → full contents of `~/.tauri/chunkstudio.key.pub`
3. `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` → password you chose during generation (optional if blank)

Once added, every GitHub Actions release automatically signs Windows 11 and Linux AppImage builds, attaches `.sig` files, and generates `latest.json` so the in-app update icon installs upgrades directly in place.

## Local Development (Optional)
```bash
npm install
npm run tauri:dev     # Launch native desktop window in dev mode
npm run tauri:build   # Build native release installer for your current OS
```
