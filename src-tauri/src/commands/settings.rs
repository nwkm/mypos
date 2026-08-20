use crate::db::models::StoreSetting;
use crate::db::repositories::settings;
use crate::session::{require_permission, require_session};
use crate::AppState;
use tauri::State;

const CONFIG_MANAGE: &str = "config.manage";

/// Validates a candidate value for a setting key before it's persisted.
/// Only `terminal.tax_rate_pct` has constraints today; every other key is a
/// free-form toggle string.
fn validate_setting(key: &str, value: &str) -> Result<(), String> {
    if key != settings::TAX_RATE_PCT_KEY {
        return Ok(());
    }
    let pct: f64 = value
        .parse()
        .map_err(|_| "tax rate must be a number".to_string())?;
    if !(0.0..=100.0).contains(&pct) {
        return Err("tax rate must be between 0 and 100".to_string());
    }
    Ok(())
}

/// Every role needs to know which fields/columns are hidden, not just
/// admins — reading config is open to any logged-in session.
#[tauri::command]
#[specta::specta]
pub async fn list_store_settings(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<Vec<StoreSetting>, String> {
    require_session(&state)?;
    settings::list(&state.db, &store_id)
        .await
        .map_err(|e| e.to_string())
}

/// Changes a single store-wide config toggle. Admin-only (`config.manage`).
#[tauri::command]
#[specta::specta]
pub async fn update_store_setting(
    state: State<'_, AppState>,
    store_id: String,
    key: String,
    value: String,
) -> Result<(), String> {
    require_permission(&state, CONFIG_MANAGE)?;
    validate_setting(&key, &value)?;
    settings::set(&state.db, &store_id, &key, &value)
        .await
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_any_value_for_unrelated_keys() {
        assert!(validate_setting("terminal.show_card_payment", "not a number").is_ok());
    }

    #[test]
    fn accepts_tax_rate_within_0_to_100() {
        assert!(validate_setting(settings::TAX_RATE_PCT_KEY, "0").is_ok());
        assert!(validate_setting(settings::TAX_RATE_PCT_KEY, "8.25").is_ok());
        assert!(validate_setting(settings::TAX_RATE_PCT_KEY, "100").is_ok());
    }

    #[test]
    fn rejects_tax_rate_outside_0_to_100() {
        assert!(validate_setting(settings::TAX_RATE_PCT_KEY, "100.01").is_err());
        assert!(validate_setting(settings::TAX_RATE_PCT_KEY, "-0.01").is_err());
    }

    #[test]
    fn rejects_non_numeric_tax_rate() {
        assert!(validate_setting(settings::TAX_RATE_PCT_KEY, "abc").is_err());
        assert!(validate_setting(settings::TAX_RATE_PCT_KEY, "").is_err());
    }
}
