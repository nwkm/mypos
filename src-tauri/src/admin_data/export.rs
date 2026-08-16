use crate::admin_data::{csvgen, error::AdminDataError, tables};
use crate::db::DbPool;
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::BTreeMap;
use std::io::Write;
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

#[derive(Debug, Serialize, Deserialize)]
pub struct Manifest {
    pub app_version: String,
    pub exported_at: String,
    /// table name -> ordered column names, used by import to validate the
    /// zip's shape matches what the current app schema expects.
    pub tables: BTreeMap<String, Vec<String>>,
}

#[derive(Debug, Clone, Copy, Serialize, Type)]
pub struct ExportSummary {
    pub table_count: usize,
    pub total_rows: usize,
}

/// Returns the suggested filename for a fresh export, e.g.
/// `20260815-143022-Main Store.zip`.
pub fn suggested_filename(store_name: &str) -> String {
    format!(
        "{}-{}.zip",
        chrono::Local::now().format("%Y%m%d-%H%M%S"),
        sanitize_for_filename(store_name)
    )
}

/// Strips characters that are illegal in filenames on Windows/macOS/Linux
/// (path separators and Windows-reserved characters) so the store name can
/// be dropped straight into an export filename.
fn sanitize_for_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '-',
            c => c,
        })
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        "store".to_string()
    } else {
        trimmed.to_string()
    }
}

/// Dumps every table in `tables::TABLES` to a `{table}.csv` entry inside a
/// zip archive at `dest_path`, plus a `manifest.json` entry recording the
/// app version and each table's column list (used by import for validation).
pub async fn dump_all_tables_to_zip(
    pool: &DbPool,
    dest_path: &Path,
) -> Result<ExportSummary, AdminDataError> {
    let file = std::fs::File::create(dest_path)?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    let mut manifest_tables = BTreeMap::new();
    let mut total_rows = 0usize;

    for &table in tables::TABLES {
        zip.start_file(format!("{table}.csv"), options)?;
        let (columns, row_count) = csvgen::write_table_csv(pool, table, &mut zip).await?;
        manifest_tables.insert(table.to_string(), columns);
        total_rows += row_count;
    }

    let manifest = Manifest {
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        exported_at: chrono::Local::now().to_rfc3339(),
        tables: manifest_tables,
    };
    zip.start_file("manifest.json", options)?;
    zip.write_all(serde_json::to_string_pretty(&manifest)?.as_bytes())?;
    zip.finish()?;

    Ok(ExportSummary {
        table_count: tables::TABLES.len(),
        total_rows,
    })
}
