use crate::db::models::{Role, User};
use crate::AppState;
use tauri::State;

/// The signed-in cashier/manager for this terminal. Desktop POS terminals
/// are single-session: one register, one person actively ringing sales at a
/// time. Held in memory only — logging out (or quitting the app) clears it.
#[derive(Debug, Clone)]
pub struct Session {
    pub store_id: String,
    pub terminal_id: String,
    pub user: User,
    pub role: Role,
}

impl Session {
    pub fn has_permission(&self, permission: &str) -> bool {
        self.role.permissions.iter().any(|p| p == permission)
    }
}

/// Reads the current session and confirms it has `permission`, in one step.
/// Every gated command should go through this rather than trusting
/// client-supplied actor/store ids — the session is the source of truth.
pub fn require_permission(
    state: &State<'_, AppState>,
    permission: &str,
) -> Result<Session, String> {
    let session = state
        .session
        .lock()
        .expect("session mutex poisoned")
        .clone()
        .ok_or_else(|| "not logged in".to_string())?;

    if !session.has_permission(permission) {
        return Err(format!(
            "'{}' does not have the '{permission}' permission",
            session.role.name
        ));
    }

    Ok(session)
}

/// Reads the current session without a permission check — for actions any
/// logged-in user may take (e.g. ringing a sale, viewing the catalog).
pub fn require_session(state: &State<'_, AppState>) -> Result<Session, String> {
    state
        .session
        .lock()
        .expect("session mutex poisoned")
        .clone()
        .ok_or_else(|| "not logged in".to_string())
}
