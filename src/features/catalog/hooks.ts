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
    mutationFn: (name: string) => catalogApi.createCategory(storeId as string, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["categories", storeId] }),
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
      categoryId: string | null;
      taxRateId: string | null;
      sku: string;
      priceCents: number;
      barcode: string | null;
    }) => catalogApi.createProductWithVariant({ storeId: storeId as string, ...input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products", storeId] });
      queryClient.invalidateQueries({ queryKey: ["productSearch", storeId] });
    },
  });
}
