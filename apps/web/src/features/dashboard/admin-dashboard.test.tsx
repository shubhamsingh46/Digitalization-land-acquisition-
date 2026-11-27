import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { AuthContext, type AuthContextValue } from "@/features/auth/auth-context";
import { RoleDashboard } from "@/features/auth/role-dashboard";
import { apiRequest } from "@/lib/api-client";

vi.mock("@/lib/api-client", () => ({
  apiRequest: vi.fn(),
  setCsrfToken: vi.fn(),
}));

const dashboard = {
  dataClassification: "DEMO" as const,
  generatedAt: "2026-11-08T00:00:00.000Z",
  filters: {},
  filterOptions: { states: [], districts: [], projectTypes: [], projectStatuses: [] },
  metrics: {
    totalProjects: 14,
    activeProjects: 9,
    completedProjects: 3,
    delayedProjects: 2,
    totalLandRequiredAcres: 220,
    totalLandParcels: 36,
    landAcquiredAcres: 82,
    compensationAssessedInr: 4_000_000,
    compensationApprovedInr: 2_000_000,
    demoPaymentRecordedInr: 1_000_000,
    pendingApprovals: 7,
    rehabilitationProgressPercent: 30,
    rehabilitationCases: 10,
  },
  projectStatus: [],
  acquisitionProgress: [],
  districtDistribution: [],
  monthlyProjects: [],
  monthlyCompensation: [],
  scheduleRisk: [],
  notes: {
    compensation: "Demo only.",
    rehabilitation: "Demo only.",
    scheduleRisk: "Demo only.",
    dateFilter: "Project start date.",
  },
};

const admin: AuthContextValue = {
  state: {
    status: "authenticated",
    user: {
      id: "admin-1",
      displayName: "Demo Administrator",
      email: "admin@example.test",
      role: "super_admin",
      status: "active",
      createdAt: "2026-11-08T00:00:00.000Z",
      lastLoginAt: null,
    },
    error: null,
  },
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  retrySession: vi.fn(),
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("Super Administrator dashboard", () => {
  it("renders live analytics cards and administrator workspace links", async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      users: [
        { id: "u1", status: "active" },
        { id: "u2", status: "pending" },
      ],
    } as never);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ data: dashboard }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );

    render(
      <MemoryRouter>
        <AuthContext.Provider value={admin}>
          <RoleDashboard />
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Super Administrator dashboard" })).toBeTruthy();
    expect(await screen.findByText("Total projects")).toBeTruthy();
    expect(screen.getByText("Land parcels")).toBeTruthy();
    expect(screen.getByText("Delayed projects")).toBeTruthy();
    expect(screen.getByText("Pending approvals")).toBeTruthy();
    expect(screen.getByText("Compensation approved")).toBeTruthy();
    expect(screen.getByRole("link", { name: /users & roles/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /role permissions/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /workflow audit/i })).toBeTruthy();
    await waitFor(() => expect(screen.getByText("1 awaiting activation")).toBeTruthy());
    expect(apiRequest).toHaveBeenCalledWith("/auth/users");
  });
});
