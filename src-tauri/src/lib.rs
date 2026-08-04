pub mod commands;
pub mod db;
pub mod domain;
pub mod security;
pub mod services;
pub mod session;

use db::DbPool;
use session::Session;
use std::sync::Mutex;
use tauri::Manager;
use tauri_specta::{collect_commands, Builder};

pub struct AppState {
    pub db: DbPool,
    pub session: Mutex<Option<Session>>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let specta_builder = Builder::<tauri::Wry>::new().commands(collect_commands![
        commands::system::health_check,
        commands::catalog::get_default_store,
        commands::catalog::list_categories,
        commands::catalog::create_category,
        commands::catalog::list_tax_rates,
        commands::catalog::create_tax_rate,
        commands::catalog::list_products,
        commands::catalog::create_product,
        commands::catalog::create_variant,
        commands::catalog::add_barcode,
        commands::catalog::set_price,
        commands::catalog::search_products,
        commands::catalog::browse_catalog,
        commands::catalog::find_by_barcode,
        commands::checkout::quote_cart,
        commands::checkout::checkout_sale,
        commands::inventory::list_stock_levels,
        commands::inventory::list_stock_movements,
        commands::inventory::receive_stock,
        commands::inventory::adjust_stock,
        commands::auth::ensure_default_admin,
        commands::auth::list_login_candidates,
        commands::auth::login,
        commands::auth::logout,
        commands::auth::current_session,
        commands::auth::list_roles,
        commands::auth::list_users,
        commands::auth::create_user,
        commands::shifts::get_open_shift,
        commands::shifts::open_shift,
        commands::shifts::close_shift,
        commands::shifts::pay_in,
        commands::shifts::pay_out,
    ]);

    #[cfg(debug_assertions)]
    specta_builder
        .export(
            specta_typescript::Typescript::default()
                .header("// @ts-nocheck\n")
                .bigint(specta_typescript::BigIntExportBehavior::Number),
            "../src/lib/ipc/bindings.ts",
        )
        .expect("failed to export typescript bindings");

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(specta_builder.invoke_handler())
        .setup(move |app| {
            specta_builder.mount_events(app);

            let handle = app.handle().clone();
            tauri::async_runtime::block_on(async move {
                let data_dir = handle
                    .path()
                    .app_data_dir()
                    .expect("failed to resolve app data dir");
                std::fs::create_dir_all(&data_dir).expect("failed to create app data dir");
                let db_path = data_dir.join("pos.db");

                let key = security::db_key::get_or_create_db_key(&data_dir)
                    .expect("failed to obtain database encryption key");

                let pool = db::connect(&db_path, &key)
                    .await
                    .expect("failed to open database");

                handle.manage(AppState {
                    db: pool,
                    session: Mutex::new(None),
                });
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
