use crate::db::models::{OrderDetail, OrderSummary, Sale};
use crate::db::repositories::orders;
use crate::session::require_permission;
use crate::session::require_session;
use crate::AppState;
use tauri::State;

const REFUND_CREATE: &str = "refund.create";

#[tauri::command]
#[specta::specta]
pub async fn list_orders(
    state: State<'_, AppState>,
    store_id: String,
    query: Option<String>,
    status: Option<String>,
    limit: i64,
    offset: i64,
) -> Result<Vec<OrderSummary>, String> {
    require_session(&state)?;
    orders::list(
        &state.db,
        &store_id,
        orders::OrderFilter {
            query: query.as_deref(),
            status: status.as_deref(),
            limit,
            offset,
        },
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn get_order_detail(
    state: State<'_, AppState>,
    sale_id: String,
) -> Result<Option<OrderDetail>, String> {
    require_session(&state)?;
    orders::find_detail(&state.db, &sale_id)
        .await
        .map_err(|e| e.to_string())
}

/// Marks a sale as voided/refunded. Gated on `refund.create` — cashiers
/// can ring sales but only managers/admins can reverse them.
#[tauri::command]
#[specta::specta]
pub async fn refund_order(state: State<'_, AppState>, sale_id: String) -> Result<Sale, String> {
    require_permission(&state, REFUND_CREATE)?;
    orders::void(&state.db, &sale_id)
        .await
        .map_err(|e| e.to_string())
}

/// Edits a sale line's qty/price from the Order Detail page. Gated on
/// `refund.create` — the same permission that lets a manager/admin reverse
/// a completed sale also lets them correct one.
#[tauri::command]
#[specta::specta]
pub async fn update_sale_line(
    state: State<'_, AppState>,
    sale_line_id: String,
    qty: Option<i32>,
    unit_price_cents: Option<i64>,
) -> Result<OrderDetail, String> {
    let session = require_permission(&state, REFUND_CREATE)?;
    orders::update_line(
        &state.db,
        &sale_line_id,
        qty,
        unit_price_cents,
        &session.user.id,
    )
    .await
    .map_err(|e| e.to_string())
}

/// Manually toggles a sale between 'completed' and 'incomplete' from the
/// Order Detail page. Gated on `refund.create`, the same permission that
/// lets a manager/admin refund or correct a sale.
#[tauri::command]
#[specta::specta]
pub async fn toggle_order_status(
    state: State<'_, AppState>,
    sale_id: String,
) -> Result<OrderDetail, String> {
    let session = require_permission(&state, REFUND_CREATE)?;
    orders::toggle_status(&state.db, &sale_id, &session.user.id)
        .await
        .map_err(|e| e.to_string())
}

/// Records a down payment against an existing order from the Order Detail
/// page. Gated on `refund.create`.
#[tauri::command]
#[specta::specta]
pub async fn add_order_payment(
    state: State<'_, AppState>,
    sale_id: String,
    amount_cents: i64,
) -> Result<OrderDetail, String> {
    let session = require_permission(&state, REFUND_CREATE)?;
    orders::add_payment(&state.db, &sale_id, amount_cents, &session.user.id)
        .await
        .map_err(|e| e.to_string())
}

/// Corrects the customer on an order from the Order Detail page. Gated on
/// `refund.create`; only allowed while the order is still 'incomplete'.
#[tauri::command]
#[specta::specta]
pub async fn update_order_customer(
    state: State<'_, AppState>,
    sale_id: String,
    customer_id: Option<String>,
) -> Result<OrderDetail, String> {
    let session = require_permission(&state, REFUND_CREATE)?;
    orders::update_customer(
        &state.db,
        &sale_id,
        customer_id.as_deref(),
        &session.user.id,
    )
    .await
    .map_err(|e| e.to_string())
}

/// Corrects the cashier on an order from the Order Detail page. Gated on
/// `refund.create`; only allowed while the order is still 'incomplete'.
#[tauri::command]
#[specta::specta]
pub async fn update_order_cashier(
    state: State<'_, AppState>,
    sale_id: String,
    cashier_id: String,
) -> Result<OrderDetail, String> {
    let session = require_permission(&state, REFUND_CREATE)?;
    orders::update_cashier(&state.db, &sale_id, &cashier_id, &session.user.id)
        .await
        .map_err(|e| e.to_string())
}

/// Corrects the date/time on an order from the Order Detail page. Gated on
/// `refund.create`; only allowed while the order is still 'incomplete'.
#[tauri::command]
#[specta::specta]
pub async fn update_order_date(
    state: State<'_, AppState>,
    sale_id: String,
    created_at: i64,
) -> Result<OrderDetail, String> {
    let session = require_permission(&state, REFUND_CREATE)?;
    orders::update_date(&state.db, &sale_id, created_at, &session.user.id)
        .await
        .map_err(|e| e.to_string())
}

/// Directly sets the total paid amount on an order from the Order Detail
/// page, replacing existing payment rows with a single consolidated
/// payment. Gated on `refund.create`; only allowed while the order is still
/// 'incomplete'.
#[tauri::command]
#[specta::specta]
pub async fn update_order_paid(
    state: State<'_, AppState>,
    sale_id: String,
    paid_cents: i64,
) -> Result<OrderDetail, String> {
    let session = require_permission(&state, REFUND_CREATE)?;
    orders::update_paid(&state.db, &sale_id, paid_cents, &session.user.id)
        .await
        .map_err(|e| e.to_string())
}
