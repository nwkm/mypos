/// Row types shared between repositories and the Tauri command layer.
/// These are plain data records (not domain value objects) — pricing/tax
/// business rules live in `crate::domain`.
use serde::{Deserialize, Serialize};
use specta::Type;
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Store {
    pub id: String,
    pub name: String,
    pub timezone: String,
    pub updated_at: i64,
    pub version: i64,
    pub deleted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Terminal {
    pub id: String,
    pub store_id: String,
    pub name: String,
    pub updated_at: i64,
    pub version: i64,
    pub deleted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct User {
    pub id: String,
    pub store_id: String,
    pub display_name: String,
    pub role_id: String,
    pub active: bool,
    pub updated_at: i64,
    pub version: i64,
    pub deleted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct Role {
    pub id: String,
    pub name: String,
    pub permissions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Category {
    pub id: String,
    pub store_id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub updated_at: i64,
    pub version: i64,
    pub deleted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct TaxRate {
    pub id: String,
    pub store_id: String,
    pub name: String,
    pub rate_bps: i32,
    pub updated_at: i64,
    pub version: i64,
    pub deleted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Product {
    pub id: String,
    pub store_id: String,
    pub category_id: Option<String>,
    pub name: String,
    pub description: Option<String>,
    pub tax_rate_id: Option<String>,
    pub updated_at: i64,
    pub version: i64,
    pub deleted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct ProductVariant {
    pub id: String,
    pub product_id: String,
    pub sku: String,
    pub name: String,
    pub updated_at: i64,
    pub version: i64,
    pub deleted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Barcode {
    pub id: String,
    pub variant_id: String,
    pub code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Price {
    pub id: String,
    pub variant_id: String,
    pub store_id: String,
    pub price_cents: i64,
    pub currency: String,
    pub effective_from: i64,
}

/// A denormalized row for catalog search / barcode lookup: everything the
/// register screen needs to add a line to the cart in one query.
#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct ProductSearchResult {
    pub variant_id: String,
    pub product_id: String,
    pub product_name: String,
    pub sku: String,
    pub price_cents: Option<i64>,
    pub category_name: Option<String>,
    pub qty_on_hand: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Sale {
    pub id: String,
    pub store_id: String,
    pub terminal_id: String,
    pub shift_id: Option<String>,
    pub cashier_id: String,
    pub subtotal_cents: i64,
    pub discount_cents: i64,
    pub tax_cents: i64,
    pub total_cents: i64,
    pub status: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct SaleLine {
    pub id: String,
    pub sale_id: String,
    pub variant_id: String,
    pub qty: i32,
    pub unit_price_cents: i64,
    pub discount_cents: i64,
    pub tax_cents: i64,
    pub line_total_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Payment {
    pub id: String,
    pub sale_id: String,
    pub method: String,
    pub amount_cents: i64,
    pub created_at: i64,
}

/// The full result of a checkout: the sale header, its lines, the recorded
/// payments, and change owed — everything the register needs to print a
/// receipt without another round trip.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct SaleReceipt {
    pub sale: Sale,
    pub lines: Vec<SaleLine>,
    pub payments: Vec<Payment>,
    pub change_due_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Shift {
    pub id: String,
    pub store_id: String,
    pub terminal_id: String,
    pub opened_by: String,
    pub closed_by: Option<String>,
    pub opening_float_cents: i64,
    pub expected_cash_cents: Option<i64>,
    pub counted_cash_cents: Option<i64>,
    pub variance_cents: Option<i64>,
    pub opened_at: i64,
    pub closed_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct CashMovement {
    pub id: String,
    pub shift_id: String,
    pub kind: String,
    pub amount_cents: i64,
    pub reason: Option<String>,
    pub created_by: String,
    pub created_at: i64,
}

/// A denormalized row for the inventory screen: current on-hand quantity
/// alongside the product/variant names it belongs to.
#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct StockLevel {
    pub variant_id: String,
    pub product_name: String,
    pub sku: String,
    pub qty_on_hand: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct StockMovement {
    pub id: String,
    pub store_id: String,
    pub variant_id: String,
    pub qty_delta: i32,
    pub reason: String,
    pub reference_id: Option<String>,
    pub created_at: i64,
    pub created_by: Option<String>,
}
