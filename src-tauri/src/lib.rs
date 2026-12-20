use serde::Serialize;

#[cfg(desktop)]
#[derive(Serialize)]
struct NativeUpdateCheck {
    configured: bool,
    available: bool,
    version: Option<String>,
    body: Option<String>,
    error: Option<String>,
}

#[derive(Serialize)]
struct RuntimeInfo {
    version: String,
    platform: String,
}

fn detect_os_platform() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        "windows"
    }
    #[cfg(target_os = "macos")]
    {
        "macos"
    }
    #[cfg(target_os = "android")]
    {
        "android"
    }
    #[cfg(target_os = "ios")]
    {
        "ios"
    }
    #[cfg(target_os = "linux")]
    {
        if let Ok(os_release) = std::fs::read_to_string("/etc/os-release") {
            let lower = os_release.to_lowercase();
            if lower.contains("id=arch")
                || lower.contains("id_like=arch")
                || lower.contains("id_like=\"arch")
                || lower.contains("arch linux")
                || lower.contains("cachyos")
                || lower.contains("endeavouros")
                || lower.contains("manjaro")
                || lower.contains("garuda")
            {
                return "arch";
            }
        }
        "linux"
    }
    #[cfg(not(any(
        target_os = "windows",
        target_os = "macos",
        target_os = "android",
        target_os = "ios",
        target_os = "linux"
    )))]
    {
        "other"
    }
}

#[tauri::command]
fn get_app_version(app: tauri::AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
fn get_runtime_info(app: tauri::AppHandle) -> RuntimeInfo {
    RuntimeInfo {
        version: app.package_info().version.to_string(),
        platform: detect_os_platform().to_string(),
    }
}

#[tauri::command]
fn restart_app(app: tauri::AppHandle) {
    app.restart();
}

#[cfg(desktop)]
fn is_allowed_asset_url(url: &str) -> bool {
    url.starts_with("https://github.com/")
        || url.starts_with("https://objects.githubusercontent.com/")
        || url.starts_with("https://release-assets.githubusercontent.com/")
}

#[cfg(desktop)]
fn is_safe_installer_name(name: &str) -> bool {
    if name.is_empty() || name.starts_with('.') || name.contains("..") {
        return false;
    }
    let chars_ok = name
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'));
    if !chars_ok {
        return false;
    }
    let lower = name.to_lowercase();
    lower.ends_with(".exe")
        || lower.ends_with(".msi")
        || lower.ends_with(".dmg")
        || lower.ends_with(".pkg.tar.zst")
        || lower.ends_with(".appimage")
        || lower.ends_with(".deb")
        || lower.ends_with(".rpm")
}

#[cfg(desktop)]
fn is_valid_sha256_hex(hash: &str) -> bool {
    hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit())
}

#[cfg(desktop)]
fn verify_file_sha256(path: &std::path::Path, expected_hex: &str) -> Result<(), String> {
    use std::process::Command;

    let expected = expected_hex.trim().to_ascii_lowercase();
    if !is_valid_sha256_hex(&expected) {
        return Err("Invalid SHA-256 checksum format.".to_string());
    }

    #[cfg(target_os = "windows")]
    let output = Command::new("certutil")
        .args(["-hashfile"])
        .arg(path)
        .arg("SHA256")
        .output()
        .map_err(|e| format!("Failed to verify checksum: {e}"))?;

    #[cfg(target_os = "macos")]
    let output = Command::new("shasum")
        .args(["-a", "256"])
        .arg(path)
        .output()
        .map_err(|e| format!("Failed to verify checksum: {e}"))?;

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let output = Command::new("sha256sum")
        .arg(path)
        .output()
        .map_err(|e| format!("Failed to verify checksum: {e}"))?;

    if !output.status.success() {
        return Err("Checksum tool failed on downloaded file.".to_string());
    }

    let stdout = String::from_utf8_lossy(&output.stdout).to_ascii_lowercase();
    let actual = stdout
        .lines()
        .find_map(|line| {
            let token = line.split_whitespace().next()?.trim();
            if is_valid_sha256_hex(token) {
                Some(token.to_string())
            } else {
                None
            }
        })
        .ok_or_else(|| "Could not parse SHA-256 checksum output.".to_string())?;

    if actual != expected {
        let _ = std::fs::remove_file(path);
        return Err("Checksum verification failed. Deleted corrupted download.".to_string());
    }

    Ok(())
}

#[cfg(desktop)]
#[tauri::command]
async fn download_and_install_asset(
    app: tauri::AppHandle,
    url: String,
    file_name: String,
    expected_sha256: Option<String>,
) -> Result<String, String> {
    if !is_allowed_asset_url(&url) {
        return Err("Only GitHub release download URLs are allowed.".to_string());
    }
    if !is_safe_installer_name(&file_name) {
        return Err("Unsupported installer file name.".to_string());
    }

    tauri::async_runtime::spawn_blocking(move || {
        use std::process::Command;

        let dir = std::env::temp_dir().join("chunkstudio-update");
        std::fs::create_dir_all(&dir)
            .map_err(|e| format!("Failed to create temp folder: {e}"))?;
        let dest = dir.join(&file_name);
        let _ = std::fs::remove_file(&dest);

        #[cfg(target_os = "windows")]
        let curl_bin = "curl.exe";
        #[cfg(not(target_os = "windows"))]
        let curl_bin = "curl";

        let dl_status = Command::new(curl_bin)
            .args([
                "-fsSL",
                "--retry",
                "2",
                "--connect-timeout",
                "15",
                "--speed-limit",
                "1024",
                "--speed-time",
                "30",
                "-o",
            ])
            .arg(&dest)
            .arg(&url)
            .status()
            .map_err(|e| format!("Failed to run {curl_bin}: {e}"))?;

        if !dl_status.success() {
            let _ = std::fs::remove_file(&dest);
            return Err("Download failed. Check your connection or download from GitHub.".to_string());
        }

        let meta = std::fs::metadata(&dest)
            .map_err(|e| format!("Downloaded file is missing: {e}"))?;
        if meta.len() == 0 {
            let _ = std::fs::remove_file(&dest);
            return Err("Downloaded file is empty.".to_string());
        }

        if let Some(ref expected) = expected_sha256 {
            let trimmed = expected.trim();
            if !trimmed.is_empty() {
                verify_file_sha256(&dest, trimmed)?;
            }
        }

        let lower = file_name.to_lowercase();

        #[cfg(target_os = "windows")]
        {
            let res = if lower.ends_with(".msi") {
                Command::new("msiexec").arg("/i").arg(&dest).spawn()
            } else {
                Command::new(&dest).spawn()
            };
            res.map_err(|e| format!("Failed to launch installer: {e}"))?;
            app.exit(0);
            return Ok("Launching installer…".to_string());
        }

        #[cfg(target_os = "linux")]
        {
            use std::os::unix::fs::PermissionsExt;

            if lower.ends_with(".appimage") {
                let mut perms = std::fs::metadata(&dest)
                    .map_err(|e| format!("Failed to read permissions: {e}"))?
                    .permissions();
                perms.set_mode(0o755);
                std::fs::set_permissions(&dest, perms.clone())
                    .map_err(|e| format!("Failed to make AppImage executable: {e}"))?;

                if let Some(current_appimage) = std::env::var_os("APPIMAGE") {
                    let target = std::path::PathBuf::from(current_appimage);
                    if target.exists() {
                        if let Some(base_name) = target.file_name() {
                            let mut staged_name = base_name.to_os_string();
                            staged_name.push(".new");
                            let staged = target.with_file_name(staged_name);
                            if std::fs::copy(&dest, &staged).is_ok() {
                                let _ = std::fs::set_permissions(&staged, perms);
                                if std::fs::rename(&staged, &target).is_ok() {
                                    let _ = std::fs::remove_file(&dest);
                                    let _ = Command::new(&target).spawn();
                                    app.exit(0);
                                    return Ok("Updated AppImage and restarting…".to_string());
                                }
                                let _ = std::fs::remove_file(&staged);
                            }
                        }
                    }
                }
                Command::new(&dest)
                    .spawn()
                    .map_err(|e| format!("Failed to launch AppImage: {e}"))?;
                app.exit(0);
                return Ok("Launching updated AppImage…".to_string());
            }

            if lower.ends_with(".pkg.tar.zst") {
                let status = Command::new("pkexec")
                    .args(["pacman", "-U", "--noconfirm"])
                    .arg(&dest)
                    .status()
                    .map_err(|_| format!("Saved to {}. Install with: sudo pacman -U \"{}\"", dest.display(), dest.display()))?;
                if !status.success() {
                    return Err(format!("Installation cancelled or failed. File saved at {}.", dest.display()));
                }
                let _ = std::fs::remove_file(&dest);
                return Ok("INSTALLED_RESTART".to_string());
            }

            if lower.ends_with(".deb") {
                let status = Command::new("pkexec")
                    .args(["dpkg", "-i"])
                    .arg(&dest)
                    .status()
                    .map_err(|_| format!("Saved to {}. Install with: sudo dpkg -i \"{}\"", dest.display(), dest.display()))?;
                if !status.success() {
                    return Err(format!("Installation cancelled or failed. File saved at {}.", dest.display()));
                }
                let _ = std::fs::remove_file(&dest);
                return Ok("INSTALLED_RESTART".to_string());
            }

            if lower.ends_with(".rpm") {
                let status = Command::new("pkexec")
                    .args(["rpm", "-Uvh"])
                    .arg(&dest)
                    .status()
                    .map_err(|_| format!("Saved to {}. Install with: sudo rpm -Uvh \"{}\"", dest.display(), dest.display()))?;
                if !status.success() {
                    return Err(format!("Installation cancelled or failed. File saved at {}.", dest.display()));
                }
                let _ = std::fs::remove_file(&dest);
                return Ok("INSTALLED_RESTART".to_string());
            }

            return Err(format!("File saved to {}.", dest.display()));
        }

        #[cfg(target_os = "macos")]
        {
            if lower.ends_with(".dmg") {
                let mnt = dir.join("mnt");
                let _ = std::fs::remove_dir_all(&mnt);
                std::fs::create_dir_all(&mnt)
                    .map_err(|e| format!("Failed to prepare mount point: {e}"))?;

                let attach = Command::new("hdiutil")
                    .args(["attach", "-nobrowse", "-readonly", "-mountpoint"])
                    .arg(&mnt)
                    .arg(&dest)
                    .status()
                    .map_err(|e| format!("Failed to mount DMG: {e}"))?;

                if attach.success() {
                    let app_src = std::fs::read_dir(&mnt)
                        .ok()
                        .and_then(|entries| {
                            entries.flatten().find(|entry| {
                                entry
                                    .file_name()
                                    .to_string_lossy()
                                    .to_lowercase()
                                    .ends_with(".app")
                            })
                        })
                        .map(|entry| entry.path());

                    if let Some(src_app) = app_src {
                        let dest_app = std::path::PathBuf::from("/Applications/ChunkStudio.app");
                        let staged_app = std::path::PathBuf::from("/Applications/ChunkStudio.app.new");
                        let _ = std::fs::remove_dir_all(&staged_app);

                        let copy_ok = Command::new("ditto")
                            .arg(&src_app)
                            .arg(&staged_app)
                            .status()
                            .map(|s| s.success())
                            .unwrap_or(false);

                        let _ = Command::new("hdiutil")
                            .args(["detach", "-force"])
                            .arg(&mnt)
                            .status();

                        if copy_ok {
                            let backup_app = std::path::PathBuf::from("/Applications/ChunkStudio.app.bak");
                            let _ = std::fs::remove_dir_all(&backup_app);
                            let had_existing = dest_app.exists();
                            let backed_up = if had_existing {
                                std::fs::rename(&dest_app, &backup_app).is_ok()
                            } else {
                                true
                            };
                            if backed_up && std::fs::rename(&staged_app, &dest_app).is_ok() {
                                let _ = std::fs::remove_dir_all(&backup_app);
                                let _ = std::fs::remove_file(&dest);
                                let _ = Command::new("open").arg(&dest_app).spawn();
                                app.exit(0);
                                return Ok("Updated ChunkStudio and restarting…".to_string());
                            }
                            if had_existing && backup_app.exists() && !dest_app.exists() {
                                let _ = std::fs::rename(&backup_app, &dest_app);
                            }
                            let _ = std::fs::remove_dir_all(&staged_app);
                        }
                    } else {
                        let _ = Command::new("hdiutil")
                            .args(["detach", "-force"])
                            .arg(&mnt)
                            .status();
                    }
                }

                // Fallback: open the downloaded DMG in Finder for drag-to-Applications
                let _ = Command::new("open").arg(&dest).spawn();
                return Ok("Opened DMG installer. Drag ChunkStudio to Applications.".to_string());
            }

            let _ = &app;
            return Ok(format!("Downloaded to {}.", dest.display()));
        }

        #[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
        {
            let _ = (&app, &lower);
            Ok(format!("Downloaded to {}.", dest.display()))
        }
    })
    .await
    .map_err(|e| format!("Update task failed: {e}"))?
}

#[cfg(desktop)]
fn has_updater_config(config: &tauri::Config) -> bool {
    let Ok(plugins) = serde_json::to_value(&config.plugins) else {
        return false;
    };
    let Some(updater) = plugins.get("updater").and_then(|v| v.as_object()) else {
        return false;
    };
    let has_pubkey = updater
        .get("pubkey")
        .and_then(|v| v.as_str())
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    let has_endpoints = updater
        .get("endpoints")
        .and_then(|v| v.as_array())
        .map(|a| !a.is_empty())
        .unwrap_or(false);
    has_pubkey && has_endpoints
}

#[cfg(desktop)]
#[tauri::command]
async fn check_native_update(app: tauri::AppHandle) -> NativeUpdateCheck {
    use tauri_plugin_updater::UpdaterExt;

    if !has_updater_config(app.config()) {
        return NativeUpdateCheck {
            configured: false,
            available: false,
            version: None,
            body: None,
            error: None,
        };
    }

    let updater = match app.updater() {
        Ok(u) => u,
        Err(err) => {
            return NativeUpdateCheck {
                configured: false,
                available: false,
                version: None,
                body: None,
                error: Some(err.to_string()),
            };
        }
    };

    match updater.check().await {
        Ok(Some(update)) => NativeUpdateCheck {
            configured: true,
            available: true,
            version: Some(update.version),
            body: update.body,
            error: None,
        },
        Ok(None) => NativeUpdateCheck {
            configured: true,
            available: false,
            version: None,
            body: None,
            error: None,
        },
        Err(err) => NativeUpdateCheck {
            configured: true,
            available: false,
            version: None,
            body: None,
            error: Some(err.to_string()),
        },
    }
}

#[cfg(desktop)]
#[tauri::command]
async fn install_native_update(app: tauri::AppHandle) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;

    if !has_updater_config(app.config()) {
        return Err("In-place updater is not configured for this build.".to_string());
    }

    let update = app
        .updater()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "No update available.".to_string())?;

    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| e.to_string())?;

    #[allow(unreachable_code)]
    {
        app.restart();
        Ok(())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();

    #[cfg(desktop)]
    let builder = {
        let b = tauri::Builder::default();
        let b = if has_updater_config(context.config()) {
            b.plugin(tauri_plugin_updater::Builder::new().build())
        } else {
            b
        };
        b.invoke_handler(tauri::generate_handler![
            get_app_version,
            get_runtime_info,
            restart_app,
            download_and_install_asset,
            check_native_update,
            install_native_update
        ])
    };

    #[cfg(not(desktop))]
    let builder = tauri::Builder::default().invoke_handler(tauri::generate_handler![
        get_app_version,
        get_runtime_info,
        restart_app
    ]);

    builder
        .run(context)
        .expect("error while running ChunkStudio");
}
