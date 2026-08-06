use crate::db::models::{Category, CategoryWithCount};
use crate::db::time::now_millis;
use crate::db::DbPool;
use uuid::Uuid;

pub struct NewCategory<'a> {
    pub store_id: &'a str,
    pub name: &'a str,
    pub parent_id: Option<&'a str>,
    pub icon: Option<&'a str>,
    pub description: Option<&'a str>,
}

pub async fn create(pool: &DbPool, new: NewCategory<'_>) -> Result<Category, sqlx::Error> {
    let id = Uuid::now_v7().to_string();
    let updated_at = now_millis();

    sqlx::query(
        "INSERT INTO categories (id, store_id, name, parent_id, icon, description, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(new.store_id)
    .bind(new.name)
    .bind(new.parent_id)
    .bind(new.icon)
    .bind(new.description)
    .bind(updated_at)
    .execute(pool)
    .await?;

    Ok(Category {
        id,
        store_id: new.store_id.to_string(),
        name: new.name.to_string(),
        parent_id: new.parent_id.map(str::to_string),
        icon: new.icon.map(str::to_string),
        description: new.description.map(str::to_string),
        updated_at,
        version: 1,
        deleted: false,
    })
}

pub async fn update(
    pool: &DbPool,
    id: &str,
    name: &str,
    icon: Option<&str>,
    description: Option<&str>,
) -> Result<Category, sqlx::Error> {
    sqlx::query(
        "UPDATE categories
         SET name = ?, icon = ?, description = ?, updated_at = ?, version = version + 1
         WHERE id = ?",
    )
    .bind(name)
    .bind(icon)
    .bind(description)
    .bind(now_millis())
    .bind(id)
    .execute(pool)
    .await?;

    sqlx::query_as::<_, Category>(
        "SELECT id, store_id, name, parent_id, icon, description, updated_at, version, deleted
         FROM categories WHERE id = ?",
    )
    .bind(id)
    .fetch_one(pool)
    .await
}

pub async fn list(pool: &DbPool, store_id: &str) -> Result<Vec<Category>, sqlx::Error> {
    sqlx::query_as::<_, Category>(
        "SELECT id, store_id, name, parent_id, icon, description, updated_at, version, deleted
         FROM categories WHERE store_id = ? AND deleted = 0 ORDER BY name",
    )
    .bind(store_id)
    .fetch_all(pool)
    .await
}

/// Categories with how many active, non-deleted products reference each —
/// what the Categories admin page renders.
pub async fn list_with_counts(
    pool: &DbPool,
    store_id: &str,
) -> Result<Vec<CategoryWithCount>, sqlx::Error> {
    sqlx::query_as::<_, CategoryWithCount>(
        "SELECT c.id, c.store_id, c.name, c.parent_id, c.icon, c.description,
                (SELECT COUNT(*) FROM products p
                 WHERE p.category_id = c.id AND p.deleted = 0 AND p.active = 1) AS product_count
         FROM categories c
         WHERE c.store_id = ? AND c.deleted = 0
         ORDER BY c.name",
    )
    .bind(store_id)
    .fetch_all(pool)
    .await
}
