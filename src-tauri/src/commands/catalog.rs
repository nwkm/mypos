use crate::db::models::{
    Barcode, Category, Price, Product, ProductSearchResult, ProductVariant, Store, TaxRate,
};
use crate::db::repositories::{categories, products, stores, tax_rates};
use crate::session::require_permission;
use crate::AppState;
use tauri::State;

const MANAGE_CATALOG: &str = "catalog.manage";

#[tauri::command]
#[specta::specta]
pub async fn get_default_store(state: State<'_, AppState>) -> Result<Store, String> {
    stores::get_or_create_default(&state.db)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn list_categories(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<Vec<Category>, String> {
    categories::list(&state.db, &store_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn create_category(
    state: State<'_, AppState>,
    store_id: String,
    name: String,
    parent_id: Option<String>,
) -> Result<Category, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    categories::create(&state.db, &store_id, &name, parent_id.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn list_tax_rates(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<Vec<TaxRate>, String> {
    tax_rates::list(&state.db, &store_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn create_tax_rate(
    state: State<'_, AppState>,
    store_id: String,
    name: String,
    rate_bps: i32,
) -> Result<TaxRate, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    tax_rates::create(&state.db, &store_id, &name, rate_bps)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn list_products(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<Vec<Product>, String> {
    products::list_products(&state.db, &store_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn create_product(
    state: State<'_, AppState>,
    store_id: String,
    category_id: Option<String>,
    name: String,
    description: Option<String>,
    tax_rate_id: Option<String>,
) -> Result<Product, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    products::create_product(
        &state.db,
        products::NewProduct {
            store_id: &store_id,
            category_id: category_id.as_deref(),
            name: &name,
            description: description.as_deref(),
            tax_rate_id: tax_rate_id.as_deref(),
        },
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn create_variant(
    state: State<'_, AppState>,
    product_id: String,
    sku: String,
    name: String,
) -> Result<ProductVariant, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    products::create_variant(&state.db, &product_id, &sku, &name)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn add_barcode(
    state: State<'_, AppState>,
    variant_id: String,
    code: String,
) -> Result<Barcode, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    products::add_barcode(&state.db, &variant_id, &code)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn set_price(
    state: State<'_, AppState>,
    variant_id: String,
    store_id: String,
    price_cents: i64,
    effective_from: i64,
) -> Result<Price, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    products::set_price(
        &state.db,
        &variant_id,
        &store_id,
        price_cents,
        effective_from,
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn search_products(
    state: State<'_, AppState>,
    store_id: String,
    query: String,
) -> Result<Vec<ProductSearchResult>, String> {
    products::search(&state.db, &store_id, &query, 25)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn browse_catalog(
    state: State<'_, AppState>,
    store_id: String,
    category_id: Option<String>,
    limit: i64,
    offset: i64,
) -> Result<Vec<ProductSearchResult>, String> {
    products::browse(&state.db, &store_id, category_id.as_deref(), limit, offset)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn find_by_barcode(
    state: State<'_, AppState>,
    store_id: String,
    code: String,
) -> Result<Option<ProductSearchResult>, String> {
    products::find_by_barcode(&state.db, &store_id, &code)
        .await
        .map_err(|e| e.to_string())
}
