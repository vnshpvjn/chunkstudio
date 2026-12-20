#!/usr/bin/env bash
set -euo pipefail

# Generates local signing keys for ChunkStudio releases without committing secrets.
# Outputs keys outside the repository (~/.tauri and ~/.android-keys).

TAURI_DIR="${HOME}/.tauri"
ANDROID_DIR="${HOME}/.android-keys"
mkdir -p "$TAURI_DIR" "$ANDROID_DIR"
chmod 700 "$TAURI_DIR" "$ANDROID_DIR"

echo "==> 1. Tauri Updater Keypair (Windows / macOS / Linux)"
if [[ -f "${TAURI_DIR}/chunkstudio.key" ]]; then
  echo "    Already exists at ${TAURI_DIR}/chunkstudio.key (skipping)."
else
  npx --yes @tauri-apps/cli@^2 signer generate -w "${TAURI_DIR}/chunkstudio.key"
  chmod 600 "${TAURI_DIR}/chunkstudio.key"
fi

echo
echo "==> 2. Android Release Keystore (.apk / .aab)"
if [[ -f "${ANDROID_DIR}/chunkstudio-release.jks" ]]; then
  echo "    Already exists at ${ANDROID_DIR}/chunkstudio-release.jks (skipping)."
else
  if ! command -v keytool >/dev/null 2>&1; then
    echo "    keytool not found (install JDK 17+ to generate Android keystore)."
  else
    read -r -s -p "    Enter new Android keystore password (min 6 chars): " KS_PASS
    echo
    if [[ ${#KS_PASS} -lt 6 ]]; then
      echo "    Error: password must be at least 6 characters."
      exit 1
    fi
    keytool -genkeypair -v \
      -keystore "${ANDROID_DIR}/chunkstudio-release.jks" \
      -alias chunkstudio \
      -keyalg RSA -keysize 2048 -validity 10000 \
      -storepass "$KS_PASS" -keypass "$KS_PASS" \
      -dname "CN=ChunkStudio, O=ChunkStudio, C=US"
    chmod 600 "${ANDROID_DIR}/chunkstudio-release.jks"
    base64 < "${ANDROID_DIR}/chunkstudio-release.jks" | tr -d '\n' > "${ANDROID_DIR}/chunkstudio-release.jks.base64.txt"
    chmod 600 "${ANDROID_DIR}/chunkstudio-release.jks.base64.txt"
    echo "    Saved keystore and base64 secret file under ${ANDROID_DIR}/"
  fi
fi

echo
echo "==> GitHub Actions Secrets to add (Settings -> Secrets and variables -> Actions):"
echo "    TAURI_SIGNING_PRIVATE_KEY         <- contents of ${TAURI_DIR}/chunkstudio.key"
echo "    TAURI_UPDATER_PUBKEY              <- contents of ${TAURI_DIR}/chunkstudio.key.pub"
echo "    TAURI_SIGNING_PRIVATE_KEY_PASSWORD<- your Tauri key password (optional)"
echo "    ANDROID_KEYSTORE_BASE64           <- contents of ${ANDROID_DIR}/chunkstudio-release.jks.base64.txt"
echo "    ANDROID_KEYSTORE_PASSWORD         <- your Android keystore password"
echo "    ANDROID_KEY_ALIAS                 <- chunkstudio"
echo "    ANDROID_KEY_PASSWORD              <- your Android keystore password"
echo
echo "Done. Never commit any files from ${TAURI_DIR} or ${ANDROID_DIR}."
