use crate::db::models::Category;
use crate::db::time::now_millis;
use crate::db::DbPool;
use uuid::Uuid;

pub async fn create(
    pool: &DbPool,
    store_id: &str,
    name: &str,
    parent_id: Option<&str>,
) -> Result<Category, sqlx::Error> {
    let id = Uuid::now_v7().to_string();
    let updated_at = now_millis();

    sqlx::query(
        "INSERT INTO categories (id, store_id, name, parent_id, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(store_id)
    .bind(name)
    .bind(parent_id)
    .bind(updated_at)
    .execute(pool)
    .await?;

    Ok(Category {
        id,
        store_id: store_id.to_string(),
        name: name.to_string(),
        parent_id: parent_id.map(str::to_string),
        updated_at,
        version: 1,
        deleted: false,
    })
}

pub async fn list(pool: &DbPool, store_id: &str) -> Result<Vec<Category>, sqlx::Error> {
    sqlx::query_as::<_, Category>(
        "SELECT id, store_id, name, parent_id, updated_at, version, deleted
         FROM categories WHERE store_id = ? AND deleted = 0 ORDER BY name",
    )
    .bind(store_id)
    .fetch_all(pool)
    .await
}
