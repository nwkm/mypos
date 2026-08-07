import { useQuery } from "@tanstack/react-query";
import { reportsApi } from "./api";

export function useSalesReport(storeId: string | undefined, rangeDays: number) {
  return useQuery({
    queryKey: ["salesReport", storeId, rangeDays],
    queryFn: () => reportsApi.salesReport(storeId as string, rangeDays),
    enabled: !!storeId,
  });
}
