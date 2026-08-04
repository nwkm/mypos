import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuthStore } from "../../stores/authStore";

/** Redirects to /login when there's no active session; returns it otherwise. */
export function useRequireAuth() {
  const session = useAuthStore((s) => s.session);
  const navigate = useNavigate();

  useEffect(() => {
    if (!session) {
      navigate({ to: "/login" });
    }
  }, [session, navigate]);

  return session;
}
