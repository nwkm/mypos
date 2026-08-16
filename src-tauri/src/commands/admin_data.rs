use crate::admin_data::{config, export, import, sync};
use crate::db::repositories::stores;
use crate::security::db_key;
use crate::session::require_permission;
use crate::AppState;
use std::path::Path;
use tauri::{AppHandle, Manager, State};

const DATA_ADMIN: &str = "data.admin";

/// Suggested filename for a fresh export, e.g.
/// `20260815-143022-Main Store.zip` — computed in Rust so the timestamp
/// format and store-name lookup have one source of truth.
#[tauri::command]
#[specta::specta]
pub async fn suggested_export_filename(state: State<'_, AppState>) -> Result<String, String> {
    let store = stores::get_or_create_default(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(export::suggested_filename(&store.name))
}

/// Dumps every table to CSV, zipped into `dest_path` (chosen by the admin
/// via a native save dialog on the frontend).
#[tauri::command]
#[specta::specta]
pub async fn export_all_data(
    state: State<'_, AppState>,
    dest_path: String,
) -> Result<export::ExportSummary, String> {
    require_permission(&state, DATA_ADMIN)?;
    export::dump_all_tables_to_zip(&state.db, Path::new(&dest_path))
        .await
        .map_err(String::from)
}

/// Read-only preflight for a candidate import zip: validates its shape
/// against the current schema and returns per-table row counts, so the
/// frontend can show a confirmation summary before anything destructive
/// happens.
#[tauri::command]
#[specta::specta]
pub async fn preview_import_zip(
    state: State<'_, AppState>,
    zip_path: String,
) -> Result<import::ImportPreflight, String> {
    require_permission(&state, DATA_ADMIN)?;
    import::validate_import_zip(&state.db, Path::new(&zip_path))
        .await
        .map_err(String::from)
}

/// Replaces the entire local database with the contents of `zip_path`.
/// `confirm_phrase` must exactly match the current store's name — this is
/// the admin's typed confirmation that they mean to destroy the current
/// data. Backs up the current database first (see `admin_data::import`).
///
/// On success, `state.db` has already been closed as part of the file
/// swap — the frontend must call `relaunch_app` immediately after this
/// resolves so the app reopens against the new database.
#[tauri::command]
#[specta::specta]
pub async fn import_all_data(
    app: AppHandle,
    state: State<'_, AppState>,
    zip_path: String,
    confirm_phrase: String,
) -> Result<(), String> {
    require_permission(&state, DATA_ADMIN)?;

    let store = stores::get_or_create_default(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    if confirm_phrase.trim() != store.name {
        return Err("confirmation phrase did not match the store name".to_string());
    }

    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let key = db_key::get_or_create_db_key(&data_dir).map_err(|e| e.to_string())?;

    import::replace_database(&state.db, &data_dir, &key, Path::new(&zip_path))
        .await
        .map_err(String::from)
}

/// Relaunches the app. Must be called by the frontend right after a
/// successful `import_all_data`, since that command closes `state.db` as
/// part of swapping the database file in place.
#[tauri::command]
#[specta::specta]
pub fn relaunch_app(app: AppHandle) {
    app.restart();
}

/// One-way push of the full local snapshot to the Supabase Postgres
/// database configured in `<app_data_dir>/supabase.toml`.
#[tauri::command]
#[specta::specta]
pub async fn sync_to_supabase(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<sync::SyncSummary, String> {
    require_permission(&state, DATA_ADMIN)?;

    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let cfg = config::load_supabase_config(&data_dir).map_err(String::from)?;

    sync::push_to_supabase(&state.db, &cfg)
        .await
        .map_err(String::from)
}
