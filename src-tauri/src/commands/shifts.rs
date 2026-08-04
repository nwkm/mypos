use crate::db::models::{CashMovement, Shift};
use crate::db::repositories::shifts;
use crate::services::shift_service;
use crate::session::require_permission;
use crate::AppState;
use tauri::State;

const MANAGE_SHIFT: &str = "shift.manage";

#[tauri::command]
#[specta::specta]
pub async fn get_open_shift(state: State<'_, AppState>) -> Result<Option<Shift>, String> {
    let session = require_permission(&state, MANAGE_SHIFT)?;
    shifts::find_open_for_terminal(&state.db, &session.terminal_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn open_shift(
    state: State<'_, AppState>,
    opening_float_cents: i64,
) -> Result<Shift, String> {
    let session = require_permission(&state, MANAGE_SHIFT)?;
    shift_service::open_shift(
        &state.db,
        &session.store_id,
        &session.terminal_id,
        &session.user.id,
        opening_float_cents,
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn close_shift(
    state: State<'_, AppState>,
    shift_id: String,
    counted_cash_cents: i64,
) -> Result<Shift, String> {
    let session = require_permission(&state, MANAGE_SHIFT)?;
    shift_service::close_shift(&state.db, &shift_id, &session.user.id, counted_cash_cents)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn pay_in(
    state: State<'_, AppState>,
    shift_id: String,
    amount_cents: i64,
    reason: Option<String>,
) -> Result<CashMovement, String> {
    let session = require_permission(&state, MANAGE_SHIFT)?;
    shift_service::pay_in(
        &state.db,
        &shift_id,
        amount_cents,
        reason.as_deref(),
        &session.user.id,
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn pay_out(
    state: State<'_, AppState>,
    shift_id: String,
    amount_cents: i64,
    reason: Option<String>,
) -> Result<CashMovement, String> {
    let session = require_permission(&state, MANAGE_SHIFT)?;
    shift_service::pay_out(
        &state.db,
        &shift_id,
        amount_cents,
        reason.as_deref(),
        &session.user.id,
    )
    .await
    .map_err(|e| e.to_string())
}
