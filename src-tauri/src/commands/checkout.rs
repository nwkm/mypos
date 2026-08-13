use crate::db::models::SaleReceipt;
use crate::services::sale_service::{self, CartLine, CartTotals, CheckoutInput, PaymentInput};
use crate::session::require_permission;
use crate::AppState;
use tauri::State;

const CREATE_SALE: &str = "sale.create";
const APPLY_DISCOUNT: &str = "discount.apply";

#[tauri::command]
#[specta::specta]
pub async fn quote_cart(
    state: State<'_, AppState>,
    lines: Vec<CartLine>,
) -> Result<CartTotals, String> {
    let session = require_permission(&state, CREATE_SALE)?;
    sale_service::quote_cart(&state.db, &session.store_id, &lines)
        .await
        .map_err(|e| e.to_string())
}

#[derive(Debug, Clone, serde::Deserialize, specta::Type)]
pub struct CheckoutRequest {
    pub sale_id: String,
    pub shift_id: Option<String>,
    pub customer_id: Option<String>,
    pub lines: Vec<CartLine>,
    pub payments: Vec<PaymentInput>,
    pub is_down_payment: bool,
}

#[tauri::command]
#[specta::specta]
pub async fn checkout_sale(
    state: State<'_, AppState>,
    request: CheckoutRequest,
) -> Result<SaleReceipt, String> {
    let session = require_permission(&state, CREATE_SALE)?;

    if request.lines.iter().any(|l| l.discount.is_some()) && !session.has_permission(APPLY_DISCOUNT)
    {
        return Err(format!(
            "'{}' does not have the '{APPLY_DISCOUNT}' permission",
            session.role.name
        ));
    }

    sale_service::checkout(
        &state.db,
        CheckoutInput {
            sale_id: request.sale_id,
            store_id: session.store_id,
            terminal_id: session.terminal_id,
            shift_id: request.shift_id,
            cashier_id: session.user.id,
            customer_id: request.customer_id,
            lines: request.lines,
            payments: request.payments,
            is_down_payment: request.is_down_payment,
        },
    )
    .await
    .map_err(|e| e.to_string())
}
