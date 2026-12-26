# Build and Run the Bundled App on Windows 11

Build the installer on a Windows 11 x64 PC, then run the app on that same PC.

> These steps have not yet been run on Windows.

## 1. Install the tools

In PowerShell:

```powershell
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Rustlang.Rustup -e
winget install --id StrawberryPerl.StrawberryPerl -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

Open a new PowerShell window, then run:

```powershell
rustup default stable-msvc
npm install -g pnpm@11.6.0
```

If PowerShell blocks `pnpm` as a script, run
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## 2. Get the code and apply the Windows fix

```powershell
git config --global core.autocrlf false
cd $HOME
git clone https://github.com/nwkm/mypos.git pos
cd pos
```

The first line stops Git converting line endings, which would change the
database migration checksums.

Add this to `src-tauri\Cargo.toml`, just above `[dev-dependencies]`:

```toml
[target.'cfg(windows)'.dependencies]
libsqlite3-sys = { version = "0.30", features = ["bundled-sqlcipher-vendored-openssl"] }
```

Without it, the build stops with `Missing environment variable OPENSSL_DIR`.
It compiles OpenSSL into the app.

```powershell
pnpm install --frozen-lockfile
```

## 3. Build the bundle

```powershell
pnpm tauri build --bundles nsis
```

The first build takes several minutes. It produces:

| File | Path |
|---|---|
| App | `src-tauri\target\release\pos.exe` |
| Installer | `src-tauri\target\release\bundle\nsis\POS_0.1.0_x64-setup.exe` |

## 4. Run the app

Install it, then open **POS** from the Start menu:

```powershell
.\src-tauri\target\release\bundle\nsis\POS_0.1.0_x64-setup.exe
```

Or skip installing and run the built app directly:

```powershell
.\src-tauri\target\release\pos.exe
```

Sign in as `Admin` with PIN `1234`.

### Optional sample data

Close the app first. This command **deletes the existing database** and fills
a new one with sample products and sales:

```powershell
cargo run --manifest-path src-tauri\Cargo.toml --bin seed "$env:APPDATA\app.pos.desktop\pos.db"
```

The installed app, `pos.exe` and `pnpm tauri dev` all share the data in
`%APPDATA%\app.pos.desktop`.

## 5. Back up and restore the database

The database is an encrypted SQLite file in `%APPDATA%\app.pos.desktop`:

| Item | What it is |
|---|---|
| `pos.db`, `pos.db-wal`, `pos.db-shm` | The database. The `-wal` and `-shm` files may be absent |
| `.dbkey` | The encryption key. Without it the database cannot be opened |
| `product_images`, `store_logo` | Uploaded pictures |
| `backups` | Copies the app makes before an in-app import |
| `neon.toml` | Neon connection string, if you set one up. Contains a password |

### Back up the whole folder

Close the app (and `pnpm tauri dev`) first, so the files are not changing.

```powershell
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
Copy-Item "$env:APPDATA\app.pos.desktop" "$HOME\pos-backups\$stamp" -Recurse
```

Keep a copy on another drive. The backup includes the key, so anyone who has
it can read the data.

### Restore the whole folder

Close the app. Replace `YYYYMMDD-HHMMSS` with the backup you want. The current
data is renamed, not deleted:

```powershell
$backup = "$HOME\pos-backups\YYYYMMDD-HHMMSS"
if (Test-Path $backup) {
  if (Test-Path "$env:APPDATA\app.pos.desktop") {
    Rename-Item "$env:APPDATA\app.pos.desktop" "app.pos.desktop.old-$(Get-Date -Format yyyyMMdd-HHmmss)"
  }
  Copy-Item $backup "$env:APPDATA\app.pos.desktop" -Recurse
} else {
  Write-Error "Backup not found: $backup"
}
```

Start the app and check recent sales and stock.

### Export and import inside the app

An Admin can use **Export All Data** and **Import (Replace Data)** on the
Configuration page. The export is a zip of CSV files. It does not replace the
folder backup, and an import is refused if its tables or columns differ from
the app's. See the [backup guide](data-backup-sync-guide.md).

To undo an import, close the app. In the data folder, move `pos.db`,
`pos.db-wal` and `pos.db-shm` elsewhere. Then copy the matching files from
`backups` into the data folder, renaming `pos-<timestamp>.db` to `pos.db` (and
`.db-wal`, `.db-shm` the same way).

## 6. Update the app and database

The database is upgraded by the app itself: on launch it runs any new files
from `src-tauri/migrations`. Your data is kept.

1. Close the app and back up the data folder (section 5).
2. Get the new code. `git stash` sets aside your `Cargo.toml` change and
   `git stash pop` puts it back (skip both if you have committed that change):

   ```powershell
   cd $HOME\pos
   git stash
   git pull
   git stash pop
   pnpm install --frozen-lockfile
   ```

3. Rebuild. The `cargo clean` line makes sure new migration files are compiled
   in:

   ```powershell
   cargo clean --manifest-path src-tauri\Cargo.toml -p pos
   pnpm tauri build --bundles nsis
   ```

4. Run the new installer over the old version, then start the app.

To go back to an older version, install the old build **and** restore the data
folder you backed up before updating. An older app will not open a database
that a newer one has upgraded.

### Changing the database schema yourself

Add a new file with the next number, such as
`src-tauri/migrations/0007_<name>.sql`. Never edit a migration that has already
run on a database: the app will refuse to open it. Try the change on a copy of
your data first, then rebuild as in step 3.

## If something fails

| Symptom | Fix |
|---|---|
| `migration ... was previously applied but has been modified` | Undo edits to old migration files and check the line-ending setting in step 2 |
| `migration ... was previously applied but is missing` | The app is older than the database. Install the newer build or restore the matching backup |
| `link.exe` not found | Check the C++ Build Tools installed, then open a new window |
| OpenSSL build fails at `perl` | Run `where.exe perl`; Strawberry Perl must come first. Use PowerShell, not Git Bash |
| `Missing environment variable OPENSSL_DIR` | Check the `Cargo.toml` addition in step 2 |
| App closes on launch | Run `pnpm tauri dev` to see the error |
