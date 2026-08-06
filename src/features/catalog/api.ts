import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const catalogApi = {
  getDefaultStore: () => unwrap(commands.getDefaultStore()),

  listCategories: (storeId: string) => unwrap(commands.listCategories(storeId)),
  listCategoriesWithCounts: (storeId: string) => unwrap(commands.listCategoriesWithCounts(storeId)),
  createCategory: (input: { storeId: string; name: string; icon: string | null; description: string | null }) =>
    unwrap(commands.createCategory(input.storeId, input.name, null, input.icon, input.description)),
  updateCategory: (input: { categoryId: string; name: string; icon: string | null; description: string | null }) =>
    unwrap(commands.updateCategory(input.categoryId, input.name, input.icon, input.description)),

  listTaxRates: (storeId: string) => unwrap(commands.listTaxRates(storeId)),
  createTaxRate: (storeId: string, name: string, rateBps: number) =>
    unwrap(commands.createTaxRate(storeId, name, rateBps)),

  listProducts: (storeId: string) => unwrap(commands.listProducts(storeId)),
  listProductsAdmin: (storeId: string, query: string | null, categoryId: string | null) =>
    unwrap(commands.listProductsAdmin(storeId, query, categoryId)),
  setProductActive: (productId: string, active: boolean) =>
    unwrap(commands.setProductActive(productId, active)),

  searchProducts: (storeId: string, query: string) =>
    unwrap(commands.searchProducts(storeId, query)),

  browseCatalog: (storeId: string, categoryId: string | null) =>
    unwrap(commands.browseCatalog(storeId, categoryId, 100, 0)),

  findByBarcode: (storeId: string, code: string) =>
    unwrap(commands.findByBarcode(storeId, code)),

  saveProductImage: (filename: string, bytes: number[]) =>
    unwrap(commands.saveProductImage(filename, bytes)),

  getProductEditDetail: (storeId: string, productId: string) =>
    unwrap(commands.getProductEditDetail(storeId, productId)),

  /** Creates a product + its first variant + a store price + opening stock
   * (and optional barcode/image/supplier) as one flow. */
  async createProductWithVariant(input: {
    storeId: string;
    name: string;
    description: string | null;
    categoryId: string | null;
    taxRateId: string | null;
    supplierId: string | null;
    imagePath: string | null;
    sku: string;
    priceCents: number;
    costCents: number;
    lowStockThreshold: number;
    stockQty: number;
    barcode: string | null;
  }) {
    const product = await unwrap(
      commands.createProduct(
        input.storeId,
        input.categoryId,
        input.name,
        input.description,
        input.taxRateId,
        input.supplierId,
        input.imagePath,
      ),
    );
    const variant = await unwrap(
      commands.createVariant(product.id, input.sku, input.name, input.costCents, input.lowStockThreshold),
    );
    await unwrap(
      commands.setPrice(variant.id, input.storeId, input.priceCents, Date.now()),
    );
    if (input.barcode) {
      await unwrap(commands.addBarcode(variant.id, input.barcode));
    }
    if (input.stockQty > 0) {
      await unwrap(commands.receiveStock(variant.id, input.stockQty));
    }
    return { product, variant };
  },

  /** Updates a product + its (sole) variant, price, barcode, and stock qty
   * as one flow — the edit counterpart to `createProductWithVariant`. */
  async updateProductWithVariant(input: {
    productId: string;
    variantId: string;
    storeId: string;
    name: string;
    description: string | null;
    categoryId: string | null;
    taxRateId: string | null;
    supplierId: string | null;
    imagePath: string | null;
    sku: string;
    priceCents: number;
    costCents: number;
    lowStockThreshold: number;
    barcode: string | null;
    stockDelta: number;
  }) {
    const product = await unwrap(
      commands.updateProduct(
        input.productId,
        input.categoryId,
        input.name,
        input.description,
        input.taxRateId,
        input.supplierId,
        input.imagePath,
      ),
    );
    const variant = await unwrap(
      commands.updateVariant(input.variantId, input.sku, input.name, input.costCents, input.lowStockThreshold),
    );
    await unwrap(commands.setPrice(input.variantId, input.storeId, input.priceCents, Date.now()));
    await unwrap(commands.setBarcode(input.variantId, input.barcode));
    if (input.stockDelta !== 0) {
      await unwrap(commands.adjustStock(input.variantId, input.stockDelta, "Product edit"));
    }
    return { product, variant };
  },
};
