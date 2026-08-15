use crate::admin_data::error::AdminDataError;
use crate::db::DbPool;
use sqlx::{Executor, Row, Sqlite, TypeInfo, ValueRef};
use std::io::Write;

/// NULL cells are written as this marker rather than an empty field, so a
/// real empty string (`""`) can't be confused with NULL on import. This is
/// also Postgres COPY's conventional NULL override (`NULL '\N'`), so
/// `sync.rs` streams these exact same CSV bytes straight into a `COPY`.
pub const NULL_MARKER: &str = "\\N";

pub struct ColumnDef {
    pub name: String,
    pub decl_type: String,
}

/// Column names/declared types for `table`, in schema order, via
/// `PRAGMA table_info`. `table` must come from `tables::TABLES`, never from
/// user input — it's interpolated directly into the pragma statement since
/// SQLite doesn't support binding identifiers as parameters.
pub async fn table_columns<'e, E>(executor: E, table: &str) -> Result<Vec<ColumnDef>, AdminDataError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let rows = sqlx::query(&format!("PRAGMA table_info({table})"))
        .fetch_all(executor)
        .await?;
    Ok(rows
        .into_iter()
        .map(|r| ColumnDef {
            name: r.get::<String, _>("name"),
            decl_type: r.get::<String, _>("type"),
        })
        .collect())
}

/// Writes `table`'s full contents as CSV (header row + data rows) to
/// `writer`. Returns the column names (matching the header) and row count.
pub async fn write_table_csv<W: Write>(
    pool: &DbPool,
    table: &str,
    writer: W,
) -> Result<(Vec<String>, usize), AdminDataError> {
    let columns = table_columns(pool, table).await?;
    let column_names: Vec<String> = columns.iter().map(|c| c.name.clone()).collect();
    let select_list = column_names.join(", ");

    let mut csv_writer = csv::WriterBuilder::new().from_writer(writer);
    csv_writer.write_record(&column_names)?;

    let rows = sqlx::query(&format!("SELECT {select_list} FROM {table}"))
        .fetch_all(pool)
        .await?;

    let mut row_count = 0usize;
    for row in &rows {
        let mut record: Vec<String> = Vec::with_capacity(column_names.len());
        for i in 0..column_names.len() {
            record.push(cell_to_string(row, i)?);
        }
        csv_writer.write_record(&record)?;
        row_count += 1;
    }
    csv_writer.flush()?;

    Ok((column_names, row_count))
}

fn cell_to_string(row: &sqlx::sqlite::SqliteRow, index: usize) -> Result<String, AdminDataError> {
    let raw = row.try_get_raw(index)?;
    if raw.is_null() {
        return Ok(NULL_MARKER.to_string());
    }
    let type_name = raw.type_info().name().to_string();
    match type_name.as_str() {
        "TEXT" => Ok(row.try_get::<String, _>(index)?),
        "INTEGER" => Ok(row.try_get::<i64, _>(index)?.to_string()),
        "REAL" => Ok(row.try_get::<f64, _>(index)?.to_string()),
        "NULL" => Ok(NULL_MARKER.to_string()),
        other => Err(AdminDataError::UnsupportedColumnType(format!(
            "{other} in column index {index} of a row"
        ))),
    }
}
