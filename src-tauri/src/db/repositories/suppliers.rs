use crate::db::models::{Supplier, SupplierWithCount};
use crate::db::time::now_millis;
use crate::db::DbPool;
use uuid::Uuid;

pub struct NewSupplier<'a> {
    pub store_id: &'a str,
    pub name: &'a str,
    pub contact_name: Option<&'a str>,
    pub phone: Option<&'a str>,
    pub email: Option<&'a str>,
    pub address: Option<&'a str>,
}

pub async fn create(pool: &DbPool, new: NewSupplier<'_>) -> Result<Supplier, sqlx::Error> {
    let id = Uuid::now_v7().to_string();
    let updated_at = now_millis();

    sqlx::query(
        "INSERT INTO suppliers (id, store_id, name, contact_name, phone, email, address, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(new.store_id)
    .bind(new.name)
    .bind(new.contact_name)
    .bind(new.phone)
    .bind(new.email)
    .bind(new.address)
    .bind(updated_at)
    .execute(pool)
    .await?;

    Ok(Supplier {
        id,
        store_id: new.store_id.to_string(),
        name: new.name.to_string(),
        contact_name: new.contact_name.map(str::to_string),
        phone: new.phone.map(str::to_string),
        email: new.email.map(str::to_string),
        address: new.address.map(str::to_string),
        updated_at,
        version: 1,
        deleted: false,
    })
}

/// Suppliers with a live count of the active products sourced from them —
/// what the Suppliers admin table renders.
pub async fn list(pool: &DbPool, store_id: &str) -> Result<Vec<SupplierWithCount>, sqlx::Error> {
    sqlx::query_as::<_, SupplierWithCount>(
        "SELECT
            s.id, s.store_id, s.name, s.contact_name, s.phone, s.email, s.address,
            (SELECT COUNT(*) FROM products p
             WHERE p.supplier_id = s.id AND p.deleted = 0) AS product_count
         FROM suppliers s
         WHERE s.store_id = ? AND s.deleted = 0
         ORDER BY s.name",
    )
    .bind(store_id)
    .fetch_all(pool)
    .await
}

pub async fn find_by_id(pool: &DbPool, id: &str) -> Result<Option<Supplier>, sqlx::Error> {
    sqlx::query_as::<_, Supplier>(
        "SELECT id, store_id, name, contact_name, phone, email, address, updated_at, version, deleted
         FROM suppliers WHERE id = ?",
    )
    .bind(id)
    .fetch_optional(pool)
    .await
}

pub struct SupplierUpdate<'a> {
    pub name: &'a str,
    pub contact_name: Option<&'a str>,
    pub phone: Option<&'a str>,
    pub email: Option<&'a str>,
    pub address: Option<&'a str>,
}

pub async fn update(
    pool: &DbPool,
    id: &str,
    update: SupplierUpdate<'_>,
) -> Result<Supplier, sqlx::Error> {
    sqlx::query(
        "UPDATE suppliers
         SET name = ?, contact_name = ?, phone = ?, email = ?, address = ?,
             updated_at = ?, version = version + 1
         WHERE id = ?",
    )
    .bind(update.name)
    .bind(update.contact_name)
    .bind(update.phone)
    .bind(update.email)
    .bind(update.address)
    .bind(now_millis())
    .bind(id)
    .execute(pool)
    .await?;

    sqlx::query_as::<_, Supplier>(
        "SELECT id, store_id, name, contact_name, phone, email, address, updated_at, version, deleted
         FROM suppliers WHERE id = ?",
    )
    .bind(id)
    .fetch_one(pool)
    .await
}

pub async fn delete(pool: &DbPool, id: &str) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE suppliers SET deleted = 1, updated_at = ? WHERE id = ?")
        .bind(now_millis())
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}
