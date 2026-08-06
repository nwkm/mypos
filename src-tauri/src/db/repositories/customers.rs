use crate::db::models::{Customer, CustomerWithStats};
use crate::db::time::now_millis;
use crate::db::DbPool;
use uuid::Uuid;

pub struct NewCustomer<'a> {
    pub store_id: &'a str,
    pub name: &'a str,
    pub phone: Option<&'a str>,
    pub email: Option<&'a str>,
    pub notes: Option<&'a str>,
}

pub async fn create(pool: &DbPool, new: NewCustomer<'_>) -> Result<Customer, sqlx::Error> {
    let id = Uuid::now_v7().to_string();
    let updated_at = now_millis();

    sqlx::query(
        "INSERT INTO customers (id, store_id, name, phone, email, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(new.store_id)
    .bind(new.name)
    .bind(new.phone)
    .bind(new.email)
    .bind(new.notes)
    .bind(updated_at)
    .execute(pool)
    .await?;

    Ok(Customer {
        id,
        store_id: new.store_id.to_string(),
        name: new.name.to_string(),
        phone: new.phone.map(str::to_string),
        email: new.email.map(str::to_string),
        loyalty_points: 0,
        notes: new.notes.map(str::to_string),
        updated_at,
        version: 1,
        deleted: false,
    })
}

/// Customers with their completed-sale order count and lifetime spend —
/// what the Customers admin table renders, filtered by an optional
/// name/phone/email search.
pub async fn list(
    pool: &DbPool,
    store_id: &str,
    query: Option<&str>,
) -> Result<Vec<CustomerWithStats>, sqlx::Error> {
    let like = query.map(|q| format!("%{q}%"));

    sqlx::query_as::<_, CustomerWithStats>(
        "SELECT
            c.id, c.store_id, c.name, c.phone, c.email, c.loyalty_points,
            COUNT(s.id) AS order_count,
            COALESCE(SUM(s.total_cents), 0) AS total_spent_cents
         FROM customers c
         LEFT JOIN sales s ON s.customer_id = c.id AND s.status = 'completed'
         WHERE c.store_id = ? AND c.deleted = 0
           AND (? IS NULL OR c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ?)
         GROUP BY c.id
         ORDER BY c.name",
    )
    .bind(store_id)
    .bind(&like)
    .bind(&like)
    .bind(&like)
    .bind(&like)
    .fetch_all(pool)
    .await
}

pub async fn find_by_id(pool: &DbPool, id: &str) -> Result<Option<Customer>, sqlx::Error> {
    sqlx::query_as::<_, Customer>(
        "SELECT id, store_id, name, phone, email, loyalty_points, notes, updated_at, version, deleted
         FROM customers WHERE id = ?",
    )
    .bind(id)
    .fetch_optional(pool)
    .await
}

pub struct CustomerUpdate<'a> {
    pub name: &'a str,
    pub phone: Option<&'a str>,
    pub email: Option<&'a str>,
    pub notes: Option<&'a str>,
}

pub async fn update(
    pool: &DbPool,
    id: &str,
    update: CustomerUpdate<'_>,
) -> Result<Customer, sqlx::Error> {
    sqlx::query(
        "UPDATE customers
         SET name = ?, phone = ?, email = ?, notes = ?, updated_at = ?, version = version + 1
         WHERE id = ?",
    )
    .bind(update.name)
    .bind(update.phone)
    .bind(update.email)
    .bind(update.notes)
    .bind(now_millis())
    .bind(id)
    .execute(pool)
    .await?;

    sqlx::query_as::<_, Customer>(
        "SELECT id, store_id, name, phone, email, loyalty_points, notes, updated_at, version, deleted
         FROM customers WHERE id = ?",
    )
    .bind(id)
    .fetch_one(pool)
    .await
}

pub async fn delete(pool: &DbPool, id: &str) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE customers SET deleted = 1, updated_at = ? WHERE id = ?")
        .bind(now_millis())
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}
