import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, apiRequest, setCsrfToken } from "@/lib/api-client";
import { AuthContext, type AuthContextValue, type AuthState } from "./auth-context";
import type { AuthUser } from "./auth.types";

type SessionResponse = { user: AuthUser; csrfToken: string };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading", user: null, error: null });

  const acceptSession = useCallback((session: SessionResponse) => {
    setCsrfToken(session.csrfToken);
    setState({ status: "authenticated", user: session.user, error: null });
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const result = await apiRequest<SessionResponse>("/auth/me");
      acceptSession(result);
    } catch (error) {
      setCsrfToken(undefined);
      if (error instanceof ApiError && error.status === 401) {
        setState({ status: "anonymous", user: null, error: null });
      } else {
        setState({
          status: "error",
          user: null,
          error: error instanceof Error ? error.message : "Authentication service unavailable.",
        });
      }
    }
  }, [acceptSession]);

  const retrySession = useCallback(async () => {
    setState({ status: "loading", user: null, error: null });
    await loadSession();
  }, [loadSession]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setCsrfToken(undefined);
      setState({ status: "anonymous", user: null, error: null });
    };
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    const timer = window.setTimeout(() => void loadSession(), 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
    };
  }, [loadSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await apiRequest<SessionResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      acceptSession(result);
    },
    [acceptSession],
  );

  const register = useCallback(async (displayName: string, email: string, password: string) => {
    await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify({ displayName, email, password }),
    });
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } finally {
      setCsrfToken(undefined);
      setState({ status: "anonymous", user: null, error: null });
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ state, login, register, logout, retrySession }),
    [state, login, register, logout, retrySession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
