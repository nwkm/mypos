# Data Backup, Restore & Supabase Sync Guide

This guide explains the three data-management actions on the admin
**Configuration** page: exporting a full backup, restoring (replacing) the
database from a backup, and pushing a snapshot to an external Supabase
Postgres database.

All three require the `data.admin` permission (Admin role only).

## Export All Data

Click **Export All Data**, then choose where to save the file in the native
save dialog. The suggested filename is prefilled as
`YYYYMMDD-HHMMSS-global.zip`.

The zip contains one CSV per table (`products.csv`, `sales.csv`, ...) plus a
`manifest.json` recording the app version and each table's columns — this is
what a later import checks compatibility against.

Use this for routine backups, or before doing anything risky (an import, a
bulk edit, an app upgrade).

## Import (Replace Data)

**This permanently replaces every table in the current database.** Only
import a zip that was exported from this same version of the app — the
button will refuse a mismatched backup rather than guess at a schema
migration.

1. Click **Import (Replace Data)** and choose a previously exported zip.
2. A confirmation dialog shows how many rows are in each table of that
   backup.
3. Type the store's name exactly to confirm, then click **Replace Data**.
4. The app automatically backs up the *current* database first (to
   `backups/` in the app data directory, see below), then replaces it and
   restarts.

If anything goes wrong before the replacement is committed (a corrupted zip,
a referential-integrity problem in the backup), the import is aborted and
your current data is left untouched.

### Recovering from a bad import

Every import saves a timestamped copy of the database it's about to replace,
at:

```
<app data directory>/backups/pos-YYYYMMDD-HHMMSS.db
```

To roll back, close the app, copy that file (and its `-wal`/`-shm` sidecar
files, if present) over `pos.db` in the app data directory, and relaunch.

## Push to Supabase

One-way, on-demand sync: every table is pushed from the local database to a
Supabase Postgres database, dropping and recreating each table so the
Supabase side always ends up as an exact mirror of the local snapshot at the
time you clicked the button. It's a reporting/backup mirror, not a live
two-way sync — nothing ever flows back from Supabase into the app.

### One-time setup

The Supabase connection is configured on disk, not in the app UI — it's a
live database credential, so it's kept out of both the SQLite database and
the Configuration screen.

**1. Get a connection string from Supabase**

In the Supabase dashboard: **Project Settings → Database → Connection
string**. Prefer the **Session pooler** connection string over the direct
connection — Supabase's direct endpoint is IPv6-only on most projects, and
the pooler works over IPv4, which is the safer default for a desktop app on
an office network.

Copy the URI form, e.g.:

```
postgresql://postgres.xxxxxxxxxxxx:YOUR-PASSWORD@aws-0-us-east-1.pooler.supabase.com:5432/postgres
```

Use the actual database password (**Project Settings → Database → Reset
database password** if you don't have it) — not the anon or service-role API
key. This is a direct Postgres connection, not the REST API.

**2. Create `supabase.toml` in the app's data directory**

The app never writes this file itself. Create it by hand at:

| OS | Path |
|---|---|
| macOS | `~/Library/Application Support/app.pos.desktop/supabase.toml` |
| Windows | `%APPDATA%\app.pos.desktop\supabase.toml` |
| Linux | `~/.local/share/app.pos.desktop/supabase.toml` |

Contents — a single key:

```toml
connection_string = "postgresql://postgres.xxxxxxxxxxxx:YOUR-PASSWORD@aws-0-us-east-1.pooler.supabase.com:5432/postgres"
```

If the password contains special characters (`@`, `:`, `/`, `#`, ...),
URL-encode them, or the connection string won't parse correctly.

**3. Push**

Configuration page → **Push to Supabase**. No setup is needed on the
Supabase side beforehand — tables are created from the local schema on the
first push, and dropped/recreated on every push after that.

### Troubleshooting

| Error | Meaning | Fix |
|---|---|---|
| "Supabase isn't configured..." | `supabase.toml` doesn't exist at the expected path | Create it (see above); the error message includes the exact path it looked for |
| "The Supabase config file is invalid" | `supabase.toml` exists but isn't valid TOML, or is missing `connection_string` | Check the file's syntax and key name |
| Generic connection failure | Usually a bad password, an unreachable host, or using the direct (IPv6) endpoint from an IPv4-only network | Re-copy the connection string from the dashboard; try the Session pooler string instead of the direct connection |

## Permissions

| Action | Permission required |
|---|---|
| Export, Import, Push to Supabase | `data.admin` (Admin only) |

`data.admin` is separate from `config.manage` (the permission that gates the
store-wide display toggles on the same page) — these actions are
destructive-or-sensitive enough to be independently revocable from the
lighter-weight toggle settings.

## Limitations

- Import only accepts a backup exported from the exact same app version —
  there's no cross-version schema reconciliation.
- Supabase sync is one-way (push only) and replaces the entire remote
  snapshot each time; it isn't a live replica and doesn't support editing
  data on the Supabase side and syncing it back.
- No scheduled/automatic sync — every push is a manual, on-demand action.
