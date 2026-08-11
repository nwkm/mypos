use crate::db::models::{
    AnalyticsSummary, DailySales, PaymentMethodBreakdown, SalesSummary, TopProduct,
};
use crate::db::repositories::reports;
use crate::db::time::now_millis;
use crate::session::require_permission;
use crate::AppState;
use tauri::State;

const VIEW_REPORTS: &str = "reports.view";
const DAY_MILLIS: i64 = 24 * 60 * 60 * 1000;

#[derive(Debug, Clone, serde::Serialize, specta::Type)]
pub struct SalesReport {
    pub summary: SalesSummary,
    pub payment_methods: Vec<PaymentMethodBreakdown>,
    pub top_products: Vec<TopProduct>,
    pub daily_sales: Vec<DailySales>,
}

/// The Reports page in one call: sales/profit/orders/AOV, payment method
/// breakdown, top products, and a day-by-day table, over the trailing
/// `range_days` (defaults to 30 when omitted).
#[tauri::command]
#[specta::specta]
pub async fn sales_report(
    state: State<'_, AppState>,
    store_id: String,
    range_days: Option<i64>,
) -> Result<SalesReport, String> {
    require_permission(&state, VIEW_REPORTS)?;
    let to = now_millis();
    let from = to - range_days.unwrap_or(30) * DAY_MILLIS;

    let summary = reports::sales_summary(&state.db, &store_id, from, to)
        .await
        .map_err(|e| e.to_string())?;
    let payment_methods = reports::payment_method_breakdown(&state.db, &store_id, from, to)
        .await
        .map_err(|e| e.to_string())?;
    let top_products = reports::top_products(&state.db, &store_id, from, to, 8)
        .await
        .map_err(|e| e.to_string())?;
    let daily_sales = reports::daily_sales(&state.db, &store_id, from, to)
        .await
        .map_err(|e| e.to_string())?;

    Ok(SalesReport {
        summary,
        payment_methods,
        top_products,
        daily_sales,
    })
}

/// The Analytics page in one call: totals over the trailing `range_days`
/// (defaults to 365 when omitted), the monthly trend line, and the
/// top-products bar chart's data.
#[tauri::command]
#[specta::specta]
pub async fn analytics_report(
    state: State<'_, AppState>,
    store_id: String,
    range_days: Option<i64>,
) -> Result<AnalyticsSummary, String> {
    require_permission(&state, VIEW_REPORTS)?;
    let to = now_millis();
    let from = to - range_days.unwrap_or(365) * DAY_MILLIS;

    let summary = reports::sales_summary(&state.db, &store_id, from, to)
        .await
        .map_err(|e| e.to_string())?;
    let units_sold = reports::units_sold(&state.db, &store_id, from, to)
        .await
        .map_err(|e| e.to_string())?;
    let monthly_trend = reports::monthly_sales_trend(&state.db, &store_id, from, to)
        .await
        .map_err(|e| e.to_string())?;
    let top_products = reports::top_products(&state.db, &store_id, from, to, 8)
        .await
        .map_err(|e| e.to_string())?;

    Ok(AnalyticsSummary {
        total_sales_cents: summary.sales_cents,
        orders: summary.orders,
        units_sold,
        monthly_trend,
        top_products,
    })
}
