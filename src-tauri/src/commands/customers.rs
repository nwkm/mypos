use crate::db::models::{Customer, CustomerWithStats};
use crate::db::repositories::customers;
use crate::session::require_permission;
use crate::AppState;
use tauri::State;

const MANAGE_CUSTOMERS: &str = "customers.manage";

#[tauri::command]
#[specta::specta]
pub async fn list_customers(
    state: State<'_, AppState>,
    store_id: String,
    query: Option<String>,
) -> Result<Vec<CustomerWithStats>, String> {
    customers::list(&state.db, &store_id, query.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn get_customer(
    state: State<'_, AppState>,
    customer_id: String,
) -> Result<Option<Customer>, String> {
    customers::find_by_id(&state.db, &customer_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn create_customer(
    state: State<'_, AppState>,
    store_id: String,
    name: String,
    phone: Option<String>,
    email: Option<String>,
    notes: Option<String>,
) -> Result<Customer, String> {
    require_permission(&state, MANAGE_CUSTOMERS)?;
    customers::create(
        &state.db,
        customers::NewCustomer {
            store_id: &store_id,
            name: &name,
            phone: phone.as_deref(),
            email: email.as_deref(),
            notes: notes.as_deref(),
        },
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn update_customer(
    state: State<'_, AppState>,
    customer_id: String,
    name: String,
    phone: Option<String>,
    email: Option<String>,
    notes: Option<String>,
) -> Result<Customer, String> {
    require_permission(&state, MANAGE_CUSTOMERS)?;
    customers::update(
        &state.db,
        &customer_id,
        customers::CustomerUpdate {
            name: &name,
            phone: phone.as_deref(),
            email: email.as_deref(),
            notes: notes.as_deref(),
        },
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn delete_customer(
    state: State<'_, AppState>,
    customer_id: String,
) -> Result<(), String> {
    require_permission(&state, MANAGE_CUSTOMERS)?;
    customers::delete(&state.db, &customer_id)
        .await
        .map_err(|e| e.to_string())
}
