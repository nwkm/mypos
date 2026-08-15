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

export function useUpdateOrderCustomer(saleId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (customerId: string | null) => ordersApi.updateCustomer(saleId as string, customerId),
    onSuccess: (detail) => {
      queryClient.setQueryData(["orderDetail", saleId], detail);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function useUpdateOrderCashier(saleId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cashierId: string) => ordersApi.updateCashier(saleId as string, cashierId),
    onSuccess: (detail) => {
      queryClient.setQueryData(["orderDetail", saleId], detail);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function useUpdateOrderDate(saleId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (createdAt: number) => ordersApi.updateDate(saleId as string, createdAt),
    onSuccess: (detail) => {
      queryClient.setQueryData(["orderDetail", saleId], detail);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function useUpdateOrderPaid(saleId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (paidCents: number) => ordersApi.updatePaid(saleId as string, paidCents),
    onSuccess: (detail) => {
      queryClient.setQueryData(["orderDetail", saleId], detail);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}
