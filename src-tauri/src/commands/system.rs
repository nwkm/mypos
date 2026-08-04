use crate::AppState;
use tauri::State;

#[derive(Debug, Clone, serde::Serialize, specta::Type)]
pub struct HealthStatus {
    pub db_connected: bool,
}

/// Round-trips a `SELECT 1` against the local SQLite pool so the frontend can
/// confirm the encrypted database opened and migrations applied cleanly.
#[tauri::command]
#[specta::specta]
pub async fn health_check(state: State<'_, AppState>) -> Result<HealthStatus, String> {
    let result: Result<i32, _> = sqlx::query_scalar("SELECT 1").fetch_one(&state.db).await;

    Ok(HealthStatus {
        db_connected: result.is_ok(),
    })
}
