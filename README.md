# Tauri + React + Typescript

This template should help get you started developing with Tauri, React and Typescript in Vite.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

## Documentation

- [Roles, Permissions & Configuration Guide](docs/rbac-permissions-guide.md)
- [Data Backup, Restore & Neon Sync Guide](docs/data-backup-sync-guide.md)
- [Barcode Scanner Guide](docs/barcode-scanner-guide.md)
- [Cost Lots (FIFO) User Guide](docs/cost-lots-user-guide.md)
- [Order Status & Down Payments Guide](docs/order-status-and-down-payments-guide.md)
- [Editable Order Lines Guide](docs/editable-order-lines-guide.md)

Each user guide has a matching `*-architecture.md` doc alongside it in
`docs/` with the technical implementation details.

## Configuring Neon Sync

The Configuration page's **Push to Neon** button pushes a one-way
snapshot of the local database to an external Neon Postgres database.
It requires a one-time setup outside the app (the connection string is
never entered into the UI):

1. In the Neon console, go to the project's **Connect** page and copy the
   pooled connection string (the default `-pooler` host). Use the database
   password from that connection string, not an API key.
2. Create a `neon.toml` file in the app's data directory:

   | OS | Path |
   |---|---|
   | macOS | `~/Library/Application Support/app.pos.desktop/neon.toml` |
   | Windows | `%APPDATA%\app.pos.desktop\neon.toml` |
   | Linux | `~/.local/share/app.pos.desktop/neon.toml` |

   ```toml
   connection_string = "postgresql://neondb_owner:YOUR-PASSWORD@ep-xxxxxxxx-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require"
   ```

3. In the app, an Admin account (`data.admin` permission) can now click
   **Push to Neon** on the Configuration page. Tables are created
   automatically on first push and replaced on every push after.

See the [Data Backup, Restore & Neon Sync Guide](docs/data-backup-sync-guide.md)
for the full setup walkthrough, export/import instructions, and
troubleshooting.
