use crate::db::models::{Role, User};
use crate::db::repositories::{roles, terminals, users};
use crate::services::auth_service;
use crate::session::{self, require_permission, Session};
use crate::AppState;
use tauri::State;

const MANAGE_USERS: &str = "users.manage";

#[derive(Debug, Clone, serde::Serialize, specta::Type)]
pub struct SessionInfo {
    pub user: User,
    pub role: Role,
    pub store_id: String,
    pub terminal_id: String,
}

impl From<Session> for SessionInfo {
    fn from(s: Session) -> Self {
        SessionInfo {
            user: s.user,
            role: s.role,
            store_id: s.store_id,
            terminal_id: s.terminal_id,
        }
    }
}

/// Seeds a first "Admin" account (PIN `1234`) the very first time a store
/// has no users, so there's a way to log in on a fresh install.
#[tauri::command]
#[specta::specta]
pub async fn ensure_default_admin(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<(), String> {
    users::ensure_default_admin(&state.db, &store_id)
        .await
        .map_err(|e| e.to_string())
}

/// Active users a login screen can offer as a name/tile picker (no PIN
/// hashes or other sensitive fields — `User` never carries those).
#[tauri::command]
#[specta::specta]
pub async fn list_login_candidates(
    state: State<'_, AppState>,
    store_id: String,
) -> Result<Vec<User>, String> {
    let all = users::list(&state.db, &store_id)
        .await
        .map_err(|e| e.to_string())?;
    Ok(all.into_iter().filter(|u| u.active).collect())
}

#[tauri::command]
#[specta::specta]
pub async fn login(
    state: State<'_, AppState>,
    user_id: String,
    pin: String,
) -> Result<SessionInfo, String> {
    let authed = auth_service::login(&state.db, &user_id, &pin)
        .await
        .map_err(|e| e.to_string())?;

    let terminal = terminals::get_or_create_default(&state.db, &authed.user.store_id)
        .await
        .map_err(|e| e.to_string())?;

    let session = Session {
        store_id: authed.user.store_id.clone(),
        terminal_id: terminal.id,
        user: authed.user,
        role: authed.role,
    };

    *state.session.lock().expect("session mutex poisoned") = Some(session.clone());

    Ok(session.into())
}

#[tauri::command]
#[specta::specta]
pub async fn logout(state: State<'_, AppState>) -> Result<(), String> {
    *state.session.lock().expect("session mutex poisoned") = None;
    Ok(())
}

#[tauri::command]
#[specta::specta]
pub async fn current_session(state: State<'_, AppState>) -> Result<Option<SessionInfo>, String> {
    Ok(session::require_session(&state).ok().map(Into::into))
}

/// The roles a user-management screen can offer when creating an account.
#[tauri::command]
#[specta::specta]
pub async fn list_roles(state: State<'_, AppState>) -> Result<Vec<Role>, String> {
    require_permission(&state, MANAGE_USERS)?;
    roles::list(&state.db).await.map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn list_users(state: State<'_, AppState>) -> Result<Vec<User>, String> {
    let session = require_permission(&state, MANAGE_USERS)?;
    users::list(&state.db, &session.store_id)
        .await
        .map_err(|e| e.to_string())
}

/// Provisions a new login-able account. Admin-only (`users.manage`).
#[allow(clippy::too_many_arguments)]
#[tauri::command]
#[specta::specta]
pub async fn create_user(
    state: State<'_, AppState>,
    display_name: String,
    pin: String,
    role_id: String,
    email: Option<String>,
    phone: Option<String>,
    username: Option<String>,
    employee_code: Option<String>,
    hire_date: Option<i64>,
    manager_id: Option<String>,
) -> Result<User, String> {
    let session = require_permission(&state, MANAGE_USERS)?;
    users::create_user(
        &state.db,
        &session.store_id,
        &display_name,
        &pin,
        &role_id,
        users::NewUserProfile {
            email: email.as_deref(),
            phone: phone.as_deref(),
            username: username.as_deref(),
            employee_code: employee_code.as_deref(),
            hire_date,
            manager_id: manager_id.as_deref(),
        },
    )
    .await
    .map_err(|e| e.to_string())
}

/// Updates an existing account's profile (not its PIN). Admin-only (`users.manage`).
#[allow(clippy::too_many_arguments)]
#[tauri::command]
#[specta::specta]
pub async fn update_user(
    state: State<'_, AppState>,
    user_id: String,
    display_name: String,
    role_id: String,
    email: Option<String>,
    phone: Option<String>,
    username: Option<String>,
    employee_code: Option<String>,
    hire_date: Option<i64>,
    manager_id: Option<String>,
) -> Result<User, String> {
    require_permission(&state, MANAGE_USERS)?;
    users::update_profile(
        &state.db,
        &user_id,
        users::UserProfileUpdate {
            display_name: &display_name,
            role_id: &role_id,
            email: email.as_deref(),
            phone: phone.as_deref(),
            username: username.as_deref(),
            employee_code: employee_code.as_deref(),
            hire_date,
            manager_id: manager_id.as_deref(),
        },
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn set_user_active(
    state: State<'_, AppState>,
    user_id: String,
    active: bool,
) -> Result<(), String> {
    require_permission(&state, MANAGE_USERS)?;
    users::set_active(&state.db, &user_id, active)
        .await
        .map_err(|e| e.to_string())
}
