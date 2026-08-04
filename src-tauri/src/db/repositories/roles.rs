use crate::db::models::Role;
use crate::db::DbPool;
use uuid::Uuid;

#[derive(sqlx::FromRow)]
struct RoleRow {
    id: String,
    name: String,
    permissions: String,
}

impl From<RoleRow> for Role {
    fn from(row: RoleRow) -> Self {
        Role {
            id: row.id,
            name: row.name,
            permissions: serde_json::from_str(&row.permissions).unwrap_or_default(),
        }
    }
}

/// The full permission catalog. Roles are seeded with a subset of these;
/// commands gate on individual permission strings via `require_permission`.
pub const CASHIER_PERMISSIONS: &[&str] = &["sale.create", "shift.manage"];
pub const MANAGER_PERMISSIONS: &[&str] = &[
    "sale.create",
    "discount.apply",
    "price.override",
    "refund.create",
    "void.create",
    "drawer.open",
    "reports.view",
    "inventory.adjust",
    "shift.manage",
];
pub const ADMIN_PERMISSIONS: &[&str] = &[
    "sale.create",
    "discount.apply",
    "price.override",
    "refund.create",
    "void.create",
    "drawer.open",
    "reports.view",
    "inventory.adjust",
    "shift.manage",
    "catalog.manage",
    "users.manage",
];

pub async fn get_or_create(
    pool: &DbPool,
    name: &str,
    permissions: &[&str],
) -> Result<Role, sqlx::Error> {
    if let Some(row) =
        sqlx::query_as::<_, RoleRow>("SELECT id, name, permissions FROM roles WHERE name = ?")
            .bind(name)
            .fetch_optional(pool)
            .await?
    {
        return Ok(row.into());
    }

    let id = Uuid::now_v7().to_string();
    let permissions_json = serde_json::to_string(permissions).unwrap();

    sqlx::query("INSERT INTO roles (id, name, permissions) VALUES (?, ?, ?)")
        .bind(&id)
        .bind(name)
        .bind(&permissions_json)
        .execute(pool)
        .await?;

    Ok(Role {
        id,
        name: name.to_string(),
        permissions: permissions.iter().map(|p| p.to_string()).collect(),
    })
}

/// Seeds the standard cashier/manager/admin roles if they don't exist yet.
pub async fn seed_defaults(pool: &DbPool) -> Result<(), sqlx::Error> {
    get_or_create(pool, "cashier", CASHIER_PERMISSIONS).await?;
    get_or_create(pool, "manager", MANAGER_PERMISSIONS).await?;
    get_or_create(pool, "admin", ADMIN_PERMISSIONS).await?;
    Ok(())
}

pub async fn find_by_id(pool: &DbPool, id: &str) -> Result<Option<Role>, sqlx::Error> {
    let row = sqlx::query_as::<_, RoleRow>("SELECT id, name, permissions FROM roles WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    Ok(row.map(Role::from))
}

pub async fn list(pool: &DbPool) -> Result<Vec<Role>, sqlx::Error> {
    let rows =
        sqlx::query_as::<_, RoleRow>("SELECT id, name, permissions FROM roles ORDER BY name")
            .fetch_all(pool)
            .await?;
    Ok(rows.into_iter().map(Role::from).collect())
}
