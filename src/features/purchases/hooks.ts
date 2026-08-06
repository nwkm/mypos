import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreatePurchaseOrderInput } from "../../lib/ipc/bindings";
import { purchasesApi } from "./api";

export function usePurchaseOrders(storeId: string | undefined) {
  return useQuery({
    queryKey: ["purchaseOrders", storeId],
    queryFn: () => purchasesApi.list(storeId as string),
    enabled: !!storeId,
  });
}

export function useCreatePurchaseOrder(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePurchaseOrderInput) => purchasesApi.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["purchaseOrders", storeId] }),
  });
}

export function useReceivePurchaseOrder(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (purchaseOrderId: string) => purchasesApi.receive(purchaseOrderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["purchaseOrders", storeId] });
      queryClient.invalidateQueries({ queryKey: ["stockLevels", storeId] });
      queryClient.invalidateQueries({ queryKey: ["inventorySummary", storeId] });
    },
  });
}
