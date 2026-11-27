import { useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Bell,
  ClipboardCheck,
  FileText,
  House,
  Layers3,
  Map,
  Settings2,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { Link, Navigate } from "react-router";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "./use-auth";
import { ROLE_LABELS, type AuthUser, type Role } from "./auth.types";
import { DashboardPage } from "@/features/dashboard/dashboard-page";
import { apiRequest } from "@/lib/api-client";

type Shortcut = { label: string; to: string; description: string; icon: typeof House };

const shortcuts: Record<Role, Shortcut[]> = {
  super_admin: [
    {
      label: "All projects",
      to: "/projects",
      description: "Review and manage acquisition projects.",
      icon: ClipboardCheck,
    },
    {
      label: "Land parcels",
      to: "/parcels",
      description: "Open parcel inventory and map tools.",
      icon: Layers3,
    },
    {
      label: "Compensation",
      to: "/compensation",
      description: "Review assessments and demo records.",
      icon: Wallet,
    },
    {
      label: "Analytics & reports",
      to: "/analytics",
      description: "Explore system-wide demo metrics.",
      icon: BarChart3,
    },
    {
      label: "Users & roles",
      to: "/admin/users",
      description: "Provision accounts and manage access.",
      icon: Users,
    },
    {
      label: "Role permissions",
      to: "/admin/roles",
      description: "Review the current role policy matrix.",
      icon: ShieldCheck,
    },
    {
      label: "Workflow audit",
      to: "/admin/audit",
      description: "Review recent workflow audit events.",
      icon: Activity,
    },
    {
      label: "System settings",
      to: "/admin/settings",
      description: "Check deployment-managed configuration.",
      icon: Settings2,
    },
  ],
  central_government_officer: [
    {
      label: "National projects",
      to: "/projects",
      description: "Review acquisition projects across the system.",
      icon: ClipboardCheck,
    },
    {
      label: "Pending approvals",
      to: "/workflow/pending",
      description: "Review workflow items awaiting action.",
      icon: ClipboardCheck,
    },
    {
      label: "Reports",
      to: "/analytics",
      description: "Filter and export project reports.",
      icon: BarChart3,
    },
    { label: "User access", to: "/admin/users", description: "Review account access status.", icon: Users },
  ],
  state_government_officer: [
    {
      label: "Projects",
      to: "/projects",
      description: "Review acquisition projects and progress.",
      icon: ClipboardCheck,
    },
    {
      label: "Pending approvals",
      to: "/workflow/pending",
      description: "Review workflow items awaiting action.",
      icon: ClipboardCheck,
    },
    { label: "Compensation", to: "/compensation", description: "Review compensation records.", icon: Wallet },
    {
      label: "Reports",
      to: "/analytics",
      description: "Filter reports by state and district.",
      icon: BarChart3,
    },
  ],
  district_collector: [
    {
      label: "District projects",
      to: "/projects",
      description: "Review projects and acquisition progress.",
      icon: ClipboardCheck,
    },
    {
      label: "Approvals",
      to: "/workflow/pending",
      description: "Review pending district workflow items.",
      icon: ClipboardCheck,
    },
    {
      label: "Land acquisition",
      to: "/landowners",
      description: "Review landowner and parcel records.",
      icon: Layers3,
    },
    {
      label: "Compensation",
      to: "/compensation",
      description: "Review assessment and approval status.",
      icon: Wallet,
    },
    { label: "Reports", to: "/analytics", description: "Filter reports by district.", icon: BarChart3 },
  ],
  land_acquisition_officer: [
    {
      label: "Projects",
      to: "/projects",
      description: "Manage acquisition project records.",
      icon: ClipboardCheck,
    },
    { label: "Land parcels", to: "/parcels", description: "Review survey and parcel status.", icon: Map },
    {
      label: "Landowners",
      to: "/landowners",
      description: "Maintain protected landowner records.",
      icon: Users,
    },
    {
      label: "Approvals",
      to: "/workflow/pending",
      description: "Review assigned workflow items.",
      icon: ClipboardCheck,
    },
    {
      label: "Compensation",
      to: "/compensation",
      description: "Assess and approve compensation.",
      icon: Wallet,
    },
    {
      label: "Documents",
      to: "/documents",
      description: "Review protected project documents.",
      icon: FileText,
    },
    {
      label: "Analytics",
      to: "/analytics",
      description: "Review acquisition and schedule reports.",
      icon: BarChart3,
    },
  ],
  field_officer: [
    {
      label: "Assigned projects",
      to: "/projects",
      description: "Open project records available to your role.",
      icon: ClipboardCheck,
    },
    {
      label: "Land parcels",
      to: "/parcels",
      description: "Review and update field parcel information.",
      icon: Map,
    },
    {
      label: "Pending approvals",
      to: "/workflow/pending",
      description: "Review assigned field workflow items.",
      icon: ClipboardCheck,
    },
    {
      label: "Notifications",
      to: "/notifications",
      description: "Read project and workflow updates.",
      icon: Bell,
    },
  ],
  project_implementing_agency: [
    {
      label: "Agency projects",
      to: "/projects",
      description: "Review implementing project records.",
      icon: ClipboardCheck,
    },
    {
      label: "Land parcels",
      to: "/parcels",
      description: "Review parcel progress for your projects.",
      icon: Map,
    },
    {
      label: "Workflow",
      to: "/workflow/pending",
      description: "Review workflow items available to your role.",
      icon: ClipboardCheck,
    },
    {
      label: "Notifications",
      to: "/notifications",
      description: "Read project and workflow updates.",
      icon: Bell,
    },
  ],
  landowner: [
    { label: "My land", to: "/my-land", description: "View parcels linked to your account.", icon: Map },
    {
      label: "My compensation",
      to: "/compensation",
      description: "Review compensation records linked to you.",
      icon: Wallet,
    },
    {
      label: "Documents",
      to: "/documents",
      description: "View documents linked to your account.",
      icon: FileText,
    },
    { label: "Notifications", to: "/notifications", description: "Read acquisition updates.", icon: Bell },
    {
      label: "My profile",
      to: "/settings",
      description: "Review account information and security.",
      icon: House,
    },
  ],
};

const analyticsRoles = new Set<Role>([
  "super_admin",
  "central_government_officer",
  "state_government_officer",
  "district_collector",
  "land_acquisition_officer",
]);

const dashboardCopy: Record<Role, { title: string; description: string }> = {
  super_admin: {
    title: "Super Administrator dashboard",
    description: "System-wide acquisition statistics, account access, audit events, and reports.",
  },
  central_government_officer: {
    title: "Central Government dashboard",
    description: "National oversight of projects, approvals, compensation, and reporting.",
  },
  state_government_officer: {
    title: "State Government dashboard",
    description: "Acquisition progress and reports. Use the filters to select the relevant state.",
  },
  district_collector: {
    title: "District Collector dashboard",
    description: "Project, approval, and compensation oversight. Use the filters to select your district.",
  },
  land_acquisition_officer: {
    title: "Land Acquisition Officer dashboard",
    description: "Operational acquisition, parcel, compensation, and workflow monitoring.",
  },
  field_officer: {
    title: "Field Officer dashboard",
    description: "Field project, parcel, and approval work available to your account.",
  },
  project_implementing_agency: {
    title: "Implementing Agency dashboard",
    description: "Project and workflow workspaces available to your agency account.",
  },
  landowner: {
    title: "Landowner dashboard",
    description: "Your linked land records, compensation, documents, and notifications.",
  },
};

function ShortcutGrid({ items }: { items: Shortcut[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map(({ label, to, description, icon: Icon }) => (
        <Link
          className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          key={to}
          to={to}
        >
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardContent className="flex h-full items-start gap-3 p-4">
              <span className="rounded-lg bg-primary/10 p-2 text-primary">
                <Icon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="flex items-center justify-between gap-2 text-sm">
                  {label}
                  <ArrowUpRight size={14} className="shrink-0 text-muted-foreground" />
                </strong>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{description}</span>
              </span>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}

function AdminTools({ user }: { user: AuthUser }) {
  const [counts, setCounts] = useState<{ total: number; pending: number } | null>(null);
  useEffect(() => {
    let active = true;
    apiRequest<{ users: AuthUser[] }>("/auth/users")
      .then(({ users }) => {
        if (active)
          setCounts({
            total: users.length,
            pending: users.filter((item) => item.status === "pending").length,
          });
      })
      .catch(() => {
        if (active) setCounts(null);
      });
    return () => {
      active = false;
    };
  }, [user.id]);

  return (
    <section aria-label="Administrator tools" className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Administration</h2>
          <p className="text-sm text-muted-foreground">
            Shortcuts to account, policy, audit, and system controls.
          </p>
        </div>
        <Link className="text-sm font-medium text-primary hover:underline" to="/admin/users">
          Manage accounts
        </Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Registered accounts</CardDescription>
            <CardTitle>{counts?.total ?? "—"}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {counts ? `${counts.pending} awaiting activation` : "Account summary unavailable"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Dashboard data</CardDescription>
            <CardTitle>Demo records</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Metrics below use the configured prototype database.
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Access policy</CardDescription>
            <CardTitle>8 roles</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Role permissions are enforced by the API.
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Audit coverage</CardDescription>
            <CardTitle>Workflow events</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            The audit view lists recorded workflow changes.
          </CardContent>
        </Card>
      </div>
      <ShortcutGrid items={shortcuts.super_admin.slice(4)} />
    </section>
  );
}

function RoleLanding({ role }: { role: Role }) {
  const copy = dashboardCopy[role];
  return (
    <div className="dashboard-page space-y-6">
      <header className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" />
            {ROLE_LABELS[role].toUpperCase()} WORKSPACE
          </div>
          <h1>{copy.title}</h1>
          <p>{copy.description}</p>
        </div>
      </header>
      <div className="demo-banner">
        <span className="demo-label">ROLE ACCESS</span>
        <span>
          Available workspaces and API actions follow the role on your active account. No role is selected in
          the browser.
        </span>
      </div>
      <section className="space-y-3" aria-label={`${ROLE_LABELS[role]} workspaces`}>
        <div>
          <h2 className="text-base font-semibold">Your workspaces</h2>
          <p className="text-sm text-muted-foreground">Open a module available to your account.</p>
        </div>
        <ShortcutGrid items={shortcuts[role]} />
      </section>
    </div>
  );
}

export function RoleDashboard() {
  const { state } = useAuth();
  if (state.status !== "authenticated") return <Navigate to="/login" replace />;
  const { role } = state.user;
  const copy = dashboardCopy[role];
  if (!analyticsRoles.has(role)) return <RoleLanding role={role} />;
  return (
    <DashboardPage
      title={copy.title}
      description={copy.description}
      afterHeader={
        role === "super_admin" ? <AdminTools user={state.user} /> : <ShortcutGrid items={shortcuts[role]} />
      }
    />
  );
}
