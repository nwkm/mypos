import { useQuery } from "@tanstack/react-query";
import { analyticsApi } from "./api";

export function useAnalyticsReport(storeId: string | undefined) {
  return useQuery({
    queryKey: ["analyticsReport", storeId],
    queryFn: () => analyticsApi.report(storeId as string),
    enabled: !!storeId,
  });
}
