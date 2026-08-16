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
    pub address: Option<String>,
    pub phone: Option<String>,
    pub logo_path: Option<String>,
    pub receipt_footer: Option<String>,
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
    pub email: Option<String>,
    pub phone: Option<String>,
    pub username: Option<String>,
    pub employee_code: Option<String>,
    pub hire_date: Option<i64>,
    pub manager_id: Option<String>,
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

/// A single store-wide config toggle (e.g. `product.show_tax_rate` ->
/// `"true"`/`"false"`). Applies to every user of the store, not per-account.
#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct StoreSetting {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Category {
    pub id: String,
    pub store_id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub icon: Option<String>,
    pub description: Option<String>,
    pub updated_at: i64,
    pub version: i64,
    pub deleted: bool,
}

/// A category alongside how many active products currently reference it —
/// what the Categories admin page needs in one query.
#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct CategoryWithCount {
    pub id: String,
    pub store_id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub icon: Option<String>,
    pub description: Option<String>,
    pub product_count: i64,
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
    pub supplier_id: Option<String>,
    pub active: bool,
    pub image_path: Option<String>,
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
    pub cost_cents: i64,
    pub low_stock_threshold: i64,
    pub updated_at: i64,
    pub version: i64,
    pub deleted: bool,
}

/// A denormalized row for the Products admin table: everything the list page
/// renders in one query, without a client-side join across products/variants.
#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct ProductAdminRow {
    pub product_id: String,
    pub variant_id: String,
    pub name: String,
    pub sku: String,
    pub category_name: Option<String>,
    pub price_cents: Option<i64>,
    pub qty_on_hand: i64,
    pub active: bool,
}

/// Everything the product edit form needs to prefill, in one query —
/// the product, its (sole) variant, current price, current stock, and
/// barcode, without a client-side join across four tables.
#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct ProductEditDetail {
    pub product_id: String,
    pub variant_id: String,
    pub name: String,
    pub description: Option<String>,
    pub category_id: Option<String>,
    pub supplier_id: Option<String>,
    pub tax_rate_id: Option<String>,
    pub image_path: Option<String>,
    pub sku: String,
    pub barcode: Option<String>,
    pub cost_cents: i64,
    pub price_cents: i64,
    pub low_stock_threshold: i64,
    pub qty_on_hand: i64,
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
    pub customer_id: Option<String>,
    pub subtotal_cents: i64,
    pub discount_cents: i64,
    pub tax_cents: i64,
    pub total_cents: i64,
    pub status: String,
    pub created_at: i64,
}

/// A denormalized row for the Orders list: sale header plus the names and
/// item count the table renders, without per-row follow-up queries.
#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct OrderSummary {
    pub id: String,
    pub customer_name: Option<String>,
    pub item_count: i64,
    pub total_cents: i64,
    pub status: String,
    pub created_at: i64,
}

/// Everything the Order Detail page needs: the sale header (with resolved
/// names) plus its priced lines and recorded payments.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct OrderDetail {
    pub sale: Sale,
    pub customer_name: Option<String>,
    pub cashier_name: String,
    pub lines: Vec<OrderLine>,
    pub payments: Vec<Payment>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct OrderLine {
    pub id: String,
    pub product_name: String,
    pub sku: String,
    pub qty: i32,
    pub unit_price_cents: i64,
    pub line_total_cents: i64,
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
    pub unit_cost_cents_snapshot: i64,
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
    pub category_name: Option<String>,
    pub qty_on_hand: i64,
    pub low_stock_threshold: i64,
    pub cost_cents: i64,
    pub updated_at: i64,
}

/// Store-wide inventory counters for the stat tiles atop the Inventory page.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct InventorySummary {
    pub total_products: i64,
    pub low_stock: i64,
    pub out_of_stock: i64,
    pub stock_value_cents: i64,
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

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct CostLot {
    pub id: String,
    pub store_id: String,
    pub variant_id: String,
    pub unit_cost_cents: i64,
    pub qty_received: i32,
    pub qty_remaining: i32,
    pub received_at: i64,
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Customer {
    pub id: String,
    pub store_id: String,
    pub name: String,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub loyalty_points: i64,
    pub notes: Option<String>,
    pub updated_at: i64,
    pub version: i64,
    pub deleted: bool,
}

/// A customer alongside the order history the Customers list shows —
/// order count and lifetime spend on completed sales.
#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct CustomerWithStats {
    pub id: String,
    pub store_id: String,
    pub name: String,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub loyalty_points: i64,
    pub order_count: i64,
    pub total_spent_cents: i64,
}

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct Supplier {
    pub id: String,
    pub store_id: String,
    pub name: String,
    pub contact_name: Option<String>,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub address: Option<String>,
    pub updated_at: i64,
    pub version: i64,
    pub deleted: bool,
}

/// A supplier alongside how many active products source from it.
#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct SupplierWithCount {
    pub id: String,
    pub store_id: String,
    pub name: String,
    pub contact_name: Option<String>,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub address: Option<String>,
    pub product_count: i64,
}

// ---------------------------------------------------------------------------
// Purchasing
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct PurchaseOrder {
    pub id: String,
    pub store_id: String,
    pub supplier_id: String,
    pub reference: String,
    pub status: String,
    pub total_cents: i64,
    pub created_by: Option<String>,
    pub created_at: i64,
    pub received_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct PurchaseOrderLine {
    pub id: String,
    pub purchase_order_id: String,
    pub variant_id: String,
    pub qty: i32,
    pub unit_cost_cents: i64,
    pub line_total_cents: i64,
}

/// A denormalized row for the Purchase Orders list.
#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct PurchaseOrderSummary {
    pub id: String,
    pub reference: String,
    pub supplier_name: String,
    pub item_count: i64,
    pub total_cents: i64,
    pub status: String,
    pub created_at: i64,
}

/// A purchase order line joined with the product/variant it's for, so the
/// detail view and the receiving flow don't need extra round trips.
#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct PurchaseOrderLineDetail {
    pub id: String,
    pub variant_id: String,
    pub product_name: String,
    pub sku: String,
    pub qty: i32,
    pub unit_cost_cents: i64,
    pub line_total_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct PurchaseOrderDetail {
    pub order: PurchaseOrder,
    pub supplier_name: String,
    pub lines: Vec<PurchaseOrderLineDetail>,
}

// ---------------------------------------------------------------------------
// Reports / analytics
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct SalesSummary {
    pub sales_cents: i64,
    pub profit_cents: i64,
    pub orders: i64,
    pub avg_order_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct PaymentMethodBreakdown {
    pub method: String,
    pub payment_count: i64,
    pub amount_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct TopProduct {
    pub product_name: String,
    pub qty_sold: i64,
    pub revenue_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct DailySales {
    pub day: String,
    pub orders: i64,
    pub total_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, FromRow)]
pub struct MonthlySales {
    pub month: String,
    pub total_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct AnalyticsSummary {
    pub total_sales_cents: i64,
    pub orders: i64,
    pub units_sold: i64,
    pub monthly_trend: Vec<MonthlySales>,
    pub top_products: Vec<TopProduct>,
}
