use tauri::{AppHandle, Manager};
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
