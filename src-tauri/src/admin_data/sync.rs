use crate::admin_data::{config::SupabaseConfig, csvgen, error::AdminDataError, tables};
use crate::db::DbPool;
use futures_util::SinkExt;
use serde::Serialize;
use specta::Type;
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Type)]
pub struct SyncSummary {
    pub table_count: usize,
    pub rows_pushed: BTreeMap<String, usize>,
}

/// One-way, on-demand snapshot push: local SQLite -> Supabase Postgres.
/// Drops and recreates each mirrored table inside a single transaction
/// (all-or-nothing), then bulk-loads rows via `COPY`. The Postgres mirror
/// intentionally has no foreign keys — it's a reporting snapshot, not a
/// live transactional replica, which avoids needing strict insert
/// ordering/deferred constraints here.
pub async fn push_to_supabase(
    pool: &DbPool,
    cfg: &SupabaseConfig,
) -> Result<SyncSummary, AdminDataError> {
    let mut pg_client = connect_postgres(&cfg.connection_string).await?;
    let pg_tx = pg_client.transaction().await?;

    let mut rows_pushed = BTreeMap::new();

    for &table in tables::TABLES {
        let columns = csvgen::table_columns(pool, table).await?;
        let ddl = build_create_table_ddl(table, &columns);

        pg_tx
            .batch_execute(&format!("DROP TABLE IF EXISTS \"{table}\" CASCADE; {ddl}"))
            .await?;

        let mut csv_bytes: Vec<u8> = Vec::new();
        let (_columns, row_count) = csvgen::write_table_csv(pool, table, &mut csv_bytes).await?;
        rows_pushed.insert(table.to_string(), row_count);

        let column_list = columns
            .iter()
            .map(|c| format!("\"{}\"", c.name))
            .collect::<Vec<_>>()
            .join(", ");
        let copy_sql = format!(
            "COPY \"{table}\" ({column_list}) FROM STDIN WITH (FORMAT csv, HEADER true, NULL '{}')",
            csvgen::NULL_MARKER
        );

        let sink = pg_tx.copy_in(&copy_sql).await?;
        futures_util::pin_mut!(sink);
        sink.send(bytes::Bytes::from(csv_bytes)).await?;
        sink.close().await?;
    }

    pg_tx.commit().await?;

    Ok(SyncSummary {
        table_count: tables::TABLES.len(),
        rows_pushed,
    })
}

/// Maps SQLite's declared column types (only `TEXT`/`INTEGER` appear across
/// this app's migrations) to Postgres equivalents. Falls back to `TEXT` for
/// anything unrecognized rather than failing the whole sync.
fn build_create_table_ddl(table: &str, columns: &[csvgen::ColumnDef]) -> String {
    let column_defs = columns
        .iter()
        .map(|c| {
            let pg_type = match c.decl_type.to_ascii_uppercase().as_str() {
                t if t.contains("INT") => "BIGINT",
                t if t.contains("REAL") || t.contains("FLOA") || t.contains("DOUB") => {
                    "DOUBLE PRECISION"
                }
                _ => "TEXT",
            };
            format!("\"{}\" {}", c.name, pg_type)
        })
        .collect::<Vec<_>>()
        .join(", ");
    format!("CREATE TABLE \"{table}\" ({column_defs});")
}

/// Supabase's direct Postgres endpoint requires TLS.
async fn connect_postgres(connection_string: &str) -> Result<tokio_postgres::Client, AdminDataError> {
    let mut roots = rustls::RootCertStore::empty();
    roots.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
    let tls_config = rustls::ClientConfig::builder()
        .with_root_certificates(roots)
        .with_no_client_auth();
    let tls = tokio_postgres_rustls::MakeRustlsConnect::new(tls_config);

    let (client, connection) = tokio_postgres::connect(connection_string, tls).await?;

    tokio::spawn(async move {
        if let Err(e) = connection.await {
            tracing::error!("supabase sync connection error: {e}");
        }
    });

    Ok(client)
}
