# Data Backup, Restore & Supabase Sync Architecture

This document describes the technical design behind the admin Configuration
page's three data-management actions: full CSV/zip export, destructive
zip-based database restore, and one-way snapshot sync to an external
Supabase Postgres database.

## Overview

Before this feature there was no way to back up or migrate the store's data
short of copying the raw (SQLCipher-encrypted) `pos.db` file by hand, and no
way to mirror it into an external, queryable database. This feature adds:

1. **Export**: every table dumped to CSV, zipped into a single
   `YYYYMMDD-HHMMSS-global.zip`.
2. **Import**: a destructive, confirmation-gated restore that rebuilds the
   database from a zip of that same shape.
3. **Sync**: an on-demand, one-way push of the full local snapshot into a
   Supabase Postgres database over a direct `postgres://` connection.

All backend logic lives in the new `src-tauri/src/admin_data/` module;
Tauri commands live in `src-tauri/src/commands/admin_data.rs`.

## Permission Model

A new permission, `data.admin`, gates all three commands
(`src-tauri/src/db/repositories/roles.rs`), added to `ADMIN_PERMISSIONS`
only. It's deliberately separate from `config.manage` (which gates the
store-wide display toggles on the same page) — full database replacement and
external credential use are materially more sensitive than a display
preference, and should be independently revocable in the future without
having to also change access to the toggle settings.

## Module Layout (`src-tauri/src/admin_data/`)

| File | Responsibility |
|---|---|
| `tables.rs` | The canonical, FK-ordered list of every table included in export/import/sync |
| `csvgen.rs` | Generic SQLite row → CSV serialization/column introspection shared by export and sync |
| `export.rs` | Builds the export zip + `manifest.json` |
| `import.rs` | Validates a candidate zip and performs the destructive replace |
| `sync.rs` | Pushes the local snapshot to Supabase Postgres |
| `config.rs` | Reads `<app_data_dir>/supabase.toml` |
| `error.rs` | `AdminDataError`, mapped to `String` at the command boundary like every other command module |

### Table list and ordering

`tables::TABLES` is an explicit `&[&str]`, not a `sqlite_master` query,
for two reasons: it excludes sqlx's own `_sqlx_migrations` bookkeeping
table, and it fixes a parent-before-child order so import can insert rows
respecting foreign keys. `sales_new` (a migration `0005` rebuild artifact,
renamed back to `sales` by the end of that migration) is intentionally
excluded — it never persists.

### CSV serialization (`csvgen.rs`)

Column list and declared types come from `PRAGMA table_info({table})`
rather than `SELECT *`, so export and import always agree on column order
and can validate types. Row values are read via `Row::try_get_raw` and
matched on SQLite's actual storage class (`TEXT`/`INTEGER`/`REAL`/`NULL`) —
not the column's declared type — since SQLite is dynamically typed per
value.

**NULL handling**: NULL cells are written as the literal marker `\N`
rather than an empty CSV field, so a real empty string can't be confused
with NULL on import. This is also Postgres `COPY`'s conventional NULL
override (`NULL '\N'`), which is why `sync.rs` can stream the exact same
CSV bytes straight into a `COPY` statement — `csvgen.rs` is shared by both
`export.rs` and `sync.rs` for this reason.

## Export (`export.rs`)

For each table: reads columns via `csvgen::table_columns`, writes a
`{table}.csv` zip entry via `csvgen::write_table_csv`, and records the
table's column list into a `manifest.json` entry alongside `app_version`
(`env!("CARGO_PKG_VERSION")`) and an export timestamp. The manifest is
purely for import-side validation (see below) — it isn't consulted by
export itself.

The suggested filename (`suggested_filename()`) is computed in Rust so the
timestamp format has one source of truth; the frontend just prefills it
into the native save dialog.

## Import (`import.rs`)

### Validation (`validate_import_zip`)

Read-only; never touches `pos.db`. Parses `manifest.json` and compares its
table/column sets against what the *current* app version's schema actually
has (via `csvgen::table_columns` against the live pool) — not against
whatever schema version the export came from. Any mismatch (extra table,
missing table, or a column set that doesn't match exactly) aborts with a
message naming the difference. This is the "pragmatic MVP" boundary: there
is no column-diffing, defaulting, or cross-version schema reconciliation.
Also returns per-table row counts, read directly from each `{table}.csv`
entry, for the frontend's confirmation modal.

### Replace (`replace_database`)

1. Re-runs `validate_import_zip` (never trusts that the frontend already
   validated it).
2. Backs up the current `pos.db` (+ `-wal`/`-shm` sidecars, since WAL mode
   is always on) to `<app_data_dir>/backups/pos-YYYYMMDD-HHMMSS.db`.
3. Builds a **brand-new, empty database** at `pos.db.importing` via the
   existing `db::connect()` helper, using the *existing* `.dbkey` (never
   anything from the import — CSVs carry no encryption material). This runs
   all current migrations fresh, so the resulting schema is always correct
   for the running app version, independent of the export's origin.
4. Acquires a single dedicated `PoolConnection` from the temp pool, sets
   `PRAGMA foreign_keys = OFF` on it, and begins one transaction that
   inserts every table's CSV rows (matching each table's declared column
   type via a substring check mirroring SQLite's own type-affinity rules —
   `INT*` → bind as `i64`, `REAL`/`FLOA`/`DOUB` → bind as `f64`, else bind
   as text; `\N` binds NULL). A single connection is used deliberately:
   `PRAGMA foreign_keys` is per-connection, and sqlx's default pool could
   otherwise route different statements to different physical connections,
   making the pragma inconsistent across the import.
5. Runs `PRAGMA foreign_key_check` inside that same transaction; any
   violation rolls back and aborts, leaving `pos.db` completely untouched.
6. On success, commits, checkpoints the temp DB's WAL
   (`PRAGMA wal_checkpoint(TRUNCATE)`), closes both the temp pool and the
   *live* pool (`state.db`), removes the live DB's `-wal`/`-shm` sidecars,
   and renames `pos.db.importing` → `pos.db`.

### Why a restart, not a live pool swap

`AppState.db` is a plain `DbPool` field, not behind a lock, and dozens of
existing commands read it directly. Rather than refactor every command to
acquire a lock around pool access (risking subtle deadlocks between a
long-lived reader and the writer trying to swap the pool), `replace_database`
closes the live pool as its final step and returns. The Tauri command layer
(`import_all_data`) does **not** restart the process itself — the frontend
must call the separate `relaunch_app` command immediately after a successful
`import_all_data`, which calls `AppHandle::restart()`. This means nothing
needs to coordinate with other in-flight commands: the process fully
restarts and re-runs `db::connect()` against the new file from scratch, the
same as any other app launch. The cost is a visible few-second restart after
import, which is an acceptable (arguably reassuring) trade-off for an
operation this destructive.

### Non-Send `ZipFile` and async boundaries

`ZipFile` wraps a `dyn Read` internally, which isn't `Send`. The per-table
insert function reads a CSV entry's full bytes into a `Vec<u8>` up front (a
purely synchronous step, with the `ZipFile` borrow dropped before it
returns) rather than holding a `csv::Reader<ZipFile<'_>>` open across the
subsequent `.await` points in the insert loop — otherwise the containing
future itself isn't `Send`, which Tauri's async command dispatcher requires.

## Sync (`sync.rs`)

`push_to_supabase` connects via `tokio_postgres` over TLS
(`tokio-postgres-rustls` + `webpki-roots`, since Supabase's endpoints require
TLS) and runs a single Postgres transaction that, per table: `DROP TABLE IF
EXISTS ... CASCADE`, `CREATE TABLE` (DDL generated from
`csvgen::table_columns`'s declared SQLite types — only `TEXT`/`INTEGER`
appear across this app's migrations, mapped to Postgres `TEXT`/`BIGINT`,
with an unrecognized-type fallback to `TEXT`), then a `COPY table (...) FROM
STDIN WITH (FORMAT csv, HEADER true, NULL '\N')` fed the same CSV bytes
`csvgen::write_table_csv` produces for export.

The Postgres mirror **intentionally has no foreign key constraints** — it's
a reporting/backup snapshot, not a live transactional replica, which avoids
needing strict cross-table insert ordering or deferred-constraint handling
inside the sync transaction. The whole push is one transaction, so a
mid-sync failure never leaves the Supabase side half-migrated.

## Supabase Config (`config.rs`)

`SupabaseConfig { connection_string: String }` is loaded from
`<app_data_dir>/supabase.toml`, a single `connection_string = "postgres://..."`
key. The app never writes this file — an admin creates it by hand, since it
holds a live database credential and is deliberately kept out of both the UI
and the SQLite database. Missing/malformed files return distinctly-prefixed
errors (`SUPABASE_CONFIG_MISSING`/`SUPABASE_CONFIG_INVALID`, including the
exact expected path) so the frontend can show an actionable message instead
of a generic failure — see `ConfigurationPage.tsx`'s `handleSync`, which
pattern-matches on these prefixes.

## Frontend

- `ConfigurationPage.tsx`: a "Data Management" `PageCard`, rendered only
  when `session.role.permissions.includes("data.admin")` (the page itself
  stays gated on `config.manage` as before, so a manager with only
  `config.manage` still sees the toggle sections but not this card). Uses
  `@tauri-apps/plugin-dialog`'s `save()`/`open()` to get a destination/source
  path, then hands that path string to the corresponding Tauri command —
  the actual file I/O happens entirely in Rust via `std::fs`, which isn't
  subject to the webview's `fs` capability scoping (only
  `@tauri-apps/plugin-fs`'s JS-side API would be); `tauri-plugin-fs` is not
  used or needed.
- `ImportConfirmDialog.tsx`: shows the preflight's per-table row counts and
  requires the admin to type the store's name (fetched via the existing
  `useDefaultStore()` hook) before enabling the confirm button.
- `hooks.ts`/`api.ts`: plain `useMutation` wrappers, not cached queries —
  these are one-off imperative actions, and import triggers a full app
  restart which naturally discards the query cache anyway.

## Testing Notes

- Export/import round-trips and the FK-violation abort path are best
  exercised manually against a dev build (`pnpm tauri dev`) with seeded
  data — see the guide's troubleshooting section for the manual backup
  rollback procedure.
- Supabase sync depends on a real network connection and TLS handshake
  against Supabase's endpoint, which isn't exercised by the Rust unit test
  suite; verify it against an actual Supabase project before relying on it
  in production.
