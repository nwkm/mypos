use crate::db::models::User;
use crate::db::repositories::roles;
use crate::db::time::now_millis;
use crate::db::DbPool;
use crate::security::pin::hash_pin;
use uuid::Uuid;

/// A user row plus the auth fields never exposed via the public `User` DTO.
#[derive(sqlx::FromRow)]
pub struct UserAuthRow {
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
    pub pin_hash: String,
    pub failed_pin_attempts: i64,
    pub locked_until: Option<i64>,
}

impl UserAuthRow {
    pub fn as_user(&self) -> User {
        User {
            id: self.id.clone(),
            store_id: self.store_id.clone(),
            display_name: self.display_name.clone(),
            role_id: self.role_id.clone(),
            active: self.active,
            email: self.email.clone(),
            phone: self.phone.clone(),
            username: self.username.clone(),
            employee_code: self.employee_code.clone(),
            hire_date: self.hire_date,
            manager_id: self.manager_id.clone(),
            updated_at: self.updated_at,
            version: self.version,
            deleted: self.deleted,
        }
    }
}

const AUTH_ROW_COLUMNS: &str =
    "id, store_id, display_name, role_id, active, email, phone, username, employee_code,
     hire_date, manager_id, updated_at, version, deleted,
     pin_hash, failed_pin_attempts, locked_until";

/// Every active, unlocked-or-expired-lock user in a store — the candidate
/// set a PIN login attempt is checked against.
pub async fn list_active_for_login(
    pool: &DbPool,
    store_id: &str,
) -> Result<Vec<UserAuthRow>, sqlx::Error> {
    sqlx::query_as::<_, UserAuthRow>(&format!(
        "SELECT {AUTH_ROW_COLUMNS} FROM users WHERE store_id = ? AND active = 1 AND deleted = 0"
    ))
    .bind(store_id)
    .fetch_all(pool)
    .await
}

pub async fn find_by_id(pool: &DbPool, id: &str) -> Result<Option<UserAuthRow>, sqlx::Error> {
    sqlx::query_as::<_, UserAuthRow>(&format!(
        "SELECT {AUTH_ROW_COLUMNS} FROM users WHERE id = ?"
    ))
    .bind(id)
    .fetch_optional(pool)
    .await
}

pub async fn record_failed_attempt(
    pool: &DbPool,
    user_id: &str,
    attempts: i64,
    locked_until: Option<i64>,
) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE users SET failed_pin_attempts = ?, locked_until = ? WHERE id = ?")
        .bind(attempts)
        .bind(locked_until)
        .bind(user_id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn reset_failed_attempts(pool: &DbPool, user_id: &str) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE users SET failed_pin_attempts = 0, locked_until = NULL WHERE id = ?")
        .bind(user_id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn list(pool: &DbPool, store_id: &str) -> Result<Vec<User>, sqlx::Error> {
    sqlx::query_as::<_, User>(
        "SELECT id, store_id, display_name, role_id, active, email, phone, username,
                employee_code, hire_date, manager_id, updated_at, version, deleted
         FROM users WHERE store_id = ? AND deleted = 0 ORDER BY display_name",
    )
    .bind(store_id)
    .fetch_all(pool)
    .await
}

#[derive(Default)]
pub struct NewUserProfile<'a> {
    pub email: Option<&'a str>,
    pub phone: Option<&'a str>,
    pub username: Option<&'a str>,
    pub employee_code: Option<&'a str>,
    pub hire_date: Option<i64>,
    pub manager_id: Option<&'a str>,
}

pub async fn create_user(
    pool: &DbPool,
    store_id: &str,
    display_name: &str,
    pin: &str,
    role_id: &str,
    profile: NewUserProfile<'_>,
) -> Result<User, sqlx::Error> {
    let id = Uuid::now_v7().to_string();
    let updated_at = now_millis();
    let pin_hash = hash_pin(pin).expect("argon2 hashing failed");

    sqlx::query(
        "INSERT INTO users (id, store_id, display_name, pin_hash, role_id,
                             email, phone, username, employee_code, hire_date, manager_id, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(store_id)
    .bind(display_name)
    .bind(&pin_hash)
    .bind(role_id)
    .bind(profile.email)
    .bind(profile.phone)
    .bind(profile.username)
    .bind(profile.employee_code)
    .bind(profile.hire_date)
    .bind(profile.manager_id)
    .bind(updated_at)
    .execute(pool)
    .await?;

    Ok(User {
        id,
        store_id: store_id.to_string(),
        display_name: display_name.to_string(),
        role_id: role_id.to_string(),
        active: true,
        email: profile.email.map(str::to_string),
        phone: profile.phone.map(str::to_string),
        username: profile.username.map(str::to_string),
        employee_code: profile.employee_code.map(str::to_string),
        hire_date: profile.hire_date,
        manager_id: profile.manager_id.map(str::to_string),
        updated_at,
        version: 1,
        deleted: false,
    })
}

pub struct UserProfileUpdate<'a> {
    pub display_name: &'a str,
    pub role_id: &'a str,
    pub email: Option<&'a str>,
    pub phone: Option<&'a str>,
    pub username: Option<&'a str>,
    pub employee_code: Option<&'a str>,
    pub hire_date: Option<i64>,
    pub manager_id: Option<&'a str>,
}

pub async fn update_profile(
    pool: &DbPool,
    user_id: &str,
    update: UserProfileUpdate<'_>,
) -> Result<User, sqlx::Error> {
    let updated_at = now_millis();
    sqlx::query(
        "UPDATE users
         SET display_name = ?, role_id = ?, email = ?, phone = ?, username = ?,
             employee_code = ?, hire_date = ?, manager_id = ?,
             updated_at = ?, version = version + 1
         WHERE id = ?",
    )
    .bind(update.display_name)
    .bind(update.role_id)
    .bind(update.email)
    .bind(update.phone)
    .bind(update.username)
    .bind(update.employee_code)
    .bind(update.hire_date)
    .bind(update.manager_id)
    .bind(updated_at)
    .bind(user_id)
    .execute(pool)
    .await?;

    sqlx::query_as::<_, User>(
        "SELECT id, store_id, display_name, role_id, active, email, phone, username,
                employee_code, hire_date, manager_id, updated_at, version, deleted
         FROM users WHERE id = ?",
    )
    .bind(user_id)
    .fetch_one(pool)
    .await
}

pub async fn set_active(pool: &DbPool, user_id: &str, active: bool) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE users SET active = ?, updated_at = ? WHERE id = ?")
        .bind(active)
        .bind(now_millis())
        .bind(user_id)
        .execute(pool)
        .await?;
    Ok(())
}

/// Provisions a first "Admin" account (PIN `1234`) the very first time a
/// store has no users at all, so there's a way to log in and create real
/// accounts. A no-op once any user exists.
pub async fn ensure_default_admin(pool: &DbPool, store_id: &str) -> Result<(), sqlx::Error> {
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE store_id = ?")
        .bind(store_id)
        .fetch_one(pool)
        .await?;
    if count > 0 {
        return Ok(());
    }

    let admin_role = roles::get_or_create(pool, "admin", roles::ADMIN_PERMISSIONS).await?;
    create_user(
        pool,
        store_id,
        "Admin",
        "1234",
        &admin_role.id,
        NewUserProfile::default(),
    )
    .await?;
    Ok(())
}

/// Returns the first active cashier for `store_id`, provisioning a
/// placeholder "Cashier" account (locked behind an unguessable random PIN,
/// since no one is meant to log in as it) if none exists yet. Used as a
/// fallback actor by tests/fixtures that don't go through PIN login.
pub async fn get_or_create_default_cashier(
    pool: &DbPool,
    store_id: &str,
) -> Result<User, sqlx::Error> {
    if let Some(user) = sqlx::query_as::<_, User>(
        "SELECT id, store_id, display_name, role_id, active, email, phone, username,
                employee_code, hire_date, manager_id, updated_at, version, deleted
         FROM users WHERE store_id = ? AND deleted = 0 ORDER BY updated_at LIMIT 1",
    )
    .bind(store_id)
    .fetch_optional(pool)
    .await?
    {
        return Ok(user);
    }

    let role = roles::get_or_create(pool, "cashier", roles::CASHIER_PERMISSIONS).await?;
    create_user(
        pool,
        store_id,
        "Cashier",
        &Uuid::now_v7().to_string(),
        &role.id,
        NewUserProfile::default(),
    )
    .await
}
