use std::time::{SystemTime, UNIX_EPOCH};

/// Current time as Unix milliseconds, used for `updated_at`/`created_at` columns.
pub fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("system clock before Unix epoch")
        .as_millis() as i64
}
