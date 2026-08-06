use crate::db::models::{PurchaseOrder, PurchaseOrderDetail, PurchaseOrderSummary};
use crate::db::repositories::purchase_orders;
use crate::services::purchase_service::{self, CreatePurchaseOrderInput};
use crate::session::require_permission;
use crate::AppState;
use tauri::State;

const MANAGE_PURCHASING: &str = "purchasing.manage";

#[tauri::command]
#[specta::specta]
pub async fn list_purchase_orders(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<Vec<PurchaseOrderSummary>, String> {
    purchase_orders::list_summaries(&state.db, &store_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn get_purchase_order(
    state: State<'_, AppState>,
    purchase_order_id: String,
) -> Result<PurchaseOrderDetail, String> {
    purchase_service::get_detail(&state.db, &purchase_order_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn create_purchase_order(
    state: State<'_, AppState>,
    input: CreatePurchaseOrderInput,
) -> Result<PurchaseOrder, String> {
    let session = require_permission(&state, MANAGE_PURCHASING)?;
    let mut input = input;
    input.created_by = Some(session.user.id.clone());
    purchase_service::create_purchase_order(&state.db, input)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn receive_purchase_order(
    state: State<'_, AppState>,
    purchase_order_id: String,
) -> Result<PurchaseOrder, String> {
    let session = require_permission(&state, MANAGE_PURCHASING)?;
    purchase_service::receive_purchase_order(&state.db, &purchase_order_id, &session.user.id)
        .await
        .map_err(|e| e.to_string())
}
