# Data Backup, Restore & Neon Sync Guide

This guide explains the three data-management actions on the admin
**Configuration** page: exporting a full backup, restoring (replacing) the
database from a backup, and pushing a snapshot to an external Neon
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

## Push to Neon

One-way, on-demand sync: every table is pushed from the local database to a
Neon Postgres database, dropping and recreating each table so the
Neon side always ends up as an exact mirror of the local snapshot at the
time you clicked the button. It's a reporting/backup mirror, not a live
two-way sync — nothing ever flows back from Neon into the app.

### One-time setup

The Neon connection is configured on disk, not in the app UI — it's a
live database credential, so it's kept out of both the SQLite database and
the Configuration screen.

**1. Get a connection string from Neon**

In the Neon console: open the project, go to the **Connect** page, and
copy the pooled connection string (the host ending in `-pooler`). Neon's
pooled endpoint works well for a desktop app making occasional, short-lived
connections like this one.

Copy the URI form, e.g.:

```
postgresql://neondb_owner:YOUR-PASSWORD@ep-xxxxxxxx-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require
```

Use the actual database password shown in that connection string (reset it
from the Neon console if you don't have it) — this is a direct Postgres
connection, not a REST API.

**2. Create `neon.toml` in the app's data directory**

The app never writes this file itself. Create it by hand at:

| OS | Path |
|---|---|
| macOS | `~/Library/Application Support/app.pos.desktop/neon.toml` |
| Windows | `%APPDATA%\app.pos.desktop\neon.toml` |
| Linux | `~/.local/share/app.pos.desktop/neon.toml` |

Contents — a single key:

```toml
connection_string = "postgresql://neondb_owner:YOUR-PASSWORD@ep-xxxxxxxx-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require"
```

If the password contains special characters (`@`, `:`, `/`, `#`, ...),
URL-encode them, or the connection string won't parse correctly.

**3. Push**

Configuration page → **Push to Neon**. No setup is needed on the
Neon side beforehand — tables are created from the local schema on the
first push, and dropped/recreated on every push after that.

### Troubleshooting

| Error | Meaning | Fix |
|---|---|---|
| "Neon isn't configured..." | `neon.toml` doesn't exist at the expected path | Create it (see above); the error message includes the exact path it looked for |
| "The Neon config file is invalid" | `neon.toml` exists but isn't valid TOML, or is missing `connection_string` | Check the file's syntax and key name |
| Generic connection failure | Usually a bad password, an unreachable host, or a suspended/idle Neon project not yet resumed | Re-copy the connection string from the Neon console; make sure `sslmode=require` is present |

## Permissions

| Action | Permission required |
|---|---|
| Export, Import, Push to Neon | `data.admin` (Admin only) |

`data.admin` is separate from `config.manage` (the permission that gates the
store-wide display toggles on the same page) — these actions are
destructive-or-sensitive enough to be independently revocable from the
lighter-weight toggle settings.

## Limitations

- Import only accepts a backup exported from the exact same app version —
  there's no cross-version schema reconciliation.
- Neon sync is one-way (push only) and replaces the entire remote
  snapshot each time; it isn't a live replica and doesn't support editing
  data on the Neon side and syncing it back.
- No scheduled/automatic sync — every push is a manual, on-demand action.
