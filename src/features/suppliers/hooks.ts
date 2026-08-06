import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { suppliersApi } from "./api";

export function useSuppliers(storeId: string | undefined) {
  return useQuery({
    queryKey: ["suppliers", storeId],
    queryFn: () => suppliersApi.list(storeId as string),
    enabled: !!storeId,
  });
}

export function useCreateSupplier(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      name: string;
      contactName: string | null;
      phone: string | null;
      email: string | null;
      address: string | null;
    }) => suppliersApi.create({ storeId: storeId as string, ...input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers", storeId] }),
  });
}

export function useDeleteSupplier(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (supplierId: string) => suppliersApi.delete(supplierId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers", storeId] }),
  });
}

export function useUpdateSupplier(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      supplierId: string;
      name: string;
      contactName: string | null;
      phone: string | null;
      email: string | null;
      address: string | null;
    }) => suppliersApi.update(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers", storeId] }),
  });
}
