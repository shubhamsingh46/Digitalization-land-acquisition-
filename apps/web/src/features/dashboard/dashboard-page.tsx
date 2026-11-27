import {
  Activity,
  BarChart3,
  Download,
  FileBarChart,
  Layers3,
  RefreshCw,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useAuth } from "@/features/auth/use-auth";
import { ApiError } from "@/lib/api-client";
import { downloadAnalyticsReport, fetchAnalytics } from "./analytics-client";
import type { AnalyticsDashboard, AnalyticsFilters } from "./analytics.types";

const initialFilters: AnalyticsFilters = {
  state: "",
  district: "",
  projectType: "",
  projectStatus: "",
  fromDate: "",
  toDate: "",
};

const colors = ["#0f766e", "#2563eb", "#d97706", "#7c3aed", "#64748b"];
const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  color: "var(--foreground)",
  fontSize: 12,
};

function number(value: number, digits = 0) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: digits }).format(value);
}

function rupees(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
    notation: value >= 10_000_000 ? "compact" : "standard",
  }).format(value);
}

function ChartEmpty() {
  return (
    <div className="flex h-64 items-center justify-center px-5 text-center text-sm text-muted-foreground">
      No matching records for this chart.
    </div>
  );
}

function ChartCard({
  title,
  description,
  children,
  note,
}: {
  title: string;
  description: string;
  children: ReactNode;
  note?: string;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {children}
        {note && <p className="mt-3 text-xs leading-5 text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}

function Metric({
  label,
  value,
  note,
  icon: Icon,
  color,
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Activity;
  color: string;
}) {
  return (
    <Card className="min-w-0">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <span className="rounded-lg p-2" style={{ color, backgroundColor: `${color}14` }}>
            <Icon size={18} aria-hidden="true" />
          </span>
        </div>
        <p className="mt-3 truncate text-2xl font-semibold tracking-tight" title={value}>
          {value}
        </p>
        <p className="mt-1 min-h-8 text-xs leading-4 text-muted-foreground">{note}</p>
      </CardContent>
    </Card>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
      {label}
      <select
        className="h-10 min-w-36 rounded-md border border-input bg-background px-3 text-sm text-foreground"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">All</option>
        {options.map((option) => (
          <option value={option} key={option}>
            {option.replaceAll("_", " ")}
          </option>
        ))}
      </select>
    </label>
  );
}

function DashboardLoading() {
  return (
    <div className="space-y-6" aria-label="Loading analytics" aria-busy="true">
      <Skeleton className="h-24" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 12 }, (_, index) => (
          <Skeleton className="h-32" key={index} />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}

function queryMessage(error: unknown) {
  if (error instanceof ApiError && error.status === 403)
    return "Your account is not authorized to view analytics.";
  return "Analytics could not be loaded. Check your connection and try again.";
}

export function DashboardPage({
  title = "Executive analytics",
  description = "Acquisition status and operational reporting.",
  afterHeader,
}: {
  title?: string;
  description?: string;
  afterHeader?: ReactNode;
}) {
  const { state } = useAuth();
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [dashboard, setDashboard] = useState<AnalyticsDashboard | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [reportType, setReportType] = useState("projects");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchAnalytics(filters, controller.signal)
      .then(setDashboard)
      .catch((reason: unknown) => {
        if (!(reason instanceof DOMException && reason.name === "AbortError")) setError(reason);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filters]);

  function setDraft(key: keyof AnalyticsFilters, value: string) {
    setDraftFilters((current) => ({ ...current, [key]: value }));
  }

  async function exportReport() {
    setExporting(true);
    try {
      const blob = await downloadAnalyticsReport(reportType, filters);
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `${reportType}-report-demo.csv`;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
    } catch (reason) {
      setError(reason);
    } finally {
      setExporting(false);
    }
  }

  if (loading && !dashboard) return <DashboardLoading />;
  if (error && !dashboard)
    return (
      <ErrorState
        onRetry={() => {
          setError(null);
          setLoading(true);
          setFilters({ ...filters });
        }}
      />
    );
  if (!dashboard) return null;

  const { metrics, filterOptions } = dashboard;
  const options = filterOptions;
  const metricCards = [
    {
      label: "Total projects",
      value: number(metrics.totalProjects),
      note: "Active records in this filter",
      icon: BarChart3,
      color: "#0f766e",
    },
    {
      label: "Active projects",
      value: number(metrics.activeProjects),
      note: "Status: in progress",
      icon: Activity,
      color: "#2563eb",
    },
    {
      label: "Completed projects",
      value: number(metrics.completedProjects),
      note: "Status: completed",
      icon: Layers3,
      color: "#0f766e",
    },
    {
      label: "Delayed projects",
      value: number(metrics.delayedProjects),
      note: "Past expected completion date",
      icon: ShieldAlert,
      color: "#b45309",
    },
    {
      label: "Land required",
      value: `${number(metrics.totalLandRequiredAcres, 2)} ac`,
      note: "Sum of project requirements",
      icon: Layers3,
      color: "#475569",
    },
    {
      label: "Land parcels",
      value: number(metrics.totalLandParcels),
      note: "Parcels linked to selected projects",
      icon: Layers3,
      color: "#0f766e",
    },
    {
      label: "Land acquired",
      value: `${number(metrics.landAcquiredAcres, 2)} ac`,
      note: "Parcel status marked acquired",
      icon: Layers3,
      color: "#0f766e",
    },
    {
      label: "Compensation assessed",
      value: rupees(metrics.compensationAssessedInr),
      note: "Synthetic project records",
      icon: Wallet,
      color: "#7c3aed",
    },
    {
      label: "Compensation approved",
      value: rupees(metrics.compensationApprovedInr),
      note: "Approved assessment totals",
      icon: Wallet,
      color: "#0f766e",
    },
    {
      label: "Payment records (demo)",
      value: rupees(metrics.demoPaymentRecordedInr),
      note: "Not verified bank disbursements",
      icon: Wallet,
      color: "#b45309",
    },
    {
      label: "Pending approvals",
      value: number(metrics.pendingApprovals),
      note: "Workflow steps and submitted assessments",
      icon: FileBarChart,
      color: "#2563eb",
    },
    {
      label: "Rehabilitation stage",
      value: `${number(metrics.rehabilitationProgressPercent)}%`,
      note: `${number(metrics.rehabilitationCases)} configured workflow cases`,
      icon: Activity,
      color: "#7c3aed",
    },
  ];

  const filterBy = (key: keyof AnalyticsFilters, value: string) => setDraft(key, value);

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col justify-between gap-4 xl:flex-row xl:items-start">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-primary" /> NATIONAL LAND ACQUISITION & MANAGEMENT
          </div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {state.status === "authenticated" ? `Welcome, ${state.user.displayName}. ` : ""}
            {description}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="warning">DEMO DATA</Badge>
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            aria-label="Report type"
            value={reportType}
            onChange={(event) => setReportType(event.target.value)}
          >
            <option value="projects">Project report</option>
            <option value="compensation">Compensation report</option>
            <option value="districts">District report</option>
            <option value="delay-risk">Schedule risk report</option>
          </select>
          <Button variant="secondary" onClick={exportReport} disabled={exporting}>
            <Download size={16} /> {exporting ? "Preparing…" : "Export CSV"}
          </Button>
        </div>
      </header>

      {afterHeader}

      <div className="flex flex-col gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm sm:flex-row sm:items-center">
        <Badge tone="warning">DEMO</Badge>
        <p className="text-muted-foreground">
          Metrics are calculated from records in this prototype database. No government system is connected.
          Synthetic compensation records do not confirm payments.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Dashboard filters</CardTitle>
            <CardDescription>{dashboard.notes.dateFilter}</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setDraftFilters(initialFilters)}>
            Reset
          </Button>
        </CardHeader>
        <CardContent>
          <form
            className="dashboard-filter-form"
            onSubmit={(event) => {
              event.preventDefault();
              setError(null);
              setLoading(true);
              setFilters({ ...draftFilters });
            }}
          >
            <FilterSelect
              label="State"
              value={draftFilters.state}
              options={options.states}
              onChange={(value) => filterBy("state", value)}
            />
            <FilterSelect
              label="District"
              value={draftFilters.district}
              options={options.districts}
              onChange={(value) => filterBy("district", value)}
            />
            <FilterSelect
              label="Project type"
              value={draftFilters.projectType}
              options={options.projectTypes}
              onChange={(value) => filterBy("projectType", value)}
            />
            <FilterSelect
              label="Project status"
              value={draftFilters.projectStatus}
              options={options.projectStatuses}
              onChange={(value) => filterBy("projectStatus", value)}
            />
            <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
              Start date from
              <input
                className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
                type="date"
                value={draftFilters.fromDate}
                onChange={(event) => filterBy("fromDate", event.target.value)}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
              Start date to
              <input
                className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
                type="date"
                value={draftFilters.toDate}
                onChange={(event) => filterBy("toDate", event.target.value)}
              />
            </label>
            <Button type="submit">
              <RefreshCw size={15} /> Apply filters
            </Button>
          </form>
        </CardContent>
      </Card>

      {Boolean(error) && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
        >
          <span>{queryMessage(error)}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setError(null);
              setLoading(true);
              setFilters({ ...filters });
            }}
          >
            Retry
          </Button>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5" aria-label="Executive metrics">
        {metricCards.map((metric) => (
          <Metric key={metric.label} {...metric} />
        ))}
      </section>

      {metrics.totalProjects === 0 ? (
        <Card>
          <CardContent className="p-8">
            <EmptyState
              title="No matching project records"
              description="Create a project or change your filters. Charts and summaries will update from stored records."
            />
          </CardContent>
        </Card>
      ) : (
        <section className="grid min-w-0 gap-4 xl:grid-cols-2" aria-label="Analytics charts">
          <ChartCard title="Project status" description="Current status distribution">
            {dashboard.projectStatus.length ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={dashboard.projectStatus}
                    dataKey="count"
                    nameKey="status"
                    innerRadius={58}
                    outerRadius={96}
                    paddingAngle={3}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    <>
                      {dashboard.projectStatus.map((entry, index) => (
                        <Cell key={entry.status} fill={colors[index % colors.length]} />
                      ))}
                    </>
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmpty />
            )}
          </ChartCard>

          <ChartCard
            title="Acquisition progress"
            description="Acquired parcel area versus project requirement · largest 12 projects"
          >
            {dashboard.acquisitionProgress.length ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={dashboard.acquisitionProgress} margin={{ left: -18, right: 8, bottom: 36 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 5" />
                  <XAxis
                    dataKey="projectIdentifier"
                    angle={-20}
                    textAnchor="end"
                    interval={0}
                    tick={{ fill: "var(--chart-label)", fontSize: 10 }}
                  />
                  <YAxis tick={{ fill: "var(--chart-label)", fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                  <Bar
                    dataKey="requiredLandAreaAcres"
                    name="Required acres"
                    fill="#94a3b8"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="acquiredLandAreaAcres"
                    name="Acquired acres"
                    fill="#0f766e"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmpty />
            )}
          </ChartCard>

          <ChartCard title="District distribution" description="Projects by district · top 40 districts">
            {dashboard.districtDistribution.length ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart
                  data={dashboard.districtDistribution}
                  layout="vertical"
                  margin={{ left: 20, right: 24 }}
                >
                  <CartesianGrid horizontal={false} stroke="var(--chart-grid)" strokeDasharray="3 5" />
                  <XAxis type="number" tick={{ fill: "var(--chart-label)", fontSize: 11 }} />
                  <YAxis
                    dataKey="district"
                    type="category"
                    width={92}
                    tick={{ fill: "var(--chart-label)", fontSize: 11 }}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="projects" name="Projects" fill="#2563eb" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmpty />
            )}
          </ChartCard>

          <ChartCard
            title="Compensation analytics"
            description="Assessment values and synthetic demo payment records by month"
            note={dashboard.notes.compensation}
          >
            {dashboard.monthlyCompensation.length ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={dashboard.monthlyCompensation} margin={{ left: -8, right: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 5" />
                  <XAxis dataKey="month" tick={{ fill: "var(--chart-label)", fontSize: 11 }} />
                  <YAxis
                    tickFormatter={(value) => rupees(Number(value))}
                    tick={{ fill: "var(--chart-label)", fontSize: 10 }}
                  />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value) => rupees(Number(value))} />
                  <Legend />
                  <Bar dataKey="assessedInr" name="Assessed" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                  <Bar
                    dataKey="demoPaymentRecordedInr"
                    name="Demo payment record"
                    fill="#d97706"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmpty />
            )}
          </ChartCard>

          <ChartCard title="Monthly project trends" description="Projects grouped by project start month">
            {dashboard.monthlyProjects.length ? (
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={dashboard.monthlyProjects} margin={{ left: -8, right: 12 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 5" />
                  <XAxis dataKey="month" tick={{ fill: "var(--chart-label)", fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: "var(--chart-label)", fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line
                    type="monotone"
                    dataKey="projects"
                    name="Projects started"
                    stroke="#0f766e"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmpty />
            )}
          </ChartCard>

          <ChartCard
            title="Delay risk distribution"
            description="Date-based schedule indicator, not the AI prediction"
            note={dashboard.notes.scheduleRisk}
          >
            {dashboard.scheduleRisk.some((entry) => entry.count > 0) ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={dashboard.scheduleRisk.filter((entry) => entry.count > 0)}
                    dataKey="count"
                    nameKey="category"
                    innerRadius={54}
                    outerRadius={94}
                    paddingAngle={3}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    <>
                      {dashboard.scheduleRisk
                        .filter((entry) => entry.count > 0)
                        .map((entry, index) => (
                          <Cell key={entry.category} fill={colors[index % colors.length]} />
                        ))}
                    </>
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmpty />
            )}
          </ChartCard>
        </section>
      )}
      <p className="text-xs text-muted-foreground">
        Updated {new Date(dashboard.generatedAt).toLocaleString()} · Source: prototype database ·{" "}
        {dashboard.notes.rehabilitation}
      </p>
    </div>
  );
}
