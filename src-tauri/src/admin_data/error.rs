use thiserror::Error;

#[derive(Debug, Error)]
pub enum AdminDataError {
    #[error("database error: {0}")]
    Db(#[from] sqlx::Error),
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("zip error: {0}")]
    Zip(#[from] zip::result::ZipError),
    #[error("csv error: {0}")]
    Csv(#[from] csv::Error),
    #[error("json error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("postgres error: {0}")]
    Postgres(#[from] tokio_postgres::Error),
    #[error("toml error: {0}")]
    Toml(#[from] toml::de::Error),
    #[error("unsupported column type: {0}")]
    UnsupportedColumnType(String),
    #[error("import validation failed: {0}")]
    Validation(String),
    #[error("SUPABASE_CONFIG_MISSING: expected file at {0}")]
    ConfigMissing(String),
    #[error("SUPABASE_CONFIG_INVALID: {0}")]
    ConfigInvalid(String),
    #[error("confirmation phrase did not match")]
    ConfirmationMismatch,
}

impl From<AdminDataError> for String {
    fn from(err: AdminDataError) -> Self {
        err.to_string()
    }
}
