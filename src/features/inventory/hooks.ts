import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { inventoryApi } from "./api";

export function useStockLevels(storeId: string | undefined) {
  return useQuery({
    queryKey: ["stockLevels", storeId],
    queryFn: () => inventoryApi.listStockLevels(storeId as string),
    enabled: !!storeId,
  });
}

export function useInventorySummary(storeId: string | undefined) {
  return useQuery({
    queryKey: ["inventorySummary", storeId],
    queryFn: () => inventoryApi.summary(storeId as string),
    enabled: !!storeId,
  });
}

export function useCostLots(variantId: string | undefined) {
  return useQuery({
    queryKey: ["costLots", variantId],
    queryFn: () => inventoryApi.listCostLots(variantId as string),
    enabled: !!variantId,
  });
}

export function useReceiveStock(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ variantId, qty }: { variantId: string; qty: number }) =>
      inventoryApi.receiveStock(variantId, qty),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["stockLevels", storeId] }),
  });
}

export function useAdjustStock(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      variantId,
      qtyDelta,
      reasonNote,
    }: {
      variantId: string;
      qtyDelta: number;
      reasonNote: string | null;
    }) => inventoryApi.adjustStock(variantId, qtyDelta, reasonNote),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["stockLevels", storeId] }),
  });
}
