use crate::db::models::{Role, User};
use crate::db::repositories::{roles, users};
use crate::db::time::now_millis;
use crate::db::DbPool;
use crate::security::pin::verify_pin;

const MAX_FAILED_ATTEMPTS: i64 = 5;
const LOCKOUT_MS: i64 = 5 * 60 * 1000; // 5 minutes

#[derive(Debug, thiserror::Error)]
pub enum AuthError {
    #[error("incorrect PIN")]
    InvalidPin,
    #[error("account is locked, try again later")]
    Locked,
    #[error("user not found")]
    UserNotFound,
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

#[derive(Debug)]
pub struct AuthenticatedUser {
    pub user: User,
    pub role: Role,
}

/// Verifies a PIN for a specific cashier (the register shows a picker of
/// active users; the cashier taps their name, then enters their PIN — this
/// keeps lockout tracking unambiguous, unlike a bare PIN-only login).
/// Applies a per-user lockout after repeated failures, reset on success.
pub async fn login(
    pool: &DbPool,
    user_id: &str,
    pin: &str,
) -> Result<AuthenticatedUser, AuthError> {
    let candidate = users::find_by_id(pool, user_id)
        .await?
        .filter(|u| u.active && !u.deleted)
        .ok_or(AuthError::UserNotFound)?;

    let now = now_millis();
    if let Some(locked_until) = candidate.locked_until {
        if locked_until > now {
            return Err(AuthError::Locked);
        }
    }

    if verify_pin(pin, &candidate.pin_hash) {
        users::reset_failed_attempts(pool, &candidate.id).await?;
        let role = roles::find_by_id(pool, &candidate.role_id)
            .await?
            .expect("user references a role that must exist");
        return Ok(AuthenticatedUser {
            user: candidate.as_user(),
            role,
        });
    }

    let attempts = candidate.failed_pin_attempts + 1;
    let locked_until = (attempts >= MAX_FAILED_ATTEMPTS).then_some(now + LOCKOUT_MS);
    users::record_failed_attempt(pool, &candidate.id, attempts, locked_until).await?;

    if locked_until.is_some() {
        Err(AuthError::Locked)
    } else {
        Err(AuthError::InvalidPin)
    }
}
