import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Save } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input, Select, Textarea } from "@/components/ui/form";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/features/auth/use-auth";
import {
  ACQUISITION_STAGES,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  type Project,
  type ProjectInput,
} from "./project.types";

const today = new Date().toISOString().slice(0, 10);
const defaults: ProjectInput = {
  projectName: "",
  projectIdentifier: "",
  projectType: "highway",
  description: "",
  state: "Odisha",
  district: "",
  village: "",
  implementingAgency: "",
  projectBudget: 0,
  requiredLandAreaAcres: 1,
  projectStartDate: today,
  expectedCompletionDate: "",
  boundary: null,
  currentAcquisitionStage: "planning",
  projectStatus: "planned",
};
const label = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export function ProjectFormPage() {
  const { projectId } = useParams();
  const editing = Boolean(projectId);
  const navigate = useNavigate();
  const { state } = useAuth();
  const [values, setValues] = useState<ProjectInput>(defaults);
  const [boundaryJson, setBoundaryJson] = useState("");
  const [responsibleOfficerId, setResponsibleOfficerId] = useState("");
  const [responsibleOfficerName, setResponsibleOfficerName] = useState("");
  const [loading, setLoading] = useState(editing);
  const [failed, setFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!projectId) return;
    let active = true;
    void apiRequest<{ project: Project }>(`/projects/${projectId}`)
      .then(({ project }) => {
        if (!active) return;
        setResponsibleOfficerId(project.responsibleOfficer?.id ?? "");
        setResponsibleOfficerName(project.responsibleOfficer?.displayName ?? "");
        setBoundaryJson(project.boundary ? JSON.stringify(project.boundary, null, 2) : "");
        const {
          id: _id,
          responsibleOfficer: _officer,
          archivedAt: _archivedAt,
          createdAt: _createdAt,
          updatedAt: _updatedAt,
          ...projectValues
        } = project;
        setValues(projectValues);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  function update<K extends keyof ProjectInput>(key: K, value: ProjectInput[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (values.expectedCompletionDate <= values.projectStartDate) {
      setError("Expected completion must be after the project start date.");
      return;
    }
    setSubmitting(true);
    let boundary: ProjectInput["boundary"] = null;
    if (boundaryJson.trim()) {
      try {
        boundary = JSON.parse(boundaryJson) as ProjectInput["boundary"];
      } catch {
        setError("Project boundary must be valid GeoJSON Polygon JSON.");
        return;
      }
    }
    const body = {
      ...values,
      boundary,
      responsibleOfficer:
        responsibleOfficerId || (state.status === "authenticated" ? state.user.id : undefined),
    };
    try {
      const result = editing
        ? await apiRequest<{ project: Project }>(`/projects/${projectId}`, {
            method: "PUT",
            body: JSON.stringify(body),
          })
        : await apiRequest<{ project: Project }>("/projects", { method: "POST", body: JSON.stringify(body) });
      toast.success(editing ? "Project updated" : "Project created", {
        description: "Saved to the demonstration workspace.",
      });
      navigate(`/projects/${result.project.id}`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The project could not be saved.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading)
    return (
      <div className="dashboard-page">
        <Skeleton className="h-12 w-80" />
        <Skeleton className="h-96" />
      </div>
    );
  if (failed)
    return (
      <div className="dashboard-page">
        <ErrorState onRetry={() => window.location.reload()} />
      </div>
    );

  return (
    <div className="dashboard-page project-form-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> PROJECT REGISTER
          </div>
          <h1>{editing ? "Edit project" : "Create project"}</h1>
          <p>Record the planning, location, budget, and acquisition milestones.</p>
        </div>
        <Button variant="secondary" onClick={() => navigate(-1)}>
          <ArrowLeft size={15} /> Back
        </Button>
      </div>
      <form className="project-form" onSubmit={(event) => void submit(event)}>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Project profile</CardTitle>
              <CardDescription>
                Project identifiers should be unique in this demonstration environment.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="project-form-grid">
            <FormField label="Project name" htmlFor="project-name">
              <Input
                id="project-name"
                value={values.projectName}
                onChange={(event) => update("projectName", event.target.value)}
                minLength={3}
                maxLength={160}
                required
              />
            </FormField>
            <FormField label="Project identifier" htmlFor="project-identifier">
              <Input
                id="project-identifier"
                value={values.projectIdentifier}
                onChange={(event) => update("projectIdentifier", event.target.value.toUpperCase())}
                pattern="[A-Za-z0-9][A-Za-z0-9-]{2,39}"
                maxLength={40}
                placeholder="OD-HWY-001"
                required
              />
            </FormField>
            <FormField label="Project type" htmlFor="project-type">
              <Select
                id="project-type"
                value={values.projectType}
                onChange={(event) => update("projectType", event.target.value as ProjectInput["projectType"])}
              >
                {PROJECT_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {label(item)}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Implementing agency" htmlFor="project-agency">
              <Input
                id="project-agency"
                value={values.implementingAgency}
                onChange={(event) => update("implementingAgency", event.target.value)}
                maxLength={160}
                required
              />
            </FormField>
            <div className="project-form-full">
              <FormField label="Description" htmlFor="project-description">
                <Textarea
                  id="project-description"
                  value={values.description}
                  onChange={(event) => update("description", event.target.value)}
                  minLength={10}
                  maxLength={2000}
                  rows={4}
                  required
                />
              </FormField>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Administrative location</CardTitle>
              <CardDescription>
                Prototype location fields; no government directory lookup is configured.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="project-form-grid">
            <FormField label="State" htmlFor="project-state">
              <Input
                id="project-state"
                value={values.state}
                onChange={(event) => update("state", event.target.value)}
                maxLength={80}
                required
              />
            </FormField>
            <FormField label="District" htmlFor="project-district">
              <Input
                id="project-district"
                value={values.district}
                onChange={(event) => update("district", event.target.value)}
                maxLength={100}
                required
              />
            </FormField>
            <FormField label="Village" htmlFor="project-village">
              <Input
                id="project-village"
                value={values.village}
                onChange={(event) => update("village", event.target.value)}
                maxLength={120}
                required
              />
            </FormField>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Land and schedule</CardTitle>
              <CardDescription>
                Budget values are recorded in Indian rupees; land area is in acres.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="project-form-grid">
            <FormField label="Project budget (₹)" htmlFor="project-budget">
              <Input
                id="project-budget"
                type="number"
                min="0"
                step="1000"
                value={values.projectBudget}
                onChange={(event) => update("projectBudget", Number(event.target.value))}
                required
              />
            </FormField>
            <FormField label="Required land area (acres)" htmlFor="project-area">
              <Input
                id="project-area"
                type="number"
                min="0.01"
                step="0.01"
                value={values.requiredLandAreaAcres}
                onChange={(event) => update("requiredLandAreaAcres", Number(event.target.value))}
                required
              />
            </FormField>
            <FormField label="Start date" htmlFor="project-start">
              <Input
                id="project-start"
                type="date"
                value={values.projectStartDate}
                onChange={(event) => update("projectStartDate", event.target.value)}
                required
              />
            </FormField>
            <FormField label="Expected completion" htmlFor="project-completion">
              <Input
                id="project-completion"
                type="date"
                min={values.projectStartDate}
                value={values.expectedCompletionDate}
                onChange={(event) => update("expectedCompletionDate", event.target.value)}
                required
              />
            </FormField>
            <FormField label="Acquisition stage" htmlFor="project-stage">
              <Select
                id="project-stage"
                value={values.currentAcquisitionStage}
                onChange={(event) =>
                  update(
                    "currentAcquisitionStage",
                    event.target.value as ProjectInput["currentAcquisitionStage"],
                  )
                }
              >
                {ACQUISITION_STAGES.map((item) => (
                  <option key={item} value={item}>
                    {label(item)}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Project status" htmlFor="project-status">
              <Select
                id="project-status"
                value={values.projectStatus}
                onChange={(event) =>
                  update("projectStatus", event.target.value as ProjectInput["projectStatus"])
                }
              >
                {PROJECT_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {label(item)}
                  </option>
                ))}
              </Select>
            </FormField>
            <div className="project-form-full">
              <p className="form-hint">
                Responsible officer:{" "}
                {responsibleOfficerName ||
                  (state.status === "authenticated" ? state.user.displayName : "Signed-in officer")}
                . New projects use the creator; edits preserve the current assignment.
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Project boundary</CardTitle>
              <CardDescription>
                Optional user-supplied GeoJSON Polygon in WGS84 longitude/latitude coordinates. Do not enter
                invented or unofficial cadastral boundaries.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <FormField label="Boundary GeoJSON" htmlFor="project-boundary">
              <Textarea
                id="project-boundary"
                value={boundaryJson}
                onChange={(event) => setBoundaryJson(event.target.value)}
                rows={6}
                maxLength={1_000_000}
                placeholder='Paste a user-supplied GeoJSON Polygon geometry, e.g. { "type": "Polygon", "coordinates": [...] }'
                spellCheck={false}
              />
            </FormField>
            <p className="form-hint">Leave blank when no verified boundary dataset is available.</p>
          </CardContent>
        </Card>
        {error && (
          <p className="auth-inline-error" role="alert">
            {error}
          </p>
        )}
        <div className="project-form-actions">
          <Link to="/projects" className="text-link">
            Cancel
          </Link>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              "Saving…"
            ) : (
              <>
                <Save size={15} /> {editing ? "Save changes" : "Create project"}
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
