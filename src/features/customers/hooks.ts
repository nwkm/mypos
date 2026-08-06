import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customersApi } from "./api";

export function useCustomers(storeId: string | undefined, query: string = "") {
  return useQuery({
    queryKey: ["customers", storeId, query],
    queryFn: () => customersApi.list(storeId as string, query || null),
    enabled: !!storeId,
  });
}

export function useCreateCustomer(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; phone: string | null; email: string | null; notes: string | null }) =>
      customersApi.create({ storeId: storeId as string, ...input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["customers", storeId] }),
  });
}

export function useCustomer(customerId: string | undefined) {
  return useQuery({
    queryKey: ["customer", customerId],
    queryFn: () => customersApi.get(customerId as string),
    enabled: !!customerId,
  });
}

export function useUpdateCustomer(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { customerId: string; name: string; phone: string | null; email: string | null; notes: string | null }) =>
      customersApi.update(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["customers", storeId] }),
  });
}

export function useDeleteCustomer(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (customerId: string) => customersApi.delete(customerId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["customers", storeId] }),
  });
}
