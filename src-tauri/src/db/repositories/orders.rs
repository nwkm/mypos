use crate::db::models::{OrderDetail, OrderLine, OrderSummary, Payment, Sale};
use crate::db::repositories::{cost_lots, inventory};
use crate::db::DbPool;
use crate::domain::{Money, TaxRateBps};

#[derive(Debug, thiserror::Error)]
pub enum UpdateLineError {
    #[error("sale line not found")]
    NotFound,
    #[error("this order has been voided and can no longer be edited")]
    Voided,
    #[error("quantity must be at least 1")]
    InvalidQty,
    #[error("price cannot be negative")]
    InvalidPrice,
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

#[derive(Debug, thiserror::Error)]
pub enum UpdateFieldError {
    #[error("order not found")]
    NotFound,
    #[error("only orders with status 'incomplete' can be edited this way")]
    NotEditable,
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

#[derive(Debug, thiserror::Error)]
pub enum UpdatePaidError {
    #[error("order not found")]
    NotFound,
    #[error("only orders with status 'incomplete' can be edited this way")]
    NotEditable,
    #[error("paid amount cannot be negative")]
    Negative,
    #[error("paid amount cannot exceed the order total of {total_cents} cents")]
    ExceedsTotal { total_cents: i64 },
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

#[derive(Debug, thiserror::Error)]
pub enum ToggleStatusError {
    #[error("order not found")]
    NotFound,
    #[error("a voided order's status can't be changed")]
    Voided,
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

#[derive(Debug, thiserror::Error)]
pub enum AddPaymentError {
    #[error("order not found")]
    NotFound,
    #[error("this order has been voided and can no longer accept payments")]
    Voided,
    #[error("this order is already fully paid")]
    AlreadyPaid,
    #[error("payment amount must be greater than zero")]
    InvalidAmount,
    #[error("payment amount cannot exceed the remaining balance of {remaining_cents} cents")]
    ExceedsRemaining { remaining_cents: i64 },
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

#[derive(Debug, Default)]
pub struct OrderFilter<'a> {
    pub query: Option<&'a str>,
    pub status: Option<&'a str>,
    pub limit: i64,
    pub offset: i64,
}

/// Sales with their customer name and item count — what the Orders list
/// renders, filtered by an optional order-id/customer-name search and
/// status.
pub async fn list(
    pool: &DbPool,
    store_id: &str,
    filter: OrderFilter<'_>,
) -> Result<Vec<OrderSummary>, sqlx::Error> {
    let like = filter.query.map(|q| format!("%{q}%"));

    sqlx::query_as::<_, OrderSummary>(
        "SELECT
            s.id, c.name AS customer_name,
            (SELECT COALESCE(SUM(sl.qty), 0) FROM sale_lines sl WHERE sl.sale_id = s.id) AS item_count,
            s.total_cents, s.status, s.created_at
         FROM sales s
         LEFT JOIN customers c ON c.id = s.customer_id
         WHERE s.store_id = ?
           AND (? IS NULL OR s.status = ?)
           AND (? IS NULL OR s.id LIKE ? OR c.name LIKE ?)
         ORDER BY s.created_at DESC
         LIMIT ? OFFSET ?",
    )
    .bind(store_id)
    .bind(filter.status)
    .bind(filter.status)
    .bind(&like)
    .bind(&like)
    .bind(&like)
    .bind(filter.limit)
    .bind(filter.offset)
    .fetch_all(pool)
    .await
}

/// Marks a completed sale as voided/refunded — the Order Detail page's
/// "Refund Order" action. Reflected on the Orders list as a struck-through
/// row.
pub async fn void(pool: &DbPool, sale_id: &str) -> Result<Sale, sqlx::Error> {
    sqlx::query("UPDATE sales SET status = 'voided' WHERE id = ?")
        .bind(sale_id)
        .execute(pool)
        .await?;

    sqlx::query_as::<_, Sale>(
        "SELECT id, store_id, terminal_id, shift_id, cashier_id, customer_id, subtotal_cents,
                discount_cents, tax_cents, total_cents, status, created_at
         FROM sales WHERE id = ?",
    )
    .bind(sale_id)
    .fetch_one(pool)
    .await
}

pub async fn find_detail(pool: &DbPool, sale_id: &str) -> Result<Option<OrderDetail>, sqlx::Error> {
    let sale = sqlx::query_as::<_, Sale>(
        "SELECT id, store_id, terminal_id, shift_id, cashier_id, customer_id, subtotal_cents,
                discount_cents, tax_cents, total_cents, status, created_at
         FROM sales WHERE id = ?",
    )
    .bind(sale_id)
    .fetch_optional(pool)
    .await?;

    let Some(sale) = sale else {
        return Ok(None);
    };

    let customer_name: Option<String> = if let Some(customer_id) = &sale.customer_id {
        sqlx::query_scalar("SELECT name FROM customers WHERE id = ?")
            .bind(customer_id)
            .fetch_optional(pool)
            .await?
    } else {
        None
    };

    let cashier_name: String = sqlx::query_scalar("SELECT display_name FROM users WHERE id = ?")
        .bind(&sale.cashier_id)
        .fetch_one(pool)
        .await?;

    let lines = sqlx::query_as::<_, OrderLine>(
        "SELECT sl.id AS id, p.name AS product_name, v.sku AS sku, sl.qty, sl.unit_price_cents, sl.line_total_cents
         FROM sale_lines sl
         JOIN product_variants v ON v.id = sl.variant_id
         JOIN products p ON p.id = v.product_id
         WHERE sl.sale_id = ?",
    )
    .bind(sale_id)
    .fetch_all(pool)
    .await?;

    let payments = sqlx::query_as::<_, Payment>(
        "SELECT id, sale_id, method, amount_cents, created_at FROM payments WHERE sale_id = ? ORDER BY created_at ASC",
    )
    .bind(sale_id)
    .fetch_all(pool)
    .await?;

    Ok(Some(OrderDetail {
        sale,
        customer_name,
        cashier_name,
        lines,
        payments,
    }))
}

const TAX_RATE_QUERY: &str = "SELECT tr.rate_bps
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     LEFT JOIN tax_rates tr ON tr.id = p.tax_rate_id
     WHERE v.id = ?";

/// Edits a sale line's qty/price after checkout — the Order Detail page's
/// inline qty/price editor. Recomputes that line's tax/total, reconciles
/// inventory and FIFO cost lots against any qty change, re-sums the sale's
/// header totals from all of its lines, and records an audit entry.
pub async fn update_line(
    pool: &DbPool,
    sale_line_id: &str,
    qty: Option<i32>,
    unit_price_cents: Option<i64>,
    actor_id: &str,
) -> Result<OrderDetail, UpdateLineError> {
    if let Some(q) = qty {
        if q < 1 {
            return Err(UpdateLineError::InvalidQty);
        }
    }
    if let Some(p) = unit_price_cents {
        if p < 0 {
            return Err(UpdateLineError::InvalidPrice);
        }
    }

    let mut tx = pool.begin().await?;

    let existing: Option<(String, String, i32, i64, i64, String, String)> = sqlx::query_as(
        "SELECT sl.sale_id, sl.variant_id, sl.qty, sl.unit_price_cents, sl.discount_cents,
                s.store_id, s.status
         FROM sale_lines sl
         JOIN sales s ON s.id = sl.sale_id
         WHERE sl.id = ?",
    )
    .bind(sale_line_id)
    .fetch_optional(&mut *tx)
    .await?;

    let Some((sale_id, variant_id, old_qty, old_price, discount_cents, store_id, status)) =
        existing
    else {
        return Err(UpdateLineError::NotFound);
    };

    if status == "voided" {
        return Err(UpdateLineError::Voided);
    }

    let new_qty = qty.unwrap_or(old_qty);
    let new_price = unit_price_cents.unwrap_or(old_price);

    let rate_bps: Option<i32> = sqlx::query_scalar(TAX_RATE_QUERY)
        .bind(&variant_id)
        .fetch_optional(&mut *tx)
        .await?
        .flatten();
    let tax_rate = TaxRateBps(rate_bps.unwrap_or(0));

    let gross = Money::cents(new_qty as i64 * new_price);
    let discount = Money::cents(discount_cents.min(gross.as_cents()));
    let net = gross - discount;
    let tax = tax_rate.apply(net);
    let total = net + tax;

    if new_qty != old_qty {
        let delta = new_qty - old_qty;
        if delta > 0 {
            let fallback_cost_cents: i64 =
                sqlx::query_scalar("SELECT cost_cents FROM product_variants WHERE id = ?")
                    .bind(&variant_id)
                    .fetch_one(&mut *tx)
                    .await?;
            let consumptions = cost_lots::consume_fifo(
                &mut tx,
                &store_id,
                &variant_id,
                delta,
                fallback_cost_cents,
            )
            .await?;
            cost_lots::record_consumptions(&mut tx, sale_line_id, &consumptions).await?;
        } else {
            cost_lots::return_fifo(&mut tx, sale_line_id, -delta).await?;
        }

        inventory::record_movement(
            &mut tx,
            &store_id,
            &variant_id,
            -delta,
            "sale_adjustment",
            Some(&sale_id),
            Some(actor_id),
        )
        .await?;
    }

    let unit_cost_cents_snapshot: i64 = {
        let (total_cost, total_qty): (Option<i64>, Option<i64>) = sqlx::query_as(
            "SELECT SUM(qty * unit_cost_cents), SUM(qty) FROM sale_line_cost_consumptions WHERE sale_line_id = ?",
        )
        .bind(sale_line_id)
        .fetch_one(&mut *tx)
        .await?;
        match (total_cost, total_qty) {
            (Some(cost), Some(q)) if q > 0 => cost / q,
            _ => 0,
        }
    };

    sqlx::query(
        "UPDATE sale_lines
         SET qty = ?, unit_price_cents = ?, tax_cents = ?, line_total_cents = ?, unit_cost_cents_snapshot = ?
         WHERE id = ?",
    )
    .bind(new_qty)
    .bind(new_price)
    .bind(tax.as_cents())
    .bind(total.as_cents())
    .bind(unit_cost_cents_snapshot)
    .bind(sale_line_id)
    .execute(&mut *tx)
    .await?;

    let sums: (i64, i64, i64, i64) = sqlx::query_as(
        "SELECT COALESCE(SUM(qty * unit_price_cents), 0),
                COALESCE(SUM(discount_cents), 0),
                COALESCE(SUM(tax_cents), 0),
                COALESCE(SUM(line_total_cents), 0)
         FROM sale_lines WHERE sale_id = ?",
    )
    .bind(&sale_id)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query(
        "UPDATE sales SET subtotal_cents = ?, discount_cents = ?, tax_cents = ?, total_cents = ? WHERE id = ?",
    )
    .bind(sums.0)
    .bind(sums.1)
    .bind(sums.2)
    .bind(sums.3)
    .bind(&sale_id)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "UPDATE sales SET status = 'completed'
         WHERE id = ? AND status = 'incomplete'
           AND total_cents <= (SELECT COALESCE(SUM(amount_cents), 0) FROM payments WHERE sale_id = ?)",
    )
    .bind(&sale_id)
    .bind(&sale_id)
    .execute(&mut *tx)
    .await?;

    crate::db::repositories::audit::record(
        &mut tx,
        &store_id,
        None,
        Some(actor_id),
        "sale_line.updated",
        "sale_line",
        sale_line_id,
        Some(&serde_json::json!({ "qty": new_qty, "unit_price_cents": new_price })),
    )
    .await?;

    tx.commit().await?;

    Ok(find_detail(pool, &sale_id)
        .await?
        .expect("sale exists — just updated it"))
}

/// Manually toggles a sale between 'completed' and 'incomplete' — the Order
/// Detail page's status toggle. Voided sales can't be toggled.
pub async fn toggle_status(
    pool: &DbPool,
    sale_id: &str,
    actor_id: &str,
) -> Result<OrderDetail, ToggleStatusError> {
    let mut tx = pool.begin().await?;

    let row: Option<(String, String)> =
        sqlx::query_as("SELECT status, store_id FROM sales WHERE id = ?")
            .bind(sale_id)
            .fetch_optional(&mut *tx)
            .await?;

    let Some((status, store_id)) = row else {
        return Err(ToggleStatusError::NotFound);
    };
    if status == "voided" {
        return Err(ToggleStatusError::Voided);
    }

    let new_status = if status == "incomplete" {
        "completed"
    } else {
        "incomplete"
    };

    sqlx::query("UPDATE sales SET status = ? WHERE id = ?")
        .bind(new_status)
        .bind(sale_id)
        .execute(&mut *tx)
        .await?;

    crate::db::repositories::audit::record(
        &mut tx,
        &store_id,
        None,
        Some(actor_id),
        "sale.status_toggled",
        "sale",
        sale_id,
        Some(&serde_json::json!({ "from": status, "to": new_status })),
    )
    .await?;

    tx.commit().await?;

    Ok(find_detail(pool, sale_id)
        .await?
        .expect("sale exists — just updated it"))
}

/// Records a down payment against an existing order — the Order Detail
/// page's Payment form. Caps the amount at the remaining balance, and if the
/// payment brings the balance to zero, auto-flips the sale's status to
/// 'completed' in the same transaction.
pub async fn add_payment(
    pool: &DbPool,
    sale_id: &str,
    amount_cents: i64,
    actor_id: &str,
) -> Result<OrderDetail, AddPaymentError> {
    if amount_cents <= 0 {
        return Err(AddPaymentError::InvalidAmount);
    }

    let mut tx = pool.begin().await?;

    let row: Option<(String, i64, String)> =
        sqlx::query_as("SELECT status, total_cents, store_id FROM sales WHERE id = ?")
            .bind(sale_id)
            .fetch_optional(&mut *tx)
            .await?;

    let Some((status, total_cents, store_id)) = row else {
        return Err(AddPaymentError::NotFound);
    };
    if status == "voided" {
        return Err(AddPaymentError::Voided);
    }

    let paid: i64 =
        sqlx::query_scalar("SELECT COALESCE(SUM(amount_cents), 0) FROM payments WHERE sale_id = ?")
            .bind(sale_id)
            .fetch_one(&mut *tx)
            .await?;
    let remaining = total_cents - paid;

    if remaining <= 0 {
        return Err(AddPaymentError::AlreadyPaid);
    }
    if amount_cents > remaining {
        return Err(AddPaymentError::ExceedsRemaining {
            remaining_cents: remaining,
        });
    }

    crate::db::repositories::sales::insert_payment(
        &mut tx,
        sale_id,
        crate::db::repositories::sales::NewPayment {
            method: "cash",
            amount_cents,
        },
    )
    .await?;

    let new_remaining = remaining - amount_cents;
    if new_remaining <= 0 && status == "incomplete" {
        sqlx::query("UPDATE sales SET status = 'completed' WHERE id = ?")
            .bind(sale_id)
            .execute(&mut *tx)
            .await?;
    }

    crate::db::repositories::audit::record(
        &mut tx,
        &store_id,
        None,
        Some(actor_id),
        "sale.payment_added",
        "sale",
        sale_id,
        Some(
            &serde_json::json!({ "amount_cents": amount_cents, "remaining_cents": new_remaining }),
        ),
    )
    .await?;

    tx.commit().await?;

    Ok(find_detail(pool, sale_id)
        .await?
        .expect("sale exists — just updated it"))
}

/// Corrects the customer on an order from the Order Detail page. Only
/// allowed while the order is still 'incomplete' — completed and voided
/// orders are read-only.
pub async fn update_customer(
    pool: &DbPool,
    sale_id: &str,
    customer_id: Option<&str>,
    actor_id: &str,
) -> Result<OrderDetail, UpdateFieldError> {
    let mut tx = pool.begin().await?;

    let row: Option<(String, String)> =
        sqlx::query_as("SELECT status, store_id FROM sales WHERE id = ?")
            .bind(sale_id)
            .fetch_optional(&mut *tx)
            .await?;
    let Some((status, store_id)) = row else {
        return Err(UpdateFieldError::NotFound);
    };
    if status != "incomplete" {
        return Err(UpdateFieldError::NotEditable);
    }

    sqlx::query("UPDATE sales SET customer_id = ? WHERE id = ?")
        .bind(customer_id)
        .bind(sale_id)
        .execute(&mut *tx)
        .await?;

    crate::db::repositories::audit::record(
        &mut tx,
        &store_id,
        None,
        Some(actor_id),
        "sale.customer_updated",
        "sale",
        sale_id,
        Some(&serde_json::json!({ "customer_id": customer_id })),
    )
    .await?;

    tx.commit().await?;

    Ok(find_detail(pool, sale_id)
        .await?
        .expect("sale exists — just updated it"))
}

/// Corrects the cashier on an order from the Order Detail page. Only
/// allowed while the order is still 'incomplete' — completed and voided
/// orders are read-only.
pub async fn update_cashier(
    pool: &DbPool,
    sale_id: &str,
    cashier_id: &str,
    actor_id: &str,
) -> Result<OrderDetail, UpdateFieldError> {
    let mut tx = pool.begin().await?;

    let row: Option<(String, String)> =
        sqlx::query_as("SELECT status, store_id FROM sales WHERE id = ?")
            .bind(sale_id)
            .fetch_optional(&mut *tx)
            .await?;
    let Some((status, store_id)) = row else {
        return Err(UpdateFieldError::NotFound);
    };
    if status != "incomplete" {
        return Err(UpdateFieldError::NotEditable);
    }

    sqlx::query("UPDATE sales SET cashier_id = ? WHERE id = ?")
        .bind(cashier_id)
        .bind(sale_id)
        .execute(&mut *tx)
        .await?;

    crate::db::repositories::audit::record(
        &mut tx,
        &store_id,
        None,
        Some(actor_id),
        "sale.cashier_updated",
        "sale",
        sale_id,
        Some(&serde_json::json!({ "cashier_id": cashier_id })),
    )
    .await?;

    tx.commit().await?;

    Ok(find_detail(pool, sale_id)
        .await?
        .expect("sale exists — just updated it"))
}

/// Corrects the date/time on an order from the Order Detail page. Only
/// allowed while the order is still 'incomplete' — completed and voided
/// orders are read-only.
pub async fn update_date(
    pool: &DbPool,
    sale_id: &str,
    created_at: i64,
    actor_id: &str,
) -> Result<OrderDetail, UpdateFieldError> {
    let mut tx = pool.begin().await?;

    let row: Option<(String, String)> =
        sqlx::query_as("SELECT status, store_id FROM sales WHERE id = ?")
            .bind(sale_id)
            .fetch_optional(&mut *tx)
            .await?;
    let Some((status, store_id)) = row else {
        return Err(UpdateFieldError::NotFound);
    };
    if status != "incomplete" {
        return Err(UpdateFieldError::NotEditable);
    }

    sqlx::query("UPDATE sales SET created_at = ? WHERE id = ?")
        .bind(created_at)
        .bind(sale_id)
        .execute(&mut *tx)
        .await?;

    crate::db::repositories::audit::record(
        &mut tx,
        &store_id,
        None,
        Some(actor_id),
        "sale.date_updated",
        "sale",
        sale_id,
        Some(&serde_json::json!({ "created_at": created_at })),
    )
    .await?;

    tx.commit().await?;

    Ok(find_detail(pool, sale_id)
        .await?
        .expect("sale exists — just updated it"))
}

/// Directly sets the total paid amount on an order from the Order Detail
/// page, replacing whatever payment rows already exist with a single
/// consolidated payment. Only allowed while the order is still
/// 'incomplete'. Recomputes status: paid >= total flips to 'completed',
/// otherwise the order stays (or becomes) 'incomplete'.
pub async fn update_paid(
    pool: &DbPool,
    sale_id: &str,
    paid_cents: i64,
    actor_id: &str,
) -> Result<OrderDetail, UpdatePaidError> {
    if paid_cents < 0 {
        return Err(UpdatePaidError::Negative);
    }

    let mut tx = pool.begin().await?;

    let row: Option<(String, i64, String)> =
        sqlx::query_as("SELECT status, total_cents, store_id FROM sales WHERE id = ?")
            .bind(sale_id)
            .fetch_optional(&mut *tx)
            .await?;
    let Some((status, total_cents, store_id)) = row else {
        return Err(UpdatePaidError::NotFound);
    };
    if status != "incomplete" {
        return Err(UpdatePaidError::NotEditable);
    }
    if paid_cents > total_cents {
        return Err(UpdatePaidError::ExceedsTotal { total_cents });
    }

    sqlx::query("DELETE FROM payments WHERE sale_id = ?")
        .bind(sale_id)
        .execute(&mut *tx)
        .await?;

    if paid_cents > 0 {
        crate::db::repositories::sales::insert_payment(
            &mut tx,
            sale_id,
            crate::db::repositories::sales::NewPayment {
                method: "cash",
                amount_cents: paid_cents,
            },
        )
        .await?;
    }

    let new_status = if paid_cents >= total_cents {
        "completed"
    } else {
        "incomplete"
    };

    sqlx::query("UPDATE sales SET status = ? WHERE id = ?")
        .bind(new_status)
        .bind(sale_id)
        .execute(&mut *tx)
        .await?;

    crate::db::repositories::audit::record(
        &mut tx,
        &store_id,
        None,
        Some(actor_id),
        "sale.paid_amount_set",
        "sale",
        sale_id,
        Some(&serde_json::json!({ "paid_cents": paid_cents, "status": new_status })),
    )
    .await?;

    tx.commit().await?;

    Ok(find_detail(pool, sale_id)
        .await?
        .expect("sale exists — just updated it"))
}
