import { useQuery } from "@tanstack/react-query";
import { analyticsApi } from "./api";

export function useAnalyticsReport(storeId: string | undefined, rangeDays: number) {
  return useQuery({
    queryKey: ["analyticsReport", storeId, rangeDays],
    queryFn: () => analyticsApi.report(storeId as string, rangeDays),
    enabled: !!storeId,
  });
}
