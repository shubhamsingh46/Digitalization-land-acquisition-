import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useAuth } from "@/features/auth/use-auth";
import { apiRequest } from "@/lib/api-client";
import { PROJECT_STATUSES, PROJECT_TYPES, type PageResult, type Project } from "./project.types";

const statusTone = (status: string) =>
  status === "completed"
    ? "success"
    : status === "on_hold"
      ? "warning"
      : status === "cancelled"
        ? "danger"
        : "info";
const formatLabel = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export function ProjectListPage() {
  const { state } = useAuth();
  const role = state.status === "authenticated" ? state.user.role : "landowner";
  const canCreate = [
    "super_admin",
    "central_government_officer",
    "state_government_officer",
    "district_collector",
    "land_acquisition_officer",
  ].includes(role);
  const [items, setItems] = useState<Project[]>([]);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState({ total: 0, totalPages: 0 });
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [district, setDistrict] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const loadProjects = useCallback(async () => {
    setFailed(false);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "10",
      sortBy,
      sortOrder,
    });
    if (query.trim()) params.set("q", query.trim());
    if (status) params.set("projectStatus", status);
    if (type) params.set("projectType", type);
    if (district.trim()) params.set("district", district.trim());
    try {
      const result = await apiRequest<PageResult<Project>>(`/projects?${params.toString()}`);
      setItems(result.items);
      setPageInfo({ total: result.total, totalPages: result.totalPages });
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [page, query, status, type, district, sortBy, sortOrder]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadProjects(), 0);
    return () => window.clearTimeout(timer);
  }, [loadProjects]);

  const columns: Column<Project>[] = [
    {
      key: "project",
      header: "Project",
      render: (project) => (
        <Link className="project-title-link" to={`/projects/${project.id}`}>
          <strong>{project.projectName}</strong>
          <small>
            {project.projectIdentifier} · {project.district}
          </small>
        </Link>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (project) => <span className="muted-cell">{formatLabel(project.projectType)}</span>,
    },
    {
      key: "stage",
      header: "Current stage",
      render: (project) => <span className="muted-cell">{formatLabel(project.currentAcquisitionStage)}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (project) => (
        <Badge tone={statusTone(project.projectStatus)}>{formatLabel(project.projectStatus)}</Badge>
      ),
    },
    {
      key: "area",
      header: "Required area",
      align: "right",
      render: (project) => (
        <span className="muted-cell">{project.requiredLandAreaAcres.toLocaleString("en-IN")} ac</span>
      ),
    },
  ];

  return (
    <div className="dashboard-page projects-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> DEMO ACQUISITION PORTFOLIO
          </div>
          <h1>Acquisition projects</h1>
          <p>Plan, search, and monitor land acquisition projects across the Odisha prototype.</p>
        </div>
        {canCreate && (
          <Link className="button project-create-link" to="/projects/new">
            <Plus size={15} /> New project
          </Link>
        )}
      </div>
      <div className="demo-banner">
        <span className="demo-label">SYNTHETIC DATA</span>
        <span>Only demonstration records belong in this prototype. No government systems are connected.</span>
      </div>
      <Card className="project-list-card">
        <CardHeader>
          <div>
            <CardTitle>Project register</CardTitle>
            <CardDescription>
              {pageInfo.total} active records · Search and filters apply to the full register
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Sort direction: ${sortOrder === "desc" ? "descending" : "ascending"}`}
            onClick={() => setSortOrder((current) => (current === "asc" ? "desc" : "asc"))}
          >
            {sortOrder === "desc" ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
            {sortOrder === "desc" ? "Descending" : "Ascending"}
          </Button>
        </CardHeader>
        <CardContent>
          <div className="project-filters">
            <label className="project-search">
              <Search size={15} />
              <Input
                aria-label="Search projects"
                placeholder="Search name, ID, village..."
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <Select
              aria-label="Filter by project status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {PROJECT_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {formatLabel(item)}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by project type"
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All project types</option>
              {PROJECT_TYPES.map((item) => (
                <option key={item} value={item}>
                  {formatLabel(item)}
                </option>
              ))}
            </Select>
            <Input
              aria-label="Filter by district"
              placeholder="District"
              value={district}
              onChange={(event) => {
                setDistrict(event.target.value);
                setPage(1);
              }}
            />
            <Select
              aria-label="Sort projects by"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
            >
              <option value="createdAt">Recently added</option>
              <option value="projectName">Project name</option>
              <option value="projectBudget">Project budget</option>
              <option value="expectedCompletionDate">Completion date</option>
              <option value="projectStatus">Project status</option>
            </Select>
          </div>
          {loading ? (
            <div className="project-skeleton">
              <Skeleton className="h-10" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : failed ? (
            <ErrorState
              onRetry={() => {
                setLoading(true);
                void loadProjects();
              }}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="No matching projects"
              description="Adjust your filters or create a synthetic demonstration project."
              action={
                canCreate ? (
                  <Link className="button project-create-link" to="/projects/new">
                    <Plus size={15} /> Create project
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <DataTable columns={columns} rows={items} caption="Acquisition projects" />
          )}
          <div className="pagination-bar">
            <span>
              {pageInfo.total
                ? `Showing ${(page - 1) * 10 + 1}–${Math.min(page * 10, pageInfo.total)} of ${pageInfo.total}`
                : "No records"}
            </span>
            <div>
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => current - 1)}
              >
                <ChevronLeft size={14} /> Previous
              </Button>
              <span>
                Page {page} of {Math.max(pageInfo.totalPages, 1)}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= pageInfo.totalPages || loading}
                onClick={() => setPage((current) => current + 1)}
              >
                Next <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
