use crate::db::models::{CashMovement, Shift};
use crate::db::repositories::{audit, cash_movements, outbox, shifts};
use crate::db::DbPool;
use serde_json::json;

#[derive(Debug, thiserror::Error)]
pub enum ShiftError {
    #[error("a shift is already open on this terminal")]
    AlreadyOpen,
    #[error("shift not found")]
    NotFound,
    #[error("shift is already closed")]
    AlreadyClosed,
    #[error("amount must be greater than zero")]
    InvalidAmount,
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

pub async fn open_shift(
    pool: &DbPool,
    store_id: &str,
    terminal_id: &str,
    opened_by: &str,
    opening_float_cents: i64,
) -> Result<Shift, ShiftError> {
    if shifts::find_open_for_terminal(pool, terminal_id)
        .await?
        .is_some()
    {
        return Err(ShiftError::AlreadyOpen);
    }

    let mut tx = pool.begin().await?;
    let shift = shifts::open(
        &mut tx,
        store_id,
        terminal_id,
        opened_by,
        opening_float_cents,
    )
    .await?;

    let snapshot = json!(&shift);
    outbox::append(&mut tx, "shift", &shift.id, "upsert", &snapshot).await?;
    audit::record(
        &mut tx,
        store_id,
        Some(terminal_id),
        Some(opened_by),
        "shift.open",
        "shift",
        &shift.id,
        Some(&snapshot),
    )
    .await?;

    tx.commit().await?;
    Ok(shift)
}

/// Closes a shift and reconciles the drawer: expected cash is the opening
/// float plus cash sales rung up under this shift plus pay-ins minus
/// pay-outs; variance is what the cashier actually counted minus that.
pub async fn close_shift(
    pool: &DbPool,
    shift_id: &str,
    closed_by: &str,
    counted_cash_cents: i64,
) -> Result<Shift, ShiftError> {
    let shift = shifts::find_by_id(pool, shift_id)
        .await?
        .ok_or(ShiftError::NotFound)?;
    if shift.closed_at.is_some() {
        return Err(ShiftError::AlreadyClosed);
    }

    let cash_sales = shifts::cash_sales_total(pool, shift_id).await?;
    let pay_ins = cash_movements::sum_by_kind(pool, shift_id, "pay_in").await?;
    let pay_outs = cash_movements::sum_by_kind(pool, shift_id, "pay_out").await?;
    let expected_cash_cents = shift.opening_float_cents + cash_sales + pay_ins - pay_outs;
    let variance_cents = counted_cash_cents - expected_cash_cents;

    let mut tx = pool.begin().await?;
    shifts::close(
        &mut tx,
        shift_id,
        closed_by,
        expected_cash_cents,
        counted_cash_cents,
        variance_cents,
    )
    .await?;

    let snapshot = json!({
        "shift_id": shift_id,
        "expected_cash_cents": expected_cash_cents,
        "counted_cash_cents": counted_cash_cents,
        "variance_cents": variance_cents,
    });
    outbox::append(&mut tx, "shift", shift_id, "upsert", &snapshot).await?;
    audit::record(
        &mut tx,
        &shift.store_id,
        Some(&shift.terminal_id),
        Some(closed_by),
        "shift.close",
        "shift",
        shift_id,
        Some(&snapshot),
    )
    .await?;

    tx.commit().await?;

    Ok(Shift {
        closed_by: Some(closed_by.to_string()),
        expected_cash_cents: Some(expected_cash_cents),
        counted_cash_cents: Some(counted_cash_cents),
        variance_cents: Some(variance_cents),
        closed_at: Some(crate::db::time::now_millis()),
        ..shift
    })
}

async fn cash_movement(
    pool: &DbPool,
    shift_id: &str,
    kind: &str,
    amount_cents: i64,
    reason: Option<&str>,
    actor_id: &str,
) -> Result<CashMovement, ShiftError> {
    if amount_cents <= 0 {
        return Err(ShiftError::InvalidAmount);
    }
    let shift = shifts::find_by_id(pool, shift_id)
        .await?
        .ok_or(ShiftError::NotFound)?;
    if shift.closed_at.is_some() {
        return Err(ShiftError::AlreadyClosed);
    }

    let mut tx = pool.begin().await?;
    let movement =
        cash_movements::record(&mut tx, shift_id, kind, amount_cents, reason, actor_id).await?;

    let snapshot = json!(&movement);
    outbox::append(&mut tx, "cash_movement", &movement.id, "upsert", &snapshot).await?;
    audit::record(
        &mut tx,
        &shift.store_id,
        Some(&shift.terminal_id),
        Some(actor_id),
        &format!("shift.{kind}"),
        "cash_movement",
        &movement.id,
        Some(&snapshot),
    )
    .await?;

    tx.commit().await?;
    Ok(movement)
}

pub async fn pay_in(
    pool: &DbPool,
    shift_id: &str,
    amount_cents: i64,
    reason: Option<&str>,
    actor_id: &str,
) -> Result<CashMovement, ShiftError> {
    cash_movement(pool, shift_id, "pay_in", amount_cents, reason, actor_id).await
}

pub async fn pay_out(
    pool: &DbPool,
    shift_id: &str,
    amount_cents: i64,
    reason: Option<&str>,
    actor_id: &str,
) -> Result<CashMovement, ShiftError> {
    cash_movement(pool, shift_id, "pay_out", amount_cents, reason, actor_id).await
}
