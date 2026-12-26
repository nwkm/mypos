use crate::session::require_permission;
use crate::AppState;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use uuid::Uuid;

const ALLOWED_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "webp"];
const MAX_BYTES: usize = 5 * 1024 * 1024;

/// Persists an uploaded product image under the app data directory and
/// returns the relative path to store on `products.image_path`. The
/// frontend reads the file into bytes itself (a plain `<input type=file>`
/// + `ArrayBuffer`), so no native file-picker plugin is needed.
#[tauri::command]
#[specta::specta]
pub async fn save_product_image(
    app: AppHandle,
    filename: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    if bytes.len() > MAX_BYTES {
        return Err("image exceeds the 5 MB limit".to_string());
    }

    let ext = filename
        .rsplit('.')
        .next()
        .map(|e| e.to_lowercase())
        .filter(|e| ALLOWED_EXTENSIONS.contains(&e.as_str()))
        .ok_or_else(|| "unsupported image type".to_string())?;

    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("product_images");
    std::fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;

    let stored_name = format!("{}.{ext}", Uuid::now_v7());
    let path = data_dir.join(&stored_name);
    std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;

    Ok(format!("product_images/{stored_name}"))
}

/// Persists an uploaded store logo under the app data directory and returns
/// the relative path to store on `stores.logo_path`. Admin-only
/// (`config.manage`), mirroring `save_product_image`.
#[tauri::command]
#[specta::specta]
pub async fn save_store_logo(
    state: State<'_, AppState>,
    app: AppHandle,
    filename: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    require_permission(&state, "config.manage")?;

    if bytes.len() > MAX_BYTES {
        return Err("image exceeds the 5 MB limit".to_string());
    }

    let ext = filename
        .rsplit('.')
        .next()
        .map(|e| e.to_lowercase())
        .filter(|e| ALLOWED_EXTENSIONS.contains(&e.as_str()))
        .ok_or_else(|| "unsupported image type".to_string())?;

    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("store_logo");
    std::fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;

    let stored_name = format!("{}.{ext}", Uuid::now_v7());
    let path = data_dir.join(&stored_name);
    std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;

    Ok(format!("store_logo/{stored_name}"))
}

/// Writes a generated PDF (invoice, barcode label, ...) to a scratch
/// directory and returns its absolute path, so the frontend can hand it to
/// the opener plugin: `window.print()` isn't wired up to a native print
/// dialog in Tauri's webview, so printing goes through "open the PDF in the
/// OS's default viewer" instead, which has its own working print command.
#[tauri::command]
#[specta::specta]
pub async fn save_temp_pdf(
    app: AppHandle,
    filename: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("print");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let safe_name = filename.replace(['/', '\\'], "_");
    let path = dir.join(safe_name);
    std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;

    Ok(path.to_string_lossy().to_string())
}

/// Asks where to save a generated file (invoice PDF, CSV export) and writes
/// it there. Returns `false` if the user cancelled. Tauri's webview can't
/// handle browser-style downloads, and opening the dialog here means the
/// frontend never chooses the path being written.
#[tauri::command]
#[specta::specta]
pub async fn save_file_as(
    app: AppHandle,
    filename: String,
    bytes: Vec<u8>,
) -> Result<bool, String> {
    let mut dialog = app.dialog().file().set_file_name(&filename);
    if let Some((_, ext)) = filename.rsplit_once('.') {
        dialog = dialog.add_filter(ext.to_uppercase(), &[ext]);
    }

    let Some(dest) = dialog.blocking_save_file() else {
        return Ok(false);
    };
    let path = dest.into_path().map_err(|e| e.to_string())?;
    std::fs::write(path, bytes).map_err(|e| e.to_string())?;

    Ok(true)
}
