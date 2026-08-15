# Tauri + React + Typescript

This template should help get you started developing with Tauri, React and Typescript in Vite.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

## Documentation

- [Roles, Permissions & Configuration Guide](docs/rbac-permissions-guide.md)
- [Data Backup, Restore & Supabase Sync Guide](docs/data-backup-sync-guide.md)
- [Barcode Scanner Guide](docs/barcode-scanner-guide.md)
- [Cost Lots (FIFO) User Guide](docs/cost-lots-user-guide.md)
- [Order Status & Down Payments Guide](docs/order-status-and-down-payments-guide.md)
- [Editable Order Lines Guide](docs/editable-order-lines-guide.md)

Each user guide has a matching `*-architecture.md` doc alongside it in
`docs/` with the technical implementation details.

## Configuring Supabase Sync

The Configuration page's **Push to Supabase** button pushes a one-way
snapshot of the local database to an external Supabase Postgres database.
It requires a one-time setup outside the app (the connection string is
never entered into the UI):

1. In the Supabase dashboard, go to **Project Settings → Database →
   Connection string** and copy the **Session pooler** URI (prefer this
   over the direct connection, which is IPv6-only on most projects). Use
   the database password, not an API key.
2. Create a `supabase.toml` file in the app's data directory:

   | OS | Path |
   |---|---|
   | macOS | `~/Library/Application Support/app.pos.desktop/supabase.toml` |
   | Windows | `%APPDATA%\app.pos.desktop\supabase.toml` |
   | Linux | `~/.local/share/app.pos.desktop/supabase.toml` |

   ```toml
   connection_string = "postgresql://postgres.xxxxxxxxxxxx:YOUR-PASSWORD@aws-0-us-east-1.pooler.supabase.com:5432/postgres"
   ```

3. In the app, an Admin account (`data.admin` permission) can now click
   **Push to Supabase** on the Configuration page. Tables are created
   automatically on first push and replaced on every push after.

See the [Data Backup, Restore & Supabase Sync Guide](docs/data-backup-sync-guide.md)
for the full setup walkthrough, export/import instructions, and
troubleshooting.
