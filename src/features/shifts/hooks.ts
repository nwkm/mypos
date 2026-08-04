import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { shiftsApi } from "./api";

export function useOpenShift() {
  return useQuery({
    queryKey: ["openShift"],
    queryFn: shiftsApi.getOpenShift,
  });
}

export function useStartShift() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (openingFloatCents: number) => shiftsApi.openShift(openingFloatCents),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["openShift"] }),
  });
}

export function useEndShift() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shiftId, countedCashCents }: { shiftId: string; countedCashCents: number }) =>
      shiftsApi.closeShift(shiftId, countedCashCents),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["openShift"] }),
  });
}

export function usePayIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shiftId, amountCents, reason }: { shiftId: string; amountCents: number; reason: string | null }) =>
      shiftsApi.payIn(shiftId, amountCents, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["openShift"] }),
  });
}

export function usePayOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shiftId, amountCents, reason }: { shiftId: string; amountCents: number; reason: string | null }) =>
      shiftsApi.payOut(shiftId, amountCents, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["openShift"] }),
  });
}
