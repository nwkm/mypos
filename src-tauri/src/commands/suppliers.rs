use crate::db::models::{Supplier, SupplierWithCount};
use crate::db::repositories::suppliers;
use crate::session::require_permission;
use crate::AppState;
use tauri::State;

const MANAGE_PURCHASING: &str = "purchasing.manage";

#[tauri::command]
#[specta::specta]
pub async fn list_suppliers(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<Vec<SupplierWithCount>, String> {
    suppliers::list(&state.db, &store_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn create_supplier(
    state: State<'_, AppState>,
    store_id: String,
    name: String,
    contact_name: Option<String>,
    phone: Option<String>,
    email: Option<String>,
    address: Option<String>,
) -> Result<Supplier, String> {
    require_permission(&state, MANAGE_PURCHASING)?;
    suppliers::create(
        &state.db,
        suppliers::NewSupplier {
            store_id: &store_id,
            name: &name,
            contact_name: contact_name.as_deref(),
            phone: phone.as_deref(),
            email: email.as_deref(),
            address: address.as_deref(),
        },
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn update_supplier(
    state: State<'_, AppState>,
    supplier_id: String,
    name: String,
    contact_name: Option<String>,
    phone: Option<String>,
    email: Option<String>,
    address: Option<String>,
) -> Result<Supplier, String> {
    require_permission(&state, MANAGE_PURCHASING)?;
    suppliers::update(
        &state.db,
        &supplier_id,
        suppliers::SupplierUpdate {
            name: &name,
            contact_name: contact_name.as_deref(),
            phone: phone.as_deref(),
            email: email.as_deref(),
            address: address.as_deref(),
        },
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn delete_supplier(
    state: State<'_, AppState>,
    supplier_id: String,
) -> Result<(), String> {
    require_permission(&state, MANAGE_PURCHASING)?;
    suppliers::delete(&state.db, &supplier_id)
        .await
        .map_err(|e| e.to_string())
}
