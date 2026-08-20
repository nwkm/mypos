use crate::db::models::{
    Barcode, Price, Product, ProductAdminRow, ProductEditDetail, ProductSearchResult,
    ProductVariant,
};
use crate::db::time::now_millis;
use crate::db::DbPool;
use uuid::Uuid;

pub struct NewProduct<'a> {
    pub store_id: &'a str,
    pub category_id: Option<&'a str>,
    pub name: &'a str,
    pub description: Option<&'a str>,
    pub tax_rate_id: Option<&'a str>,
    pub supplier_id: Option<&'a str>,
    pub image_path: Option<&'a str>,
}

pub async fn create_product(pool: &DbPool, new: NewProduct<'_>) -> Result<Product, sqlx::Error> {
    let id = Uuid::now_v7().to_string();
    let updated_at = now_millis();

    sqlx::query(
        "INSERT INTO products (id, store_id, category_id, name, description, tax_rate_id,
                                supplier_id, image_path, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(new.store_id)
    .bind(new.category_id)
    .bind(new.name)
    .bind(new.description)
    .bind(new.tax_rate_id)
    .bind(new.supplier_id)
    .bind(new.image_path)
    .bind(updated_at)
    .execute(pool)
    .await?;

    Ok(Product {
        id,
        store_id: new.store_id.to_string(),
        category_id: new.category_id.map(str::to_string),
        name: new.name.to_string(),
        description: new.description.map(str::to_string),
        tax_rate_id: new.tax_rate_id.map(str::to_string),
        supplier_id: new.supplier_id.map(str::to_string),
        active: true,
        image_path: new.image_path.map(str::to_string),
        updated_at,
        version: 1,
        deleted: false,
    })
}

pub async fn list_products(pool: &DbPool, store_id: &str) -> Result<Vec<Product>, sqlx::Error> {
    sqlx::query_as::<_, Product>(
        "SELECT id, store_id, category_id, name, description, tax_rate_id,
                supplier_id, active, image_path, updated_at, version, deleted
         FROM products WHERE store_id = ? AND deleted = 0 ORDER BY name",
    )
    .bind(store_id)
    .fetch_all(pool)
    .await
}

#[derive(Debug, Default)]
pub struct ProductFilter<'a> {
    pub query: Option<&'a str>,
    pub category_id: Option<&'a str>,
}

/// The row the Products admin table renders: name/sku/category/price/stock/
/// status in one query, filtered by an optional name/sku search and category.
pub async fn list_admin(
    pool: &DbPool,
    store_id: &str,
    filter: ProductFilter<'_>,
) -> Result<Vec<ProductAdminRow>, sqlx::Error> {
    let like = filter.query.map(|q| format!("%{q}%"));

    sqlx::query_as::<_, ProductAdminRow>(
        "SELECT
            p.id AS product_id,
            v.id AS variant_id,
            p.name AS name,
            v.sku AS sku,
            c.name AS category_name,
            (SELECT price_cents FROM prices
             WHERE variant_id = v.id AND store_id = ? AND deleted = 0 AND effective_from <= ?
             ORDER BY effective_from DESC LIMIT 1) AS price_cents,
            COALESCE(sl.qty_on_hand, 0) AS qty_on_hand,
            p.active AS active
         FROM products p
         JOIN product_variants v ON v.product_id = p.id AND v.deleted = 0
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN stock_levels sl ON sl.variant_id = v.id AND sl.store_id = ?
         WHERE p.store_id = ? AND p.deleted = 0
           AND (? IS NULL OR p.category_id = ?)
           AND (? IS NULL OR p.name LIKE ? OR v.sku LIKE ?)
         ORDER BY p.name, v.sku",
    )
    .bind(store_id)
    .bind(now_millis())
    .bind(store_id)
    .bind(store_id)
    .bind(filter.category_id)
    .bind(filter.category_id)
    .bind(&like)
    .bind(&like)
    .bind(&like)
    .fetch_all(pool)
    .await
}

pub struct ProductUpdate<'a> {
    pub category_id: Option<&'a str>,
    pub name: &'a str,
    pub description: Option<&'a str>,
    pub tax_rate_id: Option<&'a str>,
    pub supplier_id: Option<&'a str>,
    pub image_path: Option<&'a str>,
}

pub async fn update_product(
    pool: &DbPool,
    product_id: &str,
    update: ProductUpdate<'_>,
) -> Result<Product, sqlx::Error> {
    sqlx::query(
        "UPDATE products
         SET category_id = ?, name = ?, description = ?, tax_rate_id = ?,
             supplier_id = ?, image_path = ?, updated_at = ?, version = version + 1
         WHERE id = ?",
    )
    .bind(update.category_id)
    .bind(update.name)
    .bind(update.description)
    .bind(update.tax_rate_id)
    .bind(update.supplier_id)
    .bind(update.image_path)
    .bind(now_millis())
    .bind(product_id)
    .execute(pool)
    .await?;

    sqlx::query_as::<_, Product>(
        "SELECT id, store_id, category_id, name, description, tax_rate_id,
                supplier_id, active, image_path, updated_at, version, deleted
         FROM products WHERE id = ?",
    )
    .bind(product_id)
    .fetch_one(pool)
    .await
}

/// Everything the product edit form needs to prefill, joined from the
/// product, its (sole) variant, current price, current stock, and barcode.
pub async fn get_edit_detail(
    pool: &DbPool,
    store_id: &str,
    product_id: &str,
) -> Result<Option<ProductEditDetail>, sqlx::Error> {
    sqlx::query_as::<_, ProductEditDetail>(
        "SELECT
            p.id AS product_id,
            v.id AS variant_id,
            p.name AS name,
            p.description AS description,
            p.category_id AS category_id,
            p.supplier_id AS supplier_id,
            p.tax_rate_id AS tax_rate_id,
            p.image_path AS image_path,
            v.sku AS sku,
            (SELECT code FROM barcodes WHERE variant_id = v.id AND deleted = 0 LIMIT 1) AS barcode,
            v.cost_cents AS cost_cents,
            COALESCE((SELECT price_cents FROM prices
             WHERE variant_id = v.id AND store_id = ? AND deleted = 0 AND effective_from <= ?
             ORDER BY effective_from DESC LIMIT 1), 0) AS price_cents,
            v.low_stock_threshold AS low_stock_threshold,
            COALESCE(sl.qty_on_hand, 0) AS qty_on_hand
         FROM products p
         JOIN product_variants v ON v.product_id = p.id AND v.deleted = 0
         LEFT JOIN stock_levels sl ON sl.variant_id = v.id AND sl.store_id = ?
         WHERE p.id = ? AND p.deleted = 0
         LIMIT 1",
    )
    .bind(store_id)
    .bind(now_millis())
    .bind(store_id)
    .bind(product_id)
    .fetch_optional(pool)
    .await
}

pub struct VariantUpdate<'a> {
    pub sku: &'a str,
    pub name: &'a str,
    pub cost_cents: i64,
    pub low_stock_threshold: i64,
}

pub async fn update_variant(
    pool: &DbPool,
    variant_id: &str,
    update: VariantUpdate<'_>,
) -> Result<ProductVariant, sqlx::Error> {
    let updated_at = now_millis();
    let mut tx = pool.begin().await?;

    sqlx::query(
        "UPDATE product_variants
         SET sku = ?, name = ?, cost_cents = ?, low_stock_threshold = ?,
             updated_at = ?, version = version + 1
         WHERE id = ?",
    )
    .bind(update.sku)
    .bind(update.name)
    .bind(update.cost_cents)
    .bind(update.low_stock_threshold)
    .bind(updated_at)
    .bind(variant_id)
    .execute(&mut *tx)
    .await?;

    let product_id: String =
        sqlx::query_scalar("SELECT product_id FROM product_variants WHERE id = ?")
            .bind(variant_id)
            .fetch_one(&mut *tx)
            .await?;

    index_variant_for_search(&mut tx, variant_id, &product_id, update.name, update.sku).await?;

    let variant = sqlx::query_as::<_, ProductVariant>(
        "SELECT id, product_id, sku, name, cost_cents, low_stock_threshold, updated_at, version, deleted
         FROM product_variants WHERE id = ?",
    )
    .bind(variant_id)
    .fetch_one(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok(variant)
}

/// Replaces this variant's barcode: clears any existing rows, then inserts
/// `code` if given. Used by the product edit form, where the barcode field
/// is a single optional value rather than an append-only list.
pub async fn set_barcode(
    pool: &DbPool,
    variant_id: &str,
    code: Option<&str>,
) -> Result<Option<Barcode>, sqlx::Error> {
    let mut tx = pool.begin().await?;

    sqlx::query("DELETE FROM barcodes WHERE variant_id = ?")
        .bind(variant_id)
        .execute(&mut *tx)
        .await?;

    let barcode = if let Some(code) = code.filter(|c| !c.is_empty()) {
        let id = Uuid::now_v7().to_string();
        sqlx::query("INSERT INTO barcodes (id, variant_id, code, updated_at) VALUES (?, ?, ?, ?)")
            .bind(&id)
            .bind(variant_id)
            .bind(code)
            .bind(now_millis())
            .execute(&mut *tx)
            .await?;
        Some(Barcode {
            id,
            variant_id: variant_id.to_string(),
            code: code.to_string(),
        })
    } else {
        None
    };

    tx.commit().await?;
    Ok(barcode)
}

pub async fn set_active(pool: &DbPool, product_id: &str, active: bool) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE products SET active = ?, updated_at = ? WHERE id = ?")
        .bind(active)
        .bind(now_millis())
        .bind(product_id)
        .execute(pool)
        .await?;
    Ok(())
}

pub struct NewVariant<'a> {
    pub sku: &'a str,
    pub name: &'a str,
    pub cost_cents: i64,
    pub low_stock_threshold: i64,
}

pub async fn create_variant(
    pool: &DbPool,
    product_id: &str,
    new: NewVariant<'_>,
) -> Result<ProductVariant, sqlx::Error> {
    let id = Uuid::now_v7().to_string();
    let updated_at = now_millis();

    let mut tx = pool.begin().await?;

    sqlx::query(
        "INSERT INTO product_variants (id, product_id, sku, name, cost_cents, low_stock_threshold, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(product_id)
    .bind(new.sku)
    .bind(new.name)
    .bind(new.cost_cents)
    .bind(new.low_stock_threshold)
    .bind(updated_at)
    .execute(&mut *tx)
    .await?;

    let product_name: String = sqlx::query_scalar("SELECT name FROM products WHERE id = ?")
        .bind(product_id)
        .fetch_one(&mut *tx)
        .await?;

    index_variant_for_search(&mut tx, &id, product_id, &product_name, new.sku).await?;

    tx.commit().await?;

    Ok(ProductVariant {
        id,
        product_id: product_id.to_string(),
        sku: new.sku.to_string(),
        name: new.name.to_string(),
        cost_cents: new.cost_cents,
        low_stock_threshold: new.low_stock_threshold,
        updated_at,
        version: 1,
        deleted: false,
    })
}

/// Replaces this variant's row in `products_fts`. Called whenever a
/// variant's sku/name (or its parent product's name) changes.
async fn index_variant_for_search(
    tx: &mut sqlx::Transaction<'_, sqlx::Sqlite>,
    variant_id: &str,
    product_id: &str,
    product_name: &str,
    sku: &str,
) -> Result<(), sqlx::Error> {
    sqlx::query("DELETE FROM products_fts WHERE variant_id = ?")
        .bind(variant_id)
        .execute(&mut **tx)
        .await?;

    sqlx::query("INSERT INTO products_fts (variant_id, product_id, name, sku) VALUES (?, ?, ?, ?)")
        .bind(variant_id)
        .bind(product_id)
        .bind(product_name)
        .bind(sku)
        .execute(&mut **tx)
        .await?;

    Ok(())
}

pub async fn add_barcode(
    pool: &DbPool,
    variant_id: &str,
    code: &str,
) -> Result<Barcode, sqlx::Error> {
    let id = Uuid::now_v7().to_string();

    sqlx::query("INSERT INTO barcodes (id, variant_id, code, updated_at) VALUES (?, ?, ?, ?)")
        .bind(&id)
        .bind(variant_id)
        .bind(code)
        .bind(now_millis())
        .execute(pool)
        .await?;

    Ok(Barcode {
        id,
        variant_id: variant_id.to_string(),
        code: code.to_string(),
    })
}

pub async fn set_price(
    pool: &DbPool,
    variant_id: &str,
    store_id: &str,
    price_cents: i64,
    effective_from: i64,
) -> Result<Price, sqlx::Error> {
    let id = Uuid::now_v7().to_string();

    sqlx::query(
        "INSERT INTO prices (id, variant_id, store_id, price_cents, currency, effective_from, updated_at)
         VALUES (?, ?, ?, ?, 'USD', ?, ?)",
    )
    .bind(&id)
    .bind(variant_id)
    .bind(store_id)
    .bind(price_cents)
    .bind(effective_from)
    .bind(now_millis())
    .execute(pool)
    .await?;

    Ok(Price {
        id,
        variant_id: variant_id.to_string(),
        store_id: store_id.to_string(),
        price_cents,
        currency: "USD".to_string(),
        effective_from,
    })
}

pub async fn get_current_price(
    pool: &DbPool,
    variant_id: &str,
    store_id: &str,
) -> Result<Option<Price>, sqlx::Error> {
    sqlx::query_as::<_, Price>(
        "SELECT id, variant_id, store_id, price_cents, currency, effective_from
         FROM prices
         WHERE variant_id = ? AND store_id = ? AND deleted = 0 AND effective_from <= ?
         ORDER BY effective_from DESC LIMIT 1",
    )
    .bind(variant_id)
    .bind(store_id)
    .bind(now_millis())
    .fetch_optional(pool)
    .await
}

/// Fast catalog search via FTS5, scoped to a store's current prices.
pub async fn search(
    pool: &DbPool,
    store_id: &str,
    query: &str,
    limit: i64,
) -> Result<Vec<ProductSearchResult>, sqlx::Error> {
    // FTS5 prefix match on each token so partial typing ("mil" -> "milk") works.
    let match_query = query
        .split_whitespace()
        .map(|term| format!("{}*", term.replace(['"', '*'], "")))
        .collect::<Vec<_>>()
        .join(" ");

    if match_query.is_empty() {
        return Ok(Vec::new());
    }

    sqlx::query_as::<_, ProductSearchResult>(
        "SELECT
            v.id AS variant_id,
            p.id AS product_id,
            p.name AS product_name,
            v.sku AS sku,
            (SELECT price_cents FROM prices
             WHERE variant_id = v.id AND store_id = ? AND deleted = 0 AND effective_from <= ?
             ORDER BY effective_from DESC LIMIT 1) AS price_cents,
            c.name AS category_name,
            COALESCE(sl.qty_on_hand, 0) AS qty_on_hand
         FROM products_fts f
         JOIN product_variants v ON v.id = f.variant_id
         JOIN products p ON p.id = f.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN stock_levels sl ON sl.variant_id = v.id AND sl.store_id = ?
         WHERE products_fts MATCH ? AND p.store_id = ? AND v.deleted = 0 AND p.deleted = 0
         ORDER BY rank
         LIMIT ?",
    )
    .bind(store_id)
    .bind(now_millis())
    .bind(store_id)
    .bind(match_query)
    .bind(store_id)
    .bind(limit)
    .fetch_all(pool)
    .await
}

/// Browse the catalog by category (or all products), for the register grid.
pub async fn browse(
    pool: &DbPool,
    store_id: &str,
    category_id: Option<&str>,
    limit: i64,
    offset: i64,
) -> Result<Vec<ProductSearchResult>, sqlx::Error> {
    sqlx::query_as::<_, ProductSearchResult>(
        "SELECT
            v.id AS variant_id,
            p.id AS product_id,
            p.name AS product_name,
            v.sku AS sku,
            (SELECT price_cents FROM prices
             WHERE variant_id = v.id AND store_id = ? AND deleted = 0 AND effective_from <= ?
             ORDER BY effective_from DESC LIMIT 1) AS price_cents,
            c.name AS category_name,
            COALESCE(sl.qty_on_hand, 0) AS qty_on_hand
         FROM product_variants v
         JOIN products p ON p.id = v.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN stock_levels sl ON sl.variant_id = v.id AND sl.store_id = ?
         WHERE p.store_id = ? AND v.deleted = 0 AND p.deleted = 0
           AND (? IS NULL OR p.category_id = ?)
         ORDER BY p.name, v.sku
         LIMIT ? OFFSET ?",
    )
    .bind(store_id)
    .bind(now_millis())
    .bind(store_id)
    .bind(store_id)
    .bind(category_id)
    .bind(category_id)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await
}

pub async fn find_by_barcode(
    pool: &DbPool,
    store_id: &str,
    code: &str,
) -> Result<Option<ProductSearchResult>, sqlx::Error> {
    // Some scanners transmit EAN-13 codes that start with '0' as their 12-digit
    // UPC-A equivalent, dropping the leading zero. Also match the other form so
    // scans work regardless of how the code was registered.
    let is_digits = code.chars().all(|c| c.is_ascii_digit());
    let alt_code = if is_digits && code.len() == 12 {
        format!("0{code}")
    } else if is_digits && code.len() == 13 && code.starts_with('0') {
        code[1..].to_string()
    } else {
        code.to_string()
    };

    sqlx::query_as::<_, ProductSearchResult>(
        "SELECT
            v.id AS variant_id,
            p.id AS product_id,
            p.name AS product_name,
            v.sku AS sku,
            (SELECT price_cents FROM prices
             WHERE variant_id = v.id AND store_id = ? AND deleted = 0 AND effective_from <= ?
             ORDER BY effective_from DESC LIMIT 1) AS price_cents,
            c.name AS category_name,
            COALESCE(sl.qty_on_hand, 0) AS qty_on_hand
         FROM barcodes b
         JOIN product_variants v ON v.id = b.variant_id
         JOIN products p ON p.id = v.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN stock_levels sl ON sl.variant_id = v.id AND sl.store_id = ?
         WHERE (b.code = ? OR b.code = ?) AND b.deleted = 0 AND p.store_id = ? AND v.deleted = 0 AND p.deleted = 0
         LIMIT 1",
    )
    .bind(store_id)
    .bind(now_millis())
    .bind(store_id)
    .bind(code)
    .bind(alt_code)
    .bind(store_id)
    .fetch_optional(pool)
    .await
}
