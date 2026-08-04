import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "../../stores/authStore";
import { authApi } from "./api";

export function useLoginCandidates(storeId: string | undefined) {
  return useQuery({
    queryKey: ["loginCandidates", storeId],
    queryFn: () => authApi.listLoginCandidates(storeId as string),
    enabled: !!storeId,
  });
}

export function useEnsureDefaultAdmin(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => authApi.ensureDefaultAdmin(storeId as string),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["loginCandidates", storeId] }),
  });
}

export function useLogin() {
  const setSession = useAuthStore((s) => s.setSession);
  return useMutation({
    mutationFn: ({ userId, pin }: { userId: string; pin: string }) => authApi.login(userId, pin),
    onSuccess: (session) => setSession(session),
  });
}

export function useLogout() {
  const setSession = useAuthStore((s) => s.setSession);
  return useMutation({
    mutationFn: () => authApi.logout(),
    onSuccess: () => setSession(null),
  });
}
