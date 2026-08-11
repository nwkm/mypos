use pos_lib::db::repositories::users::NewUserProfile;
use pos_lib::db::repositories::{roles, stores, users};
use pos_lib::db::{self, DbPool};
use pos_lib::services::auth_service::{self, AuthError};

async fn test_db() -> (DbPool, tempfile::TempDir) {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("test.db");
    let pool = db::connect(&path, "test-key").await.expect("connect");
    (pool, dir)
}

#[tokio::test]
async fn logs_in_with_correct_pin() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");
    let role = roles::get_or_create(&pool, "cashier", roles::CASHIER_PERMISSIONS)
        .await
        .expect("role");
    let user = users::create_user(
        &pool,
        &store.id,
        "Alice",
        "4242",
        &role.id,
        NewUserProfile {
            email: None,
            phone: None,
            username: None,
            employee_code: None,
            hire_date: None,
            manager_id: None,
        },
    )
    .await
    .expect("user");

    let authed = auth_service::login(&pool, &user.id, "4242")
        .await
        .expect("login");
    assert_eq!(authed.user.id, user.id);
    assert_eq!(authed.role.name, "cashier");
    assert!(authed.role.permissions.contains(&"sale.create".to_string()));
}

#[tokio::test]
async fn rejects_wrong_pin() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");
    let role = roles::get_or_create(&pool, "cashier", roles::CASHIER_PERMISSIONS)
        .await
        .expect("role");
    let user = users::create_user(
        &pool,
        &store.id,
        "Alice",
        "4242",
        &role.id,
        NewUserProfile {
            email: None,
            phone: None,
            username: None,
            employee_code: None,
            hire_date: None,
            manager_id: None,
        },
    )
    .await
    .expect("user");

    let err = auth_service::login(&pool, &user.id, "0000")
        .await
        .expect_err("should reject wrong pin");
    assert!(matches!(err, AuthError::InvalidPin));
}

#[tokio::test]
async fn locks_out_after_repeated_failures() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");
    let role = roles::get_or_create(&pool, "cashier", roles::CASHIER_PERMISSIONS)
        .await
        .expect("role");
    let user = users::create_user(
        &pool,
        &store.id,
        "Alice",
        "4242",
        &role.id,
        NewUserProfile {
            email: None,
            phone: None,
            username: None,
            employee_code: None,
            hire_date: None,
            manager_id: None,
        },
    )
    .await
    .expect("user");

    for _ in 0..4 {
        let err = auth_service::login(&pool, &user.id, "0000")
            .await
            .unwrap_err();
        assert!(matches!(err, AuthError::InvalidPin));
    }

    // 5th failure trips the lockout
    let err = auth_service::login(&pool, &user.id, "0000")
        .await
        .expect_err("should lock");
    assert!(matches!(err, AuthError::Locked));

    // even the correct PIN is rejected while locked
    let err = auth_service::login(&pool, &user.id, "4242")
        .await
        .expect_err("should still be locked");
    assert!(matches!(err, AuthError::Locked));
}

#[tokio::test]
async fn successful_login_resets_failed_attempts() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");
    let role = roles::get_or_create(&pool, "cashier", roles::CASHIER_PERMISSIONS)
        .await
        .expect("role");
    let user = users::create_user(
        &pool,
        &store.id,
        "Alice",
        "4242",
        &role.id,
        NewUserProfile {
            email: None,
            phone: None,
            username: None,
            employee_code: None,
            hire_date: None,
            manager_id: None,
        },
    )
    .await
    .expect("user");

    auth_service::login(&pool, &user.id, "0000")
        .await
        .unwrap_err();
    auth_service::login(&pool, &user.id, "0000")
        .await
        .unwrap_err();
    auth_service::login(&pool, &user.id, "4242")
        .await
        .expect("correct pin succeeds");

    let refreshed = users::find_by_id(&pool, &user.id)
        .await
        .expect("fetch")
        .expect("user exists");
    assert_eq!(refreshed.failed_pin_attempts, 0);
}

#[tokio::test]
async fn ensure_default_admin_only_seeds_once() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");

    users::ensure_default_admin(&pool, &store.id)
        .await
        .expect("seed admin");
    let after_first = users::list(&pool, &store.id).await.expect("list");
    assert_eq!(after_first.len(), 1);
    assert_eq!(after_first[0].display_name, "Admin");

    users::ensure_default_admin(&pool, &store.id)
        .await
        .expect("seed admin again");
    let after_second = users::list(&pool, &store.id).await.expect("list");
    assert_eq!(after_second.len(), 1, "should not create a second admin");

    let authed = auth_service::login(&pool, &after_first[0].id, "1234")
        .await
        .expect("default admin PIN is 1234");
    assert_eq!(authed.role.name, "admin");
}
