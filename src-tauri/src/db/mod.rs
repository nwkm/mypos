pub mod models;
pub mod repositories;
pub mod time;

use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::{Pool, Sqlite};
use std::path::Path;
use std::str::FromStr;

pub type DbPool = Pool<Sqlite>;

/// Opens the SQLCipher-encrypted SQLite database at `path`, applying WAL mode
/// and running pending migrations. `key` should come from
/// `security::db_key::get_or_create_db_key`.
pub async fn connect(path: &Path, key: &str) -> Result<DbPool, sqlx::Error> {
    let options = SqliteConnectOptions::from_str(&format!("sqlite://{}", path.display()))?
        .create_if_missing(true)
        .pragma("key", format!("\"{key}\""))
        .journal_mode(sqlx::sqlite::SqliteJournalMode::Wal)
        .synchronous(sqlx::sqlite::SqliteSynchronous::Normal);

    // Migrations run with foreign key enforcement off: sqlx always runs each
    // SQLite migration inside its own transaction, where `PRAGMA
    // foreign_keys` is a documented no-op, so it can't be toggled from
    // within a migration file — a table-rebuild migration (one that drops a
    // table other tables have an enforced FK reference to) needs it disabled
    // at connect time instead. `PRAGMA foreign_key_check` inside the
    // migration itself still verifies referential integrity afterward.
    let migrate_pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options.clone().foreign_keys(false))
        .await?;
    sqlx::migrate!("./migrations").run(&migrate_pool).await?;
    migrate_pool.close().await;

    let pool = SqlitePoolOptions::new()
        .max_connections(8)
        .connect_with(options.foreign_keys(true))
        .await?;

    Ok(pool)
}
