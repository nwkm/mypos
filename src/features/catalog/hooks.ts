import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { catalogApi } from "./api";

export function useDefaultStore() {
  return useQuery({
    queryKey: ["store", "default"],
    queryFn: catalogApi.getDefaultStore,
    staleTime: Infinity,
  });
}

export function useCategories(storeId: string | undefined) {
  return useQuery({
    queryKey: ["categories", storeId],
    queryFn: () => catalogApi.listCategories(storeId as string),
    enabled: !!storeId,
  });
}

export function useCategoriesWithCounts(storeId: string | undefined) {
  return useQuery({
    queryKey: ["categoriesWithCounts", storeId],
    queryFn: () => catalogApi.listCategoriesWithCounts(storeId as string),
    enabled: !!storeId,
  });
}

export function useTaxRates(storeId: string | undefined) {
  return useQuery({
    queryKey: ["taxRates", storeId],
    queryFn: () => catalogApi.listTaxRates(storeId as string),
    enabled: !!storeId,
  });
}

export function useProducts(storeId: string | undefined) {
  return useQuery({
    queryKey: ["products", storeId],
    queryFn: () => catalogApi.listProducts(storeId as string),
    enabled: !!storeId,
  });
}

export function useProductsAdmin(
  storeId: string | undefined,
  query: string,
  categoryId: string | null,
) {
  return useQuery({
    queryKey: ["productsAdmin", storeId, query, categoryId],
    queryFn: () => catalogApi.listProductsAdmin(storeId as string, query || null, categoryId),
    enabled: !!storeId,
  });
}

export function useProductSearch(storeId: string | undefined, query: string) {
  return useQuery({
    queryKey: ["productSearch", storeId, query],
    queryFn: () => catalogApi.searchProducts(storeId as string, query),
    enabled: !!storeId && query.trim().length > 0,
  });
}

export function useCatalogBrowse(storeId: string | undefined, categoryId: string | null) {
  return useQuery({
    queryKey: ["catalogBrowse", storeId, categoryId],
    queryFn: () => catalogApi.browseCatalog(storeId as string, categoryId),
    enabled: !!storeId,
  });
}

export function useCreateCategory(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; icon: string | null; description: string | null }) =>
      catalogApi.createCategory({ storeId: storeId as string, ...input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories", storeId] });
      queryClient.invalidateQueries({ queryKey: ["categoriesWithCounts", storeId] });
    },
  });
}

export function useUpdateCategory(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { categoryId: string; name: string; icon: string | null; description: string | null }) =>
      catalogApi.updateCategory(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories", storeId] });
      queryClient.invalidateQueries({ queryKey: ["categoriesWithCounts", storeId] });
    },
  });
}

export function useCreateTaxRate(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ name, rateBps }: { name: string; rateBps: number }) =>
      catalogApi.createTaxRate(storeId as string, name, rateBps),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["taxRates", storeId] }),
  });
}

export function useCreateProduct(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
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
    }) => catalogApi.createProductWithVariant({ storeId: storeId as string, ...input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products", storeId] });
      queryClient.invalidateQueries({ queryKey: ["productsAdmin", storeId] });
      queryClient.invalidateQueries({ queryKey: ["productSearch", storeId] });
      queryClient.invalidateQueries({ queryKey: ["stockLevels", storeId] });
    },
  });
}

export function useProductEditDetail(storeId: string | undefined, productId: string | undefined) {
  return useQuery({
    queryKey: ["productEditDetail", storeId, productId],
    queryFn: () => catalogApi.getProductEditDetail(storeId as string, productId as string),
    enabled: !!storeId && !!productId,
  });
}

export function useUpdateProduct(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      productId: string;
      variantId: string;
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
    }) => catalogApi.updateProductWithVariant({ storeId: storeId as string, ...input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products", storeId] });
      queryClient.invalidateQueries({ queryKey: ["productsAdmin", storeId] });
      queryClient.invalidateQueries({ queryKey: ["productSearch", storeId] });
      queryClient.invalidateQueries({ queryKey: ["stockLevels", storeId] });
      queryClient.invalidateQueries({ queryKey: ["productEditDetail", storeId] });
    },
  });
}

export function useSetProductActive(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, active }: { productId: string; active: boolean }) =>
      catalogApi.setProductActive(productId, active),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["productsAdmin", storeId] }),
  });
}
