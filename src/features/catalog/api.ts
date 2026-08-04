import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const catalogApi = {
  getDefaultStore: () => unwrap(commands.getDefaultStore()),

  listCategories: (storeId: string) => unwrap(commands.listCategories(storeId)),
  createCategory: (storeId: string, name: string) =>
    unwrap(commands.createCategory(storeId, name, null)),

  listTaxRates: (storeId: string) => unwrap(commands.listTaxRates(storeId)),
  createTaxRate: (storeId: string, name: string, rateBps: number) =>
    unwrap(commands.createTaxRate(storeId, name, rateBps)),

  listProducts: (storeId: string) => unwrap(commands.listProducts(storeId)),

  searchProducts: (storeId: string, query: string) =>
    unwrap(commands.searchProducts(storeId, query)),

  browseCatalog: (storeId: string, categoryId: string | null) =>
    unwrap(commands.browseCatalog(storeId, categoryId, 100, 0)),

  findByBarcode: (storeId: string, code: string) =>
    unwrap(commands.findByBarcode(storeId, code)),

  /** Creates a product + its first variant + a store price (and optional barcode) as one flow. */
  async createProductWithVariant(input: {
    storeId: string;
    name: string;
    categoryId: string | null;
    taxRateId: string | null;
    sku: string;
    priceCents: number;
    barcode: string | null;
  }) {
    const product = await unwrap(
      commands.createProduct(
        input.storeId,
        input.categoryId,
        input.name,
        null,
        input.taxRateId,
      ),
    );
    const variant = await unwrap(
      commands.createVariant(product.id, input.sku, input.name),
    );
    await unwrap(
      commands.setPrice(variant.id, input.storeId, input.priceCents, Date.now()),
    );
    if (input.barcode) {
      await unwrap(commands.addBarcode(variant.id, input.barcode));
    }
    return { product, variant };
  },
};
