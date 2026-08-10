use crate::db::models::{CostLot, InventorySummary, StockLevel, StockMovement};
use crate::db::repositories::{cost_lots, inventory};
use crate::services::inventory_service;
use crate::session::require_permission;
use crate::AppState;
use tauri::State;

const ADJUST_INVENTORY: &str = "inventory.adjust";

#[tauri::command]
#[specta::specta]
pub async fn list_stock_levels(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<Vec<StockLevel>, String> {
    inventory::list_levels(&state.db, &store_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn inventory_summary(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<InventorySummary, String> {
    inventory::summary(&state.db, &store_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn list_stock_movements(
    state: State<'_, AppState>,
    store_id: String,
    variant_id: String,
) -> Result<Vec<StockMovement>, String> {
    inventory::list_movements(&state.db, &store_id, &variant_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn list_cost_lots(
    state: State<'_, AppState>,
    variant_id: String,
) -> Result<Vec<CostLot>, String> {
    cost_lots::list_for_variant(&state.db, &variant_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn receive_stock(
    state: State<'_, AppState>,
    variant_id: String,
    qty: i32,
) -> Result<StockLevel, String> {
    let session = require_permission(&state, ADJUST_INVENTORY)?;
    inventory_service::receive(
        &state.db,
        &session.store_id,
        &variant_id,
        qty,
        &session.user.id,
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn adjust_stock(
    state: State<'_, AppState>,
    variant_id: String,
    qty_delta: i32,
    reason_note: Option<String>,
) -> Result<StockLevel, String> {
    let session = require_permission(&state, ADJUST_INVENTORY)?;
    inventory_service::adjust(
        &state.db,
        &session.store_id,
        &variant_id,
        qty_delta,
        reason_note.as_deref(),
        &session.user.id,
    )
    .await
    .map_err(|e| e.to_string())
}
