use serde::Serialize;

#[derive(Serialize)]
struct NativeUpdateCheck {
    configured: bool,
    available: bool,
    version: Option<String>,
    body: Option<String>,
    error: Option<String>,
}

#[tauri::command]
fn get_app_version(app: tauri::AppHandle) -> String {
    app.package_info().version.to_string()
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
    use tauri::Manager;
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
    use tauri::Manager;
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
            check_native_update,
            install_native_update
        ])
    };

    #[cfg(not(desktop))]
    let builder = tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_app_version]);

    builder
        .run(context)
        .expect("error while running ChunkStudio");
}
