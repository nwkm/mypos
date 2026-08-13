import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ordersApi } from "./api";

export function useOrders(storeId: string | undefined, query: string, status: string | null) {
  return useQuery({
    queryKey: ["orders", storeId, query, status],
    queryFn: () => ordersApi.list(storeId as string, query || null, status),
    enabled: !!storeId,
  });
}

export function useOrderDetail(saleId: string | undefined) {
  return useQuery({
    queryKey: ["orderDetail", saleId],
    queryFn: () => ordersApi.detail(saleId as string),
    enabled: !!saleId,
  });
}

export function useRefundOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (saleId: string) => ordersApi.refund(saleId),
    onSuccess: (_sale, saleId) => {
      queryClient.invalidateQueries({ queryKey: ["orderDetail", saleId] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function useUpdateSaleLine(saleId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: { saleLineId: string; qty?: number; unitPriceCents?: number }) =>
      ordersApi.updateLine(patch.saleLineId, patch),
    onSuccess: (detail) => {
      queryClient.setQueryData(["orderDetail", saleId], detail);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function useToggleOrderStatus(saleId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => ordersApi.toggleStatus(id),
    onSuccess: (detail) => {
      queryClient.setQueryData(["orderDetail", saleId], detail);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function useAddOrderPayment(saleId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (amountCents: number) => ordersApi.addPayment(saleId as string, amountCents),
    onSuccess: (detail) => {
      queryClient.setQueryData(["orderDetail", saleId], detail);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}
