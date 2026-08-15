use crate::admin_data::{csvgen, error::AdminDataError, export::Manifest, tables};
use crate::db::{self, DbPool};
use serde::Serialize;
use specta::Type;
use sqlx::Connection;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::path::Path;
use zip::ZipArchive;

#[derive(Debug, Clone, Serialize, Type)]
pub struct ImportPreflight {
    pub manifest_app_version: String,
    pub table_row_counts: BTreeMap<String, usize>,
}

/// Parses and validates a candidate import zip against the *current* app's
/// schema (never the zip's own schema — the replacement DB is always built
/// from this app's own migrations, see `replace_database`). Read-only: never
/// touches `pos.db`. Safe to call repeatedly for UI preview purposes.
pub async fn validate_import_zip(
    pool: &DbPool,
    zip_path: &Path,
) -> Result<ImportPreflight, AdminDataError> {
    let file = std::fs::File::open(zip_path)?;
    let mut archive = ZipArchive::new(file)?;

    let manifest: Manifest = {
        let entry = archive
            .by_name("manifest.json")
            .map_err(|_| AdminDataError::Validation("zip is missing manifest.json".into()))?;
        serde_json::from_reader(entry)?
    };

    let mut expected: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for &table in tables::TABLES {
        let cols = csvgen::table_columns(pool, table).await?;
        expected.insert(table.to_string(), cols.into_iter().map(|c| c.name).collect());
    }

    let expected_tables: HashSet<&String> = expected.keys().collect();
    let manifest_tables: HashSet<&String> = manifest.tables.keys().collect();
    let missing: Vec<&&String> = expected_tables.difference(&manifest_tables).collect();
    let unexpected: Vec<&&String> = manifest_tables.difference(&expected_tables).collect();
    if !missing.is_empty() || !unexpected.is_empty() {
        return Err(AdminDataError::Validation(format!(
            "this backup is from an incompatible app version (exported by v{}, current app is v{}). Missing tables: {:?}. Unexpected tables: {:?}.",
            manifest.app_version,
            env!("CARGO_PKG_VERSION"),
            missing,
            unexpected
        )));
    }

    for (table, expected_cols) in &expected {
        let manifest_cols = &manifest.tables[table];
        let expected_set: HashSet<&String> = expected_cols.iter().collect();
        let manifest_set: HashSet<&String> = manifest_cols.iter().collect();
        if expected_set != manifest_set {
            return Err(AdminDataError::Validation(format!(
                "table '{table}' columns don't match this app version's schema (backup has {manifest_cols:?}, current app expects {expected_cols:?})"
            )));
        }
    }

    let mut table_row_counts = BTreeMap::new();
    for &table in tables::TABLES {
        let entry = archive
            .by_name(&format!("{table}.csv"))
            .map_err(|_| AdminDataError::Validation(format!("zip is missing {table}.csv")))?;
        let mut reader = csv::ReaderBuilder::new().has_headers(true).from_reader(entry);
        table_row_counts.insert(table.to_string(), reader.records().count());
    }

    Ok(ImportPreflight {
        manifest_app_version: manifest.app_version,
        table_row_counts,
    })
}

/// Replaces the entire local database with the contents of `zip_path`.
/// Backs up the current `pos.db` first, builds a fresh schema-correct
/// database from this app's own migrations, bulk-inserts the zip's CSV
/// rows, and verifies referential integrity before swapping the file into
/// place. Callers must trigger a full app restart after this returns
/// `Ok(())` — `live_pool` is closed as part of the swap and must not be used
/// again in this process.
pub async fn replace_database(
    live_pool: &DbPool,
    data_dir: &Path,
    db_key: &str,
    zip_path: &Path,
) -> Result<(), AdminDataError> {
    validate_import_zip(live_pool, zip_path).await?;

    let db_path = data_dir.join("pos.db");
    let backups_dir = data_dir.join("backups");
    fs::create_dir_all(&backups_dir)?;
    let ts = chrono::Local::now().format("%Y%m%d-%H%M%S");
    fs::copy(&db_path, backups_dir.join(format!("pos-{ts}.db")))?;
    for suffix in ["-wal", "-shm"] {
        let sidecar = data_dir.join(format!("pos.db{suffix}"));
        if sidecar.exists() {
            fs::copy(&sidecar, backups_dir.join(format!("pos-{ts}.db{suffix}")))?;
        }
    }

    let temp_path = data_dir.join("pos.db.importing");
    cleanup_sqlite_files(&temp_path)?;

    let temp_pool = db::connect(&temp_path, db_key).await?;
    let build_result = build_temp_database(&temp_pool, zip_path).await;
    temp_pool.close().await;

    if let Err(err) = build_result {
        cleanup_sqlite_files(&temp_path)?;
        return Err(err);
    }

    live_pool.close().await;
    cleanup_sqlite_files(&db_path)?;
    fs::rename(&temp_path, &db_path)?;
    cleanup_sqlite_sidecars(&temp_path)?;

    Ok(())
}

fn cleanup_sqlite_files(main_path: &Path) -> Result<(), AdminDataError> {
    if main_path.exists() {
        fs::remove_file(main_path)?;
    }
    cleanup_sqlite_sidecars(main_path)
}

fn cleanup_sqlite_sidecars(main_path: &Path) -> Result<(), AdminDataError> {
    for suffix in ["-wal", "-shm"] {
        let sidecar_name = format!(
            "{}{suffix}",
            main_path.file_name().unwrap_or_default().to_string_lossy()
        );
        let sidecar = main_path.with_file_name(sidecar_name);
        if sidecar.exists() {
            fs::remove_file(sidecar)?;
        }
    }
    Ok(())
}

async fn build_temp_database(temp_pool: &DbPool, zip_path: &Path) -> Result<(), AdminDataError> {
    let file = std::fs::File::open(zip_path)?;
    let mut archive = ZipArchive::new(file)?;

    let mut conn = temp_pool.acquire().await?;
    sqlx::query("PRAGMA foreign_keys = OFF")
        .execute(&mut *conn)
        .await?;

    let mut tx = conn.begin().await?;
    for &table in tables::TABLES {
        insert_table_from_zip(&mut tx, &mut archive, table).await?;
    }

    let violations = sqlx::query("PRAGMA foreign_key_check")
        .fetch_all(&mut *tx)
        .await?;
    if !violations.is_empty() {
        tx.rollback().await?;
        return Err(AdminDataError::Validation(format!(
            "import aborted: {} foreign key violation(s) found in the imported data",
            violations.len()
        )));
    }
    tx.commit().await?;

    sqlx::query("PRAGMA wal_checkpoint(TRUNCATE)")
        .execute(&mut *conn)
        .await?;

    Ok(())
}

async fn insert_table_from_zip(
    tx: &mut sqlx::Transaction<'_, sqlx::Sqlite>,
    archive: &mut ZipArchive<std::fs::File>,
    table: &str,
) -> Result<usize, AdminDataError> {
    let schema_columns = csvgen::table_columns(&mut **tx, table).await?;
    let decl_types: HashMap<String, String> = schema_columns
        .into_iter()
        .map(|c| (c.name, c.decl_type))
        .collect();

    // Read the whole entry into memory before any further `.await` points:
    // `ZipFile` wraps a `dyn Read` internally, which isn't `Send`, and can't
    // be held live across an await inside an async Tauri command.
    let mut csv_bytes = Vec::new();
    {
        let mut entry = archive.by_name(&format!("{table}.csv"))?;
        std::io::Read::read_to_end(&mut entry, &mut csv_bytes)?;
    }
    let mut reader = csv::ReaderBuilder::new()
        .has_headers(true)
        .from_reader(csv_bytes.as_slice());
    let header: Vec<String> = reader.headers()?.iter().map(|h| h.to_string()).collect();

    let column_list = header.join(", ");
    let placeholders = header.iter().map(|_| "?").collect::<Vec<_>>().join(", ");
    let sql = format!("INSERT INTO {table} ({column_list}) VALUES ({placeholders})");

    let mut count = 0usize;
    for record in reader.records() {
        let record = record?;
        let mut query = sqlx::query(&sql);
        for (i, field) in record.iter().enumerate() {
            let decl_type = decl_types.get(&header[i]).map(String::as_str).unwrap_or("");
            query = bind_cell(query, parse_cell(field, decl_type));
        }
        query.execute(&mut **tx).await?;
        count += 1;
    }
    Ok(count)
}

enum CellValue {
    Null,
    Text(String),
    Int(i64),
    Real(f64),
}

/// Mirrors SQLite's own type-affinity rules (substring match on the
/// declared column type) so a value round-trips into the same storage
/// class it was exported from.
fn parse_cell(raw: &str, decl_type: &str) -> CellValue {
    if raw == csvgen::NULL_MARKER {
        return CellValue::Null;
    }
    let ty = decl_type.to_ascii_uppercase();
    if ty.contains("INT") {
        if let Ok(v) = raw.parse::<i64>() {
            return CellValue::Int(v);
        }
    } else if ty.contains("REAL") || ty.contains("FLOA") || ty.contains("DOUB") {
        if let Ok(v) = raw.parse::<f64>() {
            return CellValue::Real(v);
        }
    }
    CellValue::Text(raw.to_string())
}

fn bind_cell<'q>(
    query: sqlx::query::Query<'q, sqlx::Sqlite, sqlx::sqlite::SqliteArguments<'q>>,
    value: CellValue,
) -> sqlx::query::Query<'q, sqlx::Sqlite, sqlx::sqlite::SqliteArguments<'q>> {
    match value {
        CellValue::Null => query.bind(Option::<String>::None),
        CellValue::Text(s) => query.bind(s),
        CellValue::Int(i) => query.bind(i),
        CellValue::Real(f) => query.bind(f),
    }
}
