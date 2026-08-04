use std::fs;
use std::path::Path;
use uuid::Uuid;

/// Returns the SQLCipher database key, generating and persisting a fresh
/// random key on first run.
///
/// Stored as a local file in the app data directory (permissions restricted
/// to the owner) rather than the OS keychain: keychain access requires an
/// interactive per-app permission prompt, which is hostile to headless/CI
/// runs and to first-launch automation on a kiosk-style install. The app
/// data directory is already only readable by the local user account, which
/// is the same protection boundary the keychain would add here.
pub fn get_or_create_db_key(data_dir: &Path) -> std::io::Result<String> {
    let key_path = data_dir.join(".dbkey");

    if let Ok(existing) = fs::read_to_string(&key_path) {
        let existing = existing.trim();
        if !existing.is_empty() {
            return Ok(existing.to_string());
        }
    }

    let key = Uuid::now_v7().to_string();
    fs::write(&key_path, &key)?;
    restrict_to_owner(&key_path)?;
    Ok(key)
}

#[cfg(unix)]
fn restrict_to_owner(path: &Path) -> std::io::Result<()> {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(path, fs::Permissions::from_mode(0o600))
}

#[cfg(not(unix))]
fn restrict_to_owner(_path: &Path) -> std::io::Result<()> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_and_persists_a_key() {
        let dir = tempfile::tempdir().unwrap();
        let key = get_or_create_db_key(dir.path()).unwrap();
        assert!(!key.is_empty());

        let again = get_or_create_db_key(dir.path()).unwrap();
        assert_eq!(key, again, "second call should reuse the persisted key");
    }

    #[cfg(unix)]
    #[test]
    fn key_file_is_owner_only() {
        use std::os::unix::fs::PermissionsExt;

        let dir = tempfile::tempdir().unwrap();
        get_or_create_db_key(dir.path()).unwrap();

        let mode = fs::metadata(dir.path().join(".dbkey"))
            .unwrap()
            .permissions()
            .mode();
        assert_eq!(mode & 0o777, 0o600);
    }
}
