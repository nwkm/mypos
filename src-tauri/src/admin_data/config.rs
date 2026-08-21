use crate::admin_data::error::AdminDataError;
use serde::Deserialize;
use std::path::Path;

#[derive(Debug, Deserialize)]
pub struct NeonConfig {
    pub connection_string: String,
}

/// Loads Neon connection settings from `<app_data_dir>/neon.toml`.
/// This file is never created or written by the app — an admin places it
/// manually (it holds a live Postgres connection string, so it stays out of
/// both the UI and the SQLite database). Missing/malformed files return a
/// distinctly-prefixed error so the frontend can show an actionable message
/// instead of a generic failure.
pub fn load_neon_config(data_dir: &Path) -> Result<NeonConfig, AdminDataError> {
    let path = data_dir.join("neon.toml");
    let contents = std::fs::read_to_string(&path)
        .map_err(|_| AdminDataError::ConfigMissing(path.display().to_string()))?;
    toml::from_str(&contents).map_err(|e| AdminDataError::ConfigInvalid(e.to_string()))
}
