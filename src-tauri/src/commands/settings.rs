use crate::db::models::StoreSetting;
use crate::db::repositories::settings;
use crate::session::{require_permission, require_session};
use crate::AppState;
use tauri::State;

const CONFIG_MANAGE: &str = "config.manage";

/// Every role needs to know which fields/columns are hidden, not just
/// admins — reading config is open to any logged-in session.
#[tauri::command]
#[specta::specta]
pub async fn list_store_settings(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<Vec<StoreSetting>, String> {
    require_session(&state)?;
    settings::list(&state.db, &store_id)
        .await
        .map_err(|e| e.to_string())
}

/// Changes a single store-wide config toggle. Admin-only (`config.manage`).
#[tauri::command]
#[specta::specta]
pub async fn update_store_setting(
    state: State<'_, AppState>,
    store_id: String,
    key: String,
    value: String,
) -> Result<(), String> {
    require_permission(&state, CONFIG_MANAGE)?;
    settings::set(&state.db, &store_id, &key, &value)
        .await
        .map_err(|e| e.to_string())
}
