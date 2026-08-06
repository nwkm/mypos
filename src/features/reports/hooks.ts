import { useQuery } from "@tanstack/react-query";
import { reportsApi } from "./api";

export function useSalesReport(storeId: string | undefined) {
  return useQuery({
    queryKey: ["salesReport", storeId],
    queryFn: () => reportsApi.salesReport(storeId as string),
    enabled: !!storeId,
  });
}
