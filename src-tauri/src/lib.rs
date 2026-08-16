pub mod admin_data;
pub mod commands;
pub mod db;
pub mod domain;
pub mod security;
pub mod services;
pub mod session;
pub mod voice;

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
        commands::catalog::update_store,
        commands::catalog::list_categories,
        commands::catalog::create_category,
        commands::catalog::update_category,
        commands::catalog::list_categories_with_counts,
        commands::catalog::list_tax_rates,
        commands::catalog::create_tax_rate,
        commands::catalog::list_products,
        commands::catalog::list_products_admin,
        commands::catalog::create_product,
        commands::catalog::update_product,
        commands::catalog::update_variant,
        commands::catalog::set_product_active,
        commands::catalog::create_variant,
        commands::catalog::add_barcode,
        commands::catalog::set_barcode,
        commands::catalog::set_price,
        commands::catalog::search_products,
        commands::catalog::browse_catalog,
        commands::catalog::find_by_barcode,
        commands::catalog::get_product_edit_detail,
        commands::checkout::quote_cart,
        commands::checkout::checkout_sale,
        commands::inventory::list_stock_levels,
        commands::inventory::inventory_summary,
        commands::inventory::list_stock_movements,
        commands::inventory::list_cost_lots,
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
        commands::auth::update_user,
        commands::auth::set_user_active,
        commands::shifts::get_open_shift,
        commands::shifts::open_shift,
        commands::shifts::close_shift,
        commands::shifts::pay_in,
        commands::shifts::pay_out,
        commands::customers::list_customers,
        commands::customers::get_customer,
        commands::customers::create_customer,
        commands::customers::update_customer,
        commands::customers::delete_customer,
        commands::suppliers::list_suppliers,
        commands::suppliers::create_supplier,
        commands::suppliers::update_supplier,
        commands::suppliers::delete_supplier,
        commands::purchases::list_purchase_orders,
        commands::purchases::get_purchase_order,
        commands::purchases::create_purchase_order,
        commands::purchases::receive_purchase_order,
        commands::orders::list_orders,
        commands::orders::get_order_detail,
        commands::orders::refund_order,
        commands::orders::update_sale_line,
        commands::orders::toggle_order_status,
        commands::orders::add_order_payment,
        commands::orders::update_order_customer,
        commands::orders::update_order_cashier,
        commands::orders::update_order_date,
        commands::orders::update_order_paid,
        commands::reports::sales_report,
        commands::reports::analytics_report,
        commands::media::save_product_image,
        commands::media::save_store_logo,
        commands::media::save_temp_pdf,
        commands::settings::list_store_settings,
        commands::settings::update_store_setting,
        commands::admin_data::suggested_export_filename,
        commands::admin_data::export_all_data,
        commands::admin_data::preview_import_zip,
        commands::admin_data::import_all_data,
        commands::admin_data::relaunch_app,
        commands::admin_data::sync_to_supabase,
        commands::voice::transcribe_voice,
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
        .plugin(tauri_plugin_dialog::init())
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

                db::repositories::roles::seed_defaults(&pool)
                    .await
                    .expect("failed to seed default roles");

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
