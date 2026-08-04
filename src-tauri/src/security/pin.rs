use argon2::password_hash::{
    rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString,
};
use argon2::Argon2;

/// Hashes a cashier PIN with Argon2id + a random salt.
pub fn hash_pin(pin: &str) -> Result<String, argon2::password_hash::Error> {
    let salt = SaltString::generate(&mut OsRng);
    Ok(Argon2::default()
        .hash_password(pin.as_bytes(), &salt)?
        .to_string())
}

/// Verifies a PIN attempt against a stored Argon2id hash. Never panics on a
/// malformed/mismatched hash — a bad hash is just a failed verification.
pub fn verify_pin(pin: &str, hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(pin.as_bytes(), &parsed)
        .is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashed_pin_verifies_against_correct_pin() {
        let hash = hash_pin("1234").unwrap();
        assert!(verify_pin("1234", &hash));
    }

    #[test]
    fn hashed_pin_rejects_wrong_pin() {
        let hash = hash_pin("1234").unwrap();
        assert!(!verify_pin("0000", &hash));
    }

    #[test]
    fn malformed_hash_fails_closed() {
        assert!(!verify_pin("1234", "not-a-real-hash"));
    }
}
