use crate::db::models::{
    Barcode, Category, Price, Product, ProductEditDetail, ProductSearchResult, ProductVariant,
    Store, TaxRate,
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

/// Updates the store profile (name, timezone, address, phone, logo, receipt
/// footer). Admin-only (`config.manage`).
#[allow(clippy::too_many_arguments)]
#[tauri::command]
#[specta::specta]
pub async fn update_store(
    state: State<'_, AppState>,
    store_id: String,
    name: String,
    timezone: String,
    address: Option<String>,
    phone: Option<String>,
    logo_path: Option<String>,
    receipt_footer: Option<String>,
) -> Result<Store, String> {
    require_permission(&state, "config.manage")?;
    stores::update(
        &state.db,
        &store_id,
        &name,
        &timezone,
        address.as_deref(),
        phone.as_deref(),
        logo_path.as_deref(),
        receipt_footer.as_deref(),
    )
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
    icon: Option<String>,
    description: Option<String>,
) -> Result<Category, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    categories::create(
        &state.db,
        categories::NewCategory {
            store_id: &store_id,
            name: &name,
            parent_id: parent_id.as_deref(),
            icon: icon.as_deref(),
            description: description.as_deref(),
        },
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn update_category(
    state: State<'_, AppState>,
    category_id: String,
    name: String,
    icon: Option<String>,
    description: Option<String>,
) -> Result<Category, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    categories::update(
        &state.db,
        &category_id,
        &name,
        icon.as_deref(),
        description.as_deref(),
    )
    .await
    .map_err(|e| e.to_string())
}

/// Categories with a live product count, for the Categories admin page.
#[tauri::command]
#[specta::specta]
pub async fn list_categories_with_counts(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<Vec<crate::db::models::CategoryWithCount>, String> {
    categories::list_with_counts(&state.db, &store_id)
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

#[allow(clippy::too_many_arguments)]
#[tauri::command]
#[specta::specta]
pub async fn create_product(
    state: State<'_, AppState>,
    store_id: String,
    category_id: Option<String>,
    name: String,
    description: Option<String>,
    tax_rate_id: Option<String>,
    supplier_id: Option<String>,
    image_path: Option<String>,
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
            supplier_id: supplier_id.as_deref(),
            image_path: image_path.as_deref(),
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
    cost_cents: i64,
    low_stock_threshold: i64,
) -> Result<ProductVariant, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    products::create_variant(
        &state.db,
        &product_id,
        products::NewVariant {
            sku: &sku,
            name: &name,
            cost_cents,
            low_stock_threshold,
        },
    )
    .await
    .map_err(|e| e.to_string())
}

/// The row the Products admin table renders, filtered by an optional
/// name/sku search and category.
#[tauri::command]
#[specta::specta]
pub async fn list_products_admin(
    state: State<'_, AppState>,
    store_id: String,
    query: Option<String>,
    category_id: Option<String>,
) -> Result<Vec<crate::db::models::ProductAdminRow>, String> {
    products::list_admin(
        &state.db,
        &store_id,
        products::ProductFilter {
            query: query.as_deref(),
            category_id: category_id.as_deref(),
        },
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn set_product_active(
    state: State<'_, AppState>,
    product_id: String,
    active: bool,
) -> Result<(), String> {
    require_permission(&state, MANAGE_CATALOG)?;
    products::set_active(&state.db, &product_id, active)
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

/// Everything the product edit form needs to prefill, in one call.
#[tauri::command]
#[specta::specta]
pub async fn get_product_edit_detail(
    state: State<'_, AppState>,
    store_id: String,
    product_id: String,
) -> Result<Option<ProductEditDetail>, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    products::get_edit_detail(&state.db, &store_id, &product_id)
        .await
        .map_err(|e| e.to_string())
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
#[specta::specta]
pub async fn update_product(
    state: State<'_, AppState>,
    product_id: String,
    category_id: Option<String>,
    name: String,
    description: Option<String>,
    tax_rate_id: Option<String>,
    supplier_id: Option<String>,
    image_path: Option<String>,
) -> Result<Product, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    products::update_product(
        &state.db,
        &product_id,
        products::ProductUpdate {
            category_id: category_id.as_deref(),
            name: &name,
            description: description.as_deref(),
            tax_rate_id: tax_rate_id.as_deref(),
            supplier_id: supplier_id.as_deref(),
            image_path: image_path.as_deref(),
        },
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn update_variant(
    state: State<'_, AppState>,
    variant_id: String,
    sku: String,
    name: String,
    cost_cents: i64,
    low_stock_threshold: i64,
) -> Result<ProductVariant, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    products::update_variant(
        &state.db,
        &variant_id,
        products::VariantUpdate {
            sku: &sku,
            name: &name,
            cost_cents,
            low_stock_threshold,
        },
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn set_barcode(
    state: State<'_, AppState>,
    variant_id: String,
    code: Option<String>,
) -> Result<Option<Barcode>, String> {
    require_permission(&state, MANAGE_CATALOG)?;
    products::set_barcode(&state.db, &variant_id, code.as_deref())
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
