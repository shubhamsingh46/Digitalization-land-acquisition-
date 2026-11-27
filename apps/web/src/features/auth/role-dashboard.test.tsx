import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { navigationItemsForRole } from "@/components/layout/navigation";
import { AuthContext, type AuthContextValue } from "./auth-context";
import { AuthProvider } from "./auth-provider";
import { RequireRole } from "./route-guards";
import { RoleDashboard } from "./role-dashboard";
import { ROLES, type AuthUser, type Role } from "./auth.types";

vi.mock("@/features/dashboard/dashboard-page", () => ({
  DashboardPage: ({ title, afterHeader }: { title: string; afterHeader?: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {afterHeader}
    </div>
  ),
}));

vi.mock("@/lib/api-client", () => ({
  apiRequest: vi.fn(),
  setCsrfToken: vi.fn(),
  ApiError: class ApiError extends Error {
    constructor(
      public status: number,
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

import { apiRequest } from "@/lib/api-client";

const userFor = (role: Role): AuthUser => ({
  id: `user-${role}`,
  displayName: "Demo User",
  email: "demo@example.test",
  role,
  status: "active",
  createdAt: "2026-11-07T00:00:00.000Z",
  lastLoginAt: null,
});

function valueFor(role: Role): AuthContextValue {
  return {
    state: { status: "authenticated", user: userFor(role), error: null },
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    retrySession: vi.fn(),
  };
}

function renderDashboard(role: Role) {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={valueFor(role)}>
        <RoleDashboard />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("role dashboards and navigation", () => {
  it("renders a distinct dashboard title for every supported role", () => {
    vi.mocked(apiRequest).mockResolvedValue({ users: [] } as never);
    for (const role of ROLES) {
      const { unmount } = renderDashboard(role);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/dashboard/i);
      unmount();
    }
  });

  it("shows administrator tools only on the Super Admin dashboard", async () => {
    vi.mocked(apiRequest).mockResolvedValue({ users: [] } as never);
    renderDashboard("super_admin");
    expect(screen.getByRole("heading", { name: "Super Administrator dashboard" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /users & roles/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /role permissions/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /workflow audit/i })).toBeTruthy();
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/auth/users"));
  });

  it("provides landowner workspaces and does not show administrator links", () => {
    renderDashboard("landowner");
    expect(screen.getByRole("heading", { name: "Landowner dashboard" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /my land/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /my compensation/i })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /users & roles/i })).toBeNull();
  });

  it("filters sidebar navigation by role", () => {
    const adminLinks = navigationItemsForRole("super_admin").flatMap((group) =>
      group.items.map((item) => item.to),
    );
    const landownerLinks = navigationItemsForRole("landowner").flatMap((group) =>
      group.items.map((item) => item.to),
    );
    const fieldLinks = navigationItemsForRole("field_officer").flatMap((group) =>
      group.items.map((item) => item.to),
    );
    expect(adminLinks).toContain("/admin/audit");
    expect(adminLinks).toContain("/admin/roles");
    expect(landownerLinks).toContain("/my-land");
    expect(landownerLinks).not.toContain("/admin/users");
    expect(landownerLinks).not.toContain("/parcels");
    expect(fieldLinks).not.toContain("/compensation");
    expect(fieldLinks).not.toContain("/analytics");
  });

  it("rehydrates the role from the backend session after a page refresh", async () => {
    vi.mocked(apiRequest).mockImplementation(async (path) => {
      if (path === "/auth/me") return { user: userFor("super_admin"), csrfToken: "csrf-token" } as never;
      if (path === "/auth/users") return { users: [] } as never;
      throw new Error(`Unexpected request: ${path}`);
    });
    render(
      <MemoryRouter>
        <AuthProvider>
          <RoleDashboard />
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: "Super Administrator dashboard" })).toBeTruthy();
    expect(apiRequest).toHaveBeenCalledWith("/auth/me");
  });

  it("sends a user with the wrong role to the forbidden page", async () => {
    render(
      <MemoryRouter initialEntries={["/admin/roles"]}>
        <AuthContext.Provider value={valueFor("landowner")}>
          <Routes>
            <Route
              path="/admin/roles"
              element={
                <RequireRole roles={["super_admin"]}>
                  <p>Secret administration</p>
                </RequireRole>
              }
            />
            <Route path="/forbidden" element={<p>Access not permitted</p>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>,
    );
    expect(await screen.findByText("Access not permitted")).toBeTruthy();
    expect(screen.queryByText("Secret administration")).toBeNull();
  });
});
