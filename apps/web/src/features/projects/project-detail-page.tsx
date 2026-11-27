import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Archive, CalendarDays, MapPin, Pencil, Wallet } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { useAuth } from "@/features/auth/use-auth";
import { apiRequest } from "@/lib/api-client";
import { ParcelTable } from "./parcel-table";
import type { Project } from "./project.types";
import { WorkflowTimeline } from "@/features/workflow/workflow-timeline";
import { ParcelMap } from "@/features/gis/parcel-map";

const label = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export function ProjectDetailPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { state } = useAuth();
  const role = state.status === "authenticated" ? state.user.role : "landowner";
  const canEdit = [
    "super_admin",
    "central_government_officer",
    "state_government_officer",
    "district_collector",
    "land_acquisition_officer",
  ].includes(role);
  const canManageOwners = [
    "super_admin",
    "central_government_officer",
    "state_government_officer",
    "district_collector",
    "land_acquisition_officer",
  ].includes(role);
  const canArchive = [
    "super_admin",
    "central_government_officer",
    "state_government_officer",
    "district_collector",
  ].includes(role);
  const canAddParcel = [
    "super_admin",
    "central_government_officer",
    "state_government_officer",
    "district_collector",
    "land_acquisition_officer",
    "field_officer",
  ].includes(role);
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const loadProject = useCallback(async () => {
    if (!projectId) return;
    setFailed(false);
    try {
      const result = await apiRequest<{ project: Project }>(`/projects/${projectId}`);
      setProject(result.project);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadProject(), 0);
    return () => window.clearTimeout(timer);
  }, [loadProject]);

  async function archiveProject() {
    if (
      !projectId ||
      !window.confirm("Archive this project? It will be hidden from the active project register.")
    )
      return;
    try {
      await apiRequest(`/projects/${projectId}/archive`, { method: "POST" });
      toast.success("Project archived");
      navigate("/projects");
    } catch (requestError) {
      toast.error("Could not archive project", {
        description: requestError instanceof Error ? requestError.message : undefined,
      });
    }
  }

  if (loading)
    return (
      <div className="dashboard-page">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-36" />
        <Skeleton className="h-72" />
      </div>
    );
  if (failed || !project)
    return (
      <div className="dashboard-page">
        <ErrorState
          onRetry={() => {
            setLoading(true);
            void loadProject();
          }}
        />
      </div>
    );

  return (
    <div className="dashboard-page project-detail-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> {project.projectIdentifier}
          </div>
          <h1>{project.projectName}</h1>
          <p>{project.description}</p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => navigate(-1)}>
            <ArrowLeft size={15} /> Back
          </Button>
          {canEdit && !project.archivedAt && (
            <Button variant="secondary" onClick={() => navigate(`/projects/${project.id}/edit`)}>
              <Pencil size={15} /> Edit project
            </Button>
          )}
          {canArchive && !project.archivedAt && (
            <Button variant="danger" onClick={() => void archiveProject()}>
              <Archive size={15} /> Archive
            </Button>
          )}
        </div>
      </div>
      <div className="demo-banner">
        <span className="demo-label">DEMO RECORD</span>
        <span>Project planning information uses synthetic demonstration records.</span>
      </div>
      <div className="project-detail-grid">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Project status</CardTitle>
              <CardDescription>Current acquisition progress</CardDescription>
            </div>
            <Badge
              tone={
                project.projectStatus === "completed"
                  ? "success"
                  : project.projectStatus === "on_hold"
                    ? "warning"
                    : "info"
              }
            >
              {label(project.projectStatus)}
            </Badge>
          </CardHeader>
          <CardContent className="project-stage-card">
            <strong>{label(project.currentAcquisitionStage)}</strong>
            <span>Acquisition stage</span>
            <div className="project-stage-track">
              <span
                style={{
                  width: `${Math.round(((["planning", "notification", "survey", "valuation", "award", "compensation", "possession", "rehabilitation", "completed"].indexOf(project.currentAcquisitionStage) + 1) / 9) * 100)}%`,
                }}
              />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Land and budget</CardTitle>
              <CardDescription>Project planning estimates</CardDescription>
            </div>
            <Wallet size={18} className="project-detail-icon" />
          </CardHeader>
          <CardContent className="project-key-values">
            <div>
              <span>Required area</span>
              <strong>{project.requiredLandAreaAcres.toLocaleString("en-IN")} acres</strong>
            </div>
            <div>
              <span>Project budget</span>
              <strong>₹{project.projectBudget.toLocaleString("en-IN")}</strong>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Location</CardTitle>
              <CardDescription>Administrative project location</CardDescription>
            </div>
            <MapPin size={18} className="project-detail-icon" />
          </CardHeader>
          <CardContent className="project-key-values">
            <div>
              <span>State / district</span>
              <strong>
                {project.state} · {project.district}
              </strong>
            </div>
            <div>
              <span>Village</span>
              <strong>{project.village}</strong>
            </div>
            <div>
              <span>Implementing agency</span>
              <strong>{project.implementingAgency}</strong>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Schedule</CardTitle>
              <CardDescription>Planned timeline</CardDescription>
            </div>
            <CalendarDays size={18} className="project-detail-icon" />
          </CardHeader>
          <CardContent className="project-key-values">
            <div>
              <span>Start date</span>
              <strong>
                {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(
                  new Date(project.projectStartDate),
                )}
              </strong>
            </div>
            <div>
              <span>Expected completion</span>
              <strong>
                {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(
                  new Date(project.expectedCompletionDate),
                )}
              </strong>
            </div>
            <div>
              <span>Responsible officer</span>
              <strong>{project.responsibleOfficer?.displayName ?? "Not assigned"}</strong>
            </div>
          </CardContent>
        </Card>
      </div>
      <WorkflowTimeline projectId={project.id} responsibleOfficerId={project.responsibleOfficer?.id} />
      <ParcelMap
        key={project.id}
        fixedProjectId={project.id}
        initialDistrict={project.district}
        initialVillage={project.village}
      />
      <ParcelTable projectId={project.id} allowCreate={canAddParcel && !project.archivedAt} />
      <p className="dashboard-footnote">
        {canManageOwners && (
          <>
            <Link to="/landowners" className="text-link">
              Manage landowner records
            </Link>{" "}
            from the protected landowner workspace.{" "}
          </>
        )}
        Personal contact data does not appear in parcel listings.
      </p>
    </div>
  );
}
