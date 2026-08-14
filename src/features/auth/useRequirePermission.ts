import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuthStore } from "../../stores/authStore";

/** Redirects to "/" when the session lacks `permission`. Call at the top of
 * any page component that should not be reachable by role or URL guessing. */
export function useRequirePermission(permission: string) {
  const session = useAuthStore((s) => s.session);
  const navigate = useNavigate();
  const allowed = !session || session.role.permissions.includes(permission);

  useEffect(() => {
    if (session && !allowed) {
      navigate({ to: "/" });
    }
  }, [session, allowed, navigate]);

  return allowed;
}
