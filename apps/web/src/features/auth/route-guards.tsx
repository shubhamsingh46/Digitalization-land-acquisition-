import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { Skeleton } from "@/components/ui/states";
import { useAuth } from "./use-auth";
import type { Role } from "./auth.types";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { state, retrySession } = useAuth();
  const location = useLocation();

  if (state.status === "loading") {
    return (
      <div className="auth-loading" aria-label="Checking your session" aria-busy="true">
        <Skeleton className="h-9 w-56" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="auth-loading">
        <div className="auth-inline-error" role="alert">
          {state.error}
        </div>
        <button className="auth-text-button" onClick={() => void retrySession()}>
          Try again
        </button>
      </div>
    );
  }
  if (state.status !== "authenticated") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return children;
}

export function RequireRole({ children, roles }: { children: ReactNode; roles: readonly Role[] }) {
  const { state } = useAuth();
  if (state.status !== "authenticated") return null;
  if (!roles.includes(state.user.role)) return <Navigate to="/forbidden" replace />;
  return children;
}
