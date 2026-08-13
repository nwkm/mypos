use crate::db::models::{SaleReceipt, User};
use crate::db::repositories::{audit, cost_lots, inventory, outbox, sales};
use crate::db::DbPool;
use crate::domain::{
    price_line, settle_tender, Discount, LinePricing, Money, TaxRateBps, Tender, TenderError,
};
use serde_json::json;
use sqlx::{Sqlite, Transaction};

#[derive(Debug, Clone, serde::Deserialize, specta::Type)]
pub struct CartLine {
    pub variant_id: String,
    pub qty: i32,
    pub unit_price_cents: i64,
    pub discount: Option<Discount>,
}

#[derive(Debug, Clone, serde::Deserialize, specta::Type)]
pub struct PaymentInput {
    pub method: String,
    pub amount_cents: i64,
}

#[derive(Debug, Clone, serde::Deserialize, specta::Type)]
pub struct CheckoutInput {
    pub sale_id: String,
    pub store_id: String,
    pub terminal_id: String,
    pub shift_id: Option<String>,
    pub cashier_id: String,
    pub customer_id: Option<String>,
    pub lines: Vec<CartLine>,
    pub payments: Vec<PaymentInput>,
    /// When true, `payments` is treated as a down payment rather than full
    /// tender: any amount from 1 cent up to the total is accepted (instead
    /// of requiring the total to be covered), and the sale is recorded as
    /// 'incomplete' unless the down payment happens to cover the total.
    pub is_down_payment: bool,
}

#[derive(Debug, Clone, Copy, serde::Serialize, specta::Type)]
pub struct CartTotals {
    pub subtotal_cents: i64,
    pub discount_cents: i64,
    pub tax_cents: i64,
    pub total_cents: i64,
}

#[derive(Debug, thiserror::Error)]
pub enum CheckoutError {
    #[error("cart is empty")]
    EmptyCart,
    #[error("variant {0} was not found in this store's catalog")]
    VariantNotFound(String),
    #[error(transparent)]
    Tender(#[from] TenderError),
    #[error("down payment must be greater than zero")]
    InvalidDownPayment,
    #[error("down payment of {tendered} cannot exceed the total of {total}")]
    DownPaymentExceedsTotal { tendered: Money, total: Money },
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

const TAX_RATE_QUERY: &str = "SELECT tr.rate_bps
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     LEFT JOIN tax_rates tr ON tr.id = p.tax_rate_id
     WHERE v.id = ? AND p.store_id = ? AND v.deleted = 0 AND p.deleted = 0";

/// Looks up the tax rate in effect for a variant's product, scoped to the
/// selling store (so a variant from another store can't be rung up here).
async fn tax_rate_for_variant(
    tx: &mut Transaction<'_, Sqlite>,
    store_id: &str,
    variant_id: &str,
) -> Result<TaxRateBps, CheckoutError> {
    let row: Option<(Option<i32>,)> = sqlx::query_as(TAX_RATE_QUERY)
        .bind(variant_id)
        .bind(store_id)
        .fetch_optional(&mut **tx)
        .await?;

    match row {
        Some((rate_bps,)) => Ok(TaxRateBps(rate_bps.unwrap_or(0))),
        None => Err(CheckoutError::VariantNotFound(variant_id.to_string())),
    }
}

/// Read-only counterpart of `tax_rate_for_variant` for pricing a cart before
/// checkout (e.g. to show the register an accurate total to tender against).
async fn tax_rate_for_variant_readonly(
    pool: &DbPool,
    store_id: &str,
    variant_id: &str,
) -> Result<TaxRateBps, CheckoutError> {
    let row: Option<(Option<i32>,)> = sqlx::query_as(TAX_RATE_QUERY)
        .bind(variant_id)
        .bind(store_id)
        .fetch_optional(pool)
        .await?;

    match row {
        Some((rate_bps,)) => Ok(TaxRateBps(rate_bps.unwrap_or(0))),
        None => Err(CheckoutError::VariantNotFound(variant_id.to_string())),
    }
}

/// Prices a cart without writing anything — lets the register show the
/// cashier an accurate tax-inclusive total before they collect payment.
pub async fn quote_cart(
    pool: &DbPool,
    store_id: &str,
    lines: &[CartLine],
) -> Result<CartTotals, CheckoutError> {
    let mut totals = CartTotals {
        subtotal_cents: 0,
        discount_cents: 0,
        tax_cents: 0,
        total_cents: 0,
    };

    for line in lines {
        let tax_rate = tax_rate_for_variant_readonly(pool, store_id, &line.variant_id).await?;
        let pricing: LinePricing = price_line(
            line.qty,
            Money::cents(line.unit_price_cents),
            line.discount,
            tax_rate,
        );
        totals.subtotal_cents += pricing.gross.as_cents();
        totals.discount_cents += pricing.discount.as_cents();
        totals.tax_cents += pricing.tax.as_cents();
        totals.total_cents += pricing.total.as_cents();
    }

    Ok(totals)
}

/// Rings up a sale in a single SQLite transaction: prices every line
/// (tax resolved server-side from the product's tax rate), validates the
/// tender covers the total, then atomically writes the sale header, lines,
/// payments, inventory ledger movements, outbox entry, and audit log.
///
/// Idempotent on `input.sale_id`: a retried submit with the same id (e.g.
/// after a lost response) returns the already-recorded sale instead of
/// double-charging or double-decrementing stock.
pub async fn checkout(pool: &DbPool, input: CheckoutInput) -> Result<SaleReceipt, CheckoutError> {
    if let Some(existing) = sales::find_by_id(pool, &input.sale_id).await? {
        let lines = sales::list_lines(pool, &existing.id).await?;
        let payments = sales::list_payments(pool, &existing.id).await?;
        let tendered: i64 = payments.iter().map(|p| p.amount_cents).sum();
        return Ok(SaleReceipt {
            change_due_cents: (tendered - existing.total_cents).max(0),
            sale: existing,
            lines,
            payments,
        });
    }

    if input.lines.is_empty() {
        return Err(CheckoutError::EmptyCart);
    }

    let mut tx = pool.begin().await?;

    let mut subtotal = Money::ZERO;
    let mut discount_total = Money::ZERO;
    let mut tax_total = Money::ZERO;
    let mut total = Money::ZERO;
    let mut priced_lines = Vec::with_capacity(input.lines.len());

    for line in &input.lines {
        let tax_rate = tax_rate_for_variant(&mut tx, &input.store_id, &line.variant_id).await?;
        let pricing = price_line(
            line.qty,
            Money::cents(line.unit_price_cents),
            line.discount,
            tax_rate,
        );
        subtotal = subtotal + pricing.gross;
        discount_total = discount_total + pricing.discount;
        tax_total = tax_total + pricing.tax;
        total = total + pricing.total;
        priced_lines.push((line, pricing));
    }

    let (status, change_due) = if input.is_down_payment {
        let tendered_cents: i64 = input.payments.iter().map(|p| p.amount_cents).sum();
        if tendered_cents <= 0 {
            return Err(CheckoutError::InvalidDownPayment);
        }
        if tendered_cents > total.as_cents() {
            return Err(CheckoutError::DownPaymentExceedsTotal {
                tendered: Money::cents(tendered_cents),
                total,
            });
        }
        let status = if tendered_cents >= total.as_cents() {
            "completed"
        } else {
            "incomplete"
        };
        (status, Money::ZERO)
    } else {
        let tenders: Vec<Tender> = input
            .payments
            .iter()
            .map(|p| Tender {
                method: p.method.clone(),
                amount: Money::cents(p.amount_cents),
            })
            .collect();
        ("completed", settle_tender(&tenders, total)?)
    };

    let sale = sales::insert_sale(
        &mut tx,
        sales::NewSale {
            id: &input.sale_id,
            store_id: &input.store_id,
            terminal_id: &input.terminal_id,
            shift_id: input.shift_id.as_deref(),
            cashier_id: &input.cashier_id,
            customer_id: input.customer_id.as_deref(),
            subtotal_cents: subtotal.as_cents(),
            discount_cents: discount_total.as_cents(),
            tax_cents: tax_total.as_cents(),
            total_cents: total.as_cents(),
            status,
        },
    )
    .await?;

    let mut sale_lines = Vec::with_capacity(priced_lines.len());
    for (line, pricing) in &priced_lines {
        let fallback_cost_cents: i64 =
            sqlx::query_scalar("SELECT cost_cents FROM product_variants WHERE id = ?")
                .bind(&line.variant_id)
                .fetch_one(&mut *tx)
                .await?;

        let consumptions = cost_lots::consume_fifo(
            &mut tx,
            &input.store_id,
            &line.variant_id,
            line.qty,
            fallback_cost_cents,
        )
        .await?;
        let total_cost_cents: i64 = consumptions
            .iter()
            .map(|c| c.qty as i64 * c.unit_cost_cents)
            .sum();
        let unit_cost_cents_snapshot = total_cost_cents / line.qty as i64;

        let sale_line = sales::insert_sale_line(
            &mut tx,
            &sale.id,
            sales::NewSaleLine {
                variant_id: &line.variant_id,
                qty: line.qty,
                unit_price_cents: line.unit_price_cents,
                discount_cents: pricing.discount.as_cents(),
                tax_cents: pricing.tax.as_cents(),
                line_total_cents: pricing.total.as_cents(),
                unit_cost_cents_snapshot,
            },
        )
        .await?;

        cost_lots::record_consumptions(&mut tx, &sale_line.id, &consumptions).await?;

        inventory::record_movement(
            &mut tx,
            &input.store_id,
            &line.variant_id,
            -line.qty,
            "sale",
            Some(&sale.id),
            Some(&input.cashier_id),
        )
        .await?;

        sale_lines.push(sale_line);
    }

    let mut payments = Vec::with_capacity(input.payments.len());
    for payment in &input.payments {
        payments.push(
            sales::insert_payment(
                &mut tx,
                &sale.id,
                sales::NewPayment {
                    method: &payment.method,
                    amount_cents: payment.amount_cents,
                },
            )
            .await?,
        );
    }

    let snapshot = json!({
        "sale": &sale,
        "lines": &sale_lines,
        "payments": &payments,
    });
    outbox::append(&mut tx, "sale", &sale.id, "upsert", &snapshot).await?;
    audit::record(
        &mut tx,
        &input.store_id,
        Some(&input.terminal_id),
        Some(&input.cashier_id),
        "sale.completed",
        "sale",
        &sale.id,
        Some(&snapshot),
    )
    .await?;

    tx.commit().await?;

    Ok(SaleReceipt {
        sale,
        lines: sale_lines,
        payments,
        change_due_cents: change_due.as_cents(),
    })
}

/// Resolves the cashier/terminal a checkout should be attributed to until
/// real PIN login (M5) exists — see `db::repositories::{terminals,users}`.
pub async fn default_actor(pool: &DbPool, store_id: &str) -> Result<(String, User), sqlx::Error> {
    let terminal =
        crate::db::repositories::terminals::get_or_create_default(pool, store_id).await?;
    let cashier =
        crate::db::repositories::users::get_or_create_default_cashier(pool, store_id).await?;
    Ok((terminal.id, cashier))
}
