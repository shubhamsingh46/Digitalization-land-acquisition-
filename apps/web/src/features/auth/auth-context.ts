import { createContext } from "react";
import type { AuthUser } from "./auth.types";

export type AuthState =
  | { status: "loading"; user: null; error: null }
  | { status: "anonymous"; user: null; error: null }
  | { status: "authenticated"; user: AuthUser; error: null }
  | { status: "error"; user: null; error: string };

export type AuthContextValue = {
  state: AuthState;
  login: (email: string, password: string) => Promise<void>;
  register: (displayName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  retrySession: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
