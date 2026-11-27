import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AppLayout } from "@/components/layout/app-layout";
import { AuthProvider } from "@/features/auth/auth-provider";
import { ForbiddenPage, PendingAccessPage } from "@/features/auth/access-pages";
import { RequireAuth, RequireRole } from "@/features/auth/route-guards";
import { ROLE_ADMIN, type Role } from "@/features/auth/auth.types";
import { ThemeProvider } from "@/components/theme-provider";
import { Skeleton } from "@/components/ui/states";

const RoleDashboard = lazy(() =>
  import("@/features/auth/role-dashboard").then((module) => ({ default: module.RoleDashboard })),
);
const SectionPage = lazy(() =>
  import("@/features/dashboard/section-page").then((module) => ({ default: module.SectionPage })),
);
const AnalyticsPage = lazy(() =>
  import("@/features/dashboard/dashboard-page").then((module) => ({ default: module.DashboardPage })),
);
const AccountManagementPage = lazy(() =>
  import("@/features/auth/account-management-page").then((module) => ({
    default: module.AccountManagementPage,
  })),
);
const RolePermissionsPage = lazy(() =>
  import("@/features/auth/role-permissions-page").then((module) => ({ default: module.RolePermissionsPage })),
);
const WorkflowAuditPage = lazy(() =>
  import("@/features/auth/workflow-audit-page").then((module) => ({ default: module.WorkflowAuditPage })),
);
const SystemSettingsPage = lazy(() =>
  import("@/features/auth/system-settings-page").then((module) => ({ default: module.SystemSettingsPage })),
);
const ProfilePage = lazy(() =>
  import("@/features/auth/profile-page").then((module) => ({ default: module.ProfilePage })),
);
const ProjectListPage = lazy(() =>
  import("@/features/projects/project-list-page").then((module) => ({ default: module.ProjectListPage })),
);
const ProjectFormPage = lazy(() =>
  import("@/features/projects/project-form-page").then((module) => ({ default: module.ProjectFormPage })),
);
const ProjectDetailPage = lazy(() =>
  import("@/features/projects/project-detail-page").then((module) => ({ default: module.ProjectDetailPage })),
);
const ParcelsPage = lazy(() =>
  import("@/features/projects/parcels-page").then((module) => ({ default: module.ParcelsPage })),
);
const MapPage = lazy(() => import("@/features/gis/map-page").then((module) => ({ default: module.MapPage })));
const LandownerPage = lazy(() =>
  import("@/features/projects/landowner-page").then((module) => ({ default: module.LandownerPage })),
);
const MyLandPage = lazy(() =>
  import("@/features/projects/my-land-page").then((module) => ({ default: module.MyLandPage })),
);
const WorkflowPendingApprovalsPage = lazy(() =>
  import("@/features/workflow/pending-approvals-page").then((module) => ({
    default: module.PendingApprovalsPage,
  })),
);
const NotificationsPage = lazy(() =>
  import("@/features/workflow/notifications-page").then((module) => ({ default: module.NotificationsPage })),
);
const CompensationPage = lazy(() =>
  import("@/features/compensation/compensation-page").then((module) => ({
    default: module.CompensationPage,
  })),
);
const DocumentsPage = lazy(() =>
  import("@/features/documents/documents-page").then((module) => ({ default: module.DocumentsPage })),
);
const ChangePasswordPage = lazy(() =>
  import("@/features/auth/change-password-page").then((module) => ({ default: module.ChangePasswordPage })),
);
const LoginPage = lazy(() =>
  import("@/features/auth/login-page").then((module) => ({ default: module.LoginPage })),
);
const RegisterPage = lazy(() =>
  import("@/features/auth/register-page").then((module) => ({ default: module.RegisterPage })),
);

function PageLoading() {
  return (
    <div className="dashboard-page" aria-label="Loading page" aria-busy="true">
      <Skeleton className="h-8 w-72" />
      <Skeleton className="h-10 w-full" />
      <div className="metrics-grid">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-32" key={index} />
        ))}
      </div>
      <div className="dashboard-grid">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}

const governmentRoles: readonly Role[] = [
  "super_admin",
  "central_government_officer",
  "state_government_officer",
  "district_collector",
  "land_acquisition_officer",
  "field_officer",
  "project_implementing_agency",
];

const projectRoles: readonly Role[] = governmentRoles;

const sections: { path: string; title: string; description: string; roles: readonly Role[] }[] = [
  {
    path: "projects",
    title: "Acquisition projects",
    description: "Project workspace and acquisition progress.",
    roles: projectRoles,
  },
  {
    path: "parcels",
    title: "Land parcels",
    description: "Parcel inventory and map review workspace.",
    roles: governmentRoles,
  },
  {
    path: "map",
    title: "GIS land map",
    description: "Parcel and project geometry visualization.",
    roles: governmentRoles,
  },
  {
    path: "landowners",
    title: "Landowners",
    description: "Landowner records and affected household workspace.",
    roles: governmentRoles.filter(
      (role) => role !== "field_officer" && role !== "project_implementing_agency",
    ),
  },
  {
    path: "my-land",
    title: "My land",
    description: "Parcel records linked to your signed-in account.",
    roles: ["landowner"],
  },
  {
    path: "compensation",
    title: "Compensation",
    description: "Compensation review and disbursement workspace.",
    roles: [
      ...governmentRoles.filter((role) => !["field_officer", "project_implementing_agency"].includes(role)),
      "landowner",
    ],
  },
  {
    path: "resettlement",
    title: "Rehabilitation & resettlement",
    description: "Rehabilitation plans and resettlement case workspace.",
    roles: [...governmentRoles, "landowner"],
  },
  {
    path: "documents",
    title: "Documents",
    description: "Project document library and review workspace.",
    roles: [
      ...governmentRoles.filter((role) => !["field_officer", "project_implementing_agency"].includes(role)),
      "landowner",
    ],
  },
  {
    path: "analytics",
    title: "Analytics & reports",
    description: "Operational reporting workspace.",
    roles: [
      "super_admin",
      "central_government_officer",
      "state_government_officer",
      "district_collector",
      "land_acquisition_officer",
    ],
  },
  {
    path: "settings",
    title: "Settings",
    description: "Workspace configuration and user preferences.",
    roles: [...governmentRoles, "landowner"],
  },
];

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route
              path="/login"
              element={
                <Suspense fallback={<PageLoading />}>
                  <LoginPage />
                </Suspense>
              }
            />
            <Route
              path="/register"
              element={
                <Suspense fallback={<PageLoading />}>
                  <RegisterPage />
                </Suspense>
              }
            />
            <Route path="/pending-access" element={<PendingAccessPage />} />
            <Route path="/forbidden" element={<ForbiddenPage />} />
            <Route
              element={
                <RequireAuth>
                  <AppLayout />
                </RequireAuth>
              }
            >
              <Route
                index
                element={
                  <Suspense fallback={<PageLoading />}>
                    <RoleDashboard />
                  </Suspense>
                }
              />
              {sections.map((section) => (
                <Route
                  key={section.path}
                  path={section.path}
                  element={
                    section.path === "projects" ? (
                      <RequireRole roles={section.roles}>
                        <Suspense fallback={<PageLoading />}>
                          <ProjectListPage />
                        </Suspense>
                      </RequireRole>
                    ) : section.path === "parcels" ? (
                      <RequireRole roles={section.roles}>
                        <Suspense fallback={<PageLoading />}>
                          <ParcelsPage />
                        </Suspense>
                      </RequireRole>
                    ) : section.path === "map" ? (
                      <RequireRole roles={section.roles}>
                        <Suspense fallback={<PageLoading />}>
                          <MapPage />
                        </Suspense>
                      </RequireRole>
                    ) : section.path === "landowners" ? (
                      <RequireRole
                        roles={[
                          "super_admin",
                          "central_government_officer",
                          "state_government_officer",
                          "district_collector",
                          "land_acquisition_officer",
                        ]}
                      >
                        <Suspense fallback={<PageLoading />}>
                          <LandownerPage />
                        </Suspense>
                      </RequireRole>
                    ) : section.path === "my-land" ? (
                      <RequireRole roles={["landowner"]}>
                        <Suspense fallback={<PageLoading />}>
                          <MyLandPage />
                        </Suspense>
                      </RequireRole>
                    ) : section.path === "compensation" ? (
                      <RequireRole roles={section.roles}>
                        <Suspense fallback={<PageLoading />}>
                          <CompensationPage />
                        </Suspense>
                      </RequireRole>
                    ) : section.path === "documents" ? (
                      <RequireRole roles={section.roles}>
                        <Suspense fallback={<PageLoading />}>
                          <DocumentsPage />
                        </Suspense>
                      </RequireRole>
                    ) : section.path === "analytics" ? (
                      <RequireRole roles={section.roles}>
                        <Suspense fallback={<PageLoading />}>
                          <AnalyticsPage />
                        </Suspense>
                      </RequireRole>
                    ) : section.path === "settings" ? (
                      <RequireRole roles={section.roles}>
                        <Suspense fallback={<PageLoading />}>
                          <ProfilePage />
                        </Suspense>
                      </RequireRole>
                    ) : (
                      <RequireRole roles={section.roles}>
                        <Suspense fallback={<PageLoading />}>
                          <SectionPage title={section.title} description={section.description} />
                        </Suspense>
                      </RequireRole>
                    )
                  }
                />
              ))}
              <Route
                path="projects/new"
                element={
                  <RequireRole
                    roles={[
                      "super_admin",
                      "central_government_officer",
                      "state_government_officer",
                      "district_collector",
                      "land_acquisition_officer",
                    ]}
                  >
                    <Suspense fallback={<PageLoading />}>
                      <ProjectFormPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="projects/:projectId"
                element={
                  <RequireRole roles={governmentRoles}>
                    <Suspense fallback={<PageLoading />}>
                      <ProjectDetailPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="workflow/pending"
                element={
                  <RequireRole roles={governmentRoles}>
                    <Suspense fallback={<PageLoading />}>
                      <WorkflowPendingApprovalsPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="notifications"
                element={
                  <RequireRole roles={[...governmentRoles, "landowner"]}>
                    <Suspense fallback={<PageLoading />}>
                      <NotificationsPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="projects/:projectId/edit"
                element={
                  <RequireRole
                    roles={[
                      "super_admin",
                      "central_government_officer",
                      "state_government_officer",
                      "district_collector",
                      "land_acquisition_officer",
                    ]}
                  >
                    <Suspense fallback={<PageLoading />}>
                      <ProjectFormPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="account/password"
                element={
                  <Suspense fallback={<PageLoading />}>
                    <ChangePasswordPage />
                  </Suspense>
                }
              />
              <Route
                path="admin/users"
                element={
                  <RequireRole roles={ROLE_ADMIN}>
                    <Suspense fallback={<PageLoading />}>
                      <AccountManagementPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="admin/roles"
                element={
                  <RequireRole roles={["super_admin"]}>
                    <Suspense fallback={<PageLoading />}>
                      <RolePermissionsPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="admin/audit"
                element={
                  <RequireRole roles={["super_admin"]}>
                    <Suspense fallback={<PageLoading />}>
                      <WorkflowAuditPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="admin/settings"
                element={
                  <RequireRole roles={["super_admin"]}>
                    <Suspense fallback={<PageLoading />}>
                      <SystemSettingsPage />
                    </Suspense>
                  </RequireRole>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
