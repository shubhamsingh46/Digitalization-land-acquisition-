import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { FormField, Input, Select, Textarea } from "@/components/ui/form";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";
import { ACQUISITION_STATUSES, LAND_CLASSIFICATIONS, type PageResult, type Parcel } from "./project.types";

const label = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const statusTone = (value: string) =>
  value === "acquired" || value === "paid"
    ? "success"
    : value === "disputed"
      ? "danger"
      : value === "identified" || value === "not_assessed"
        ? "neutral"
        : "warning";

function ParcelCreateDialog({ projectId, onCreated }: { projectId: string; onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [geometryJson, setGeometryJson] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    const body = {
      parcelIdentifier: String(form.get("parcelIdentifier")),
      surveyNumber: String(form.get("surveyNumber")),
      village: String(form.get("village")),
      district: String(form.get("district")),
      landAreaAcres: Number(form.get("landAreaAcres")),
      landClassification: String(form.get("landClassification")),
      acquisitionStatus: "identified",
      compensationStatus: "not_assessed",
      geometry: null as Parcel["geometry"],
    };
    const geometryValue = String(form.get("geometry") ?? "").trim();
    if (geometryValue) {
      try {
        body.geometry = JSON.parse(geometryValue) as Parcel["geometry"];
      } catch {
        setError("Parcel geometry must be valid GeoJSON geometry JSON.");
        setSaving(false);
        return;
      }
    }
    try {
      await apiRequest(`/projects/${projectId}/parcels`, { method: "POST", body: JSON.stringify(body) });
      toast.success("Parcel added");
      setOpen(false);
      onCreated();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not add parcel.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog
      trigger={
        <Button onClick={() => setOpen(true)}>
          <Plus size={15} /> Add parcel
        </Button>
      }
      title="Add land parcel"
      description="Create a synthetic parcel record for this project. Link landowners from the protected landowner workspace."
      open={open}
      onOpenChange={setOpen}
      footer={
        <>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="parcel-create-form" disabled={saving}>
            {saving ? "Saving…" : "Add parcel"}
          </Button>
        </>
      }
    >
      <form id="parcel-create-form" className="project-form-grid" onSubmit={(event) => void submit(event)}>
        <FormField label="Parcel identifier" htmlFor="parcel-id">
          <Input
            id="parcel-id"
            name="parcelIdentifier"
            placeholder="PCL-001"
            pattern="[A-Za-z0-9][A-Za-z0-9-]{1,59}"
            required
          />
        </FormField>
        <FormField label="Survey number" htmlFor="survey-number">
          <Input id="survey-number" name="surveyNumber" maxLength={80} required />
        </FormField>
        <FormField label="Village" htmlFor="parcel-village">
          <Input id="parcel-village" name="village" maxLength={120} required />
        </FormField>
        <FormField label="District" htmlFor="parcel-district">
          <Input id="parcel-district" name="district" maxLength={100} required />
        </FormField>
        <FormField label="Area (acres)" htmlFor="parcel-area">
          <Input id="parcel-area" name="landAreaAcres" type="number" min="0.001" step="0.001" required />
        </FormField>
        <FormField label="Land classification" htmlFor="parcel-class">
          <Select id="parcel-class" name="landClassification">
            {LAND_CLASSIFICATIONS.map((value) => (
              <option value={value} key={value}>
                {label(value)}
              </option>
            ))}
          </Select>
        </FormField>
        <div className="project-form-full">
          <FormField label="Parcel geometry (optional GeoJSON)" htmlFor="parcel-geometry">
            <Textarea
              id="parcel-geometry"
              name="geometry"
              value={geometryJson}
              onChange={(event) => setGeometryJson(event.target.value)}
              rows={4}
              maxLength={1_000_000}
              placeholder='Paste a user-supplied Point or Polygon geometry, e.g. { "type": "Point", "coordinates": [longitude, latitude] }'
              spellCheck={false}
            />
          </FormField>
          <p className="form-hint">
            Use verified or clearly labeled demo geometry in WGS84 longitude/latitude order.
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setGeometryJson(JSON.stringify({ type: "Point", coordinates: [0, 0] }, null, 2))}
          >
            Insert synthetic Null Island demo point
          </Button>
          <p className="form-hint">
            This sample is at 0°, 0° and is not in Odisha or an actual parcel location.
          </p>
        </div>
        {error && (
          <p className="auth-inline-error project-form-full" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

export function ParcelTable({
  projectId,
  allowCreate = false,
}: {
  projectId?: string;
  allowCreate?: boolean;
}) {
  const [items, setItems] = useState<Parcel[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");

  const loadParcels = useCallback(async () => {
    setFailed(false);
    const params = new URLSearchParams({ page: "1", pageSize: "100", sortOrder: "asc" });
    if (projectId) params.set("projectId", projectId);
    if (query.trim()) params.set("q", query.trim());
    if (status) params.set("acquisitionStatus", status);
    try {
      const result = await apiRequest<PageResult<Parcel>>(`/parcels?${params.toString()}`);
      setItems(result.items);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [projectId, query, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadParcels(), 0);
    return () => window.clearTimeout(timer);
  }, [loadParcels]);

  const columns: Column<Parcel>[] = [
    {
      key: "parcel",
      header: "Parcel / survey",
      render: (parcel) => (
        <span className="project-title-link">
          <strong>{parcel.parcelIdentifier}</strong>
          <small>Survey {parcel.surveyNumber}</small>
        </span>
      ),
    },
    ...(!projectId
      ? [
          {
            key: "project",
            header: "Project",
            render: (parcel: Parcel) => (
              <span className="muted-cell">{parcel.project?.projectName ?? "—"}</span>
            ),
          },
        ]
      : []),
    {
      key: "village",
      header: "Village / district",
      render: (parcel) => (
        <span className="muted-cell">
          {parcel.village}, {parcel.district}
        </span>
      ),
    },
    {
      key: "area",
      header: "Area",
      align: "right",
      render: (parcel) => (
        <span className="muted-cell">{parcel.landAreaAcres.toLocaleString("en-IN")} ac</span>
      ),
    },
    {
      key: "classification",
      header: "Class",
      render: (parcel) => <span className="muted-cell">{label(parcel.landClassification)}</span>,
    },
    {
      key: "acquisition",
      header: "Acquisition",
      render: (parcel) => (
        <Badge tone={statusTone(parcel.acquisitionStatus)}>{label(parcel.acquisitionStatus)}</Badge>
      ),
    },
    {
      key: "compensation",
      header: "Compensation",
      render: (parcel) => (
        <Badge tone={statusTone(parcel.compensationStatus)}>{label(parcel.compensationStatus)}</Badge>
      ),
    },
    {
      key: "owners",
      header: "Owners",
      align: "right",
      render: (parcel) => <span className="muted-cell">{parcel.ownerCount}</span>,
    },
  ];

  return (
    <Card className="project-list-card">
      <CardHeader>
        <div>
          <CardTitle>{projectId ? "Project parcels" : "Land parcel register"}</CardTitle>
          <CardDescription>
            Landowner names and contact details are withheld from parcel records.
          </CardDescription>
        </div>
        {projectId && allowCreate && (
          <ParcelCreateDialog
            projectId={projectId}
            onCreated={() => {
              setLoading(true);
              void loadParcels();
            }}
          />
        )}
      </CardHeader>
      <CardContent>
        <div className="project-filters parcel-filters">
          <label className="project-search">
            <Search size={15} />
            <Input
              aria-label="Search parcels"
              placeholder="Search parcel, survey, village..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <Select
            aria-label="Filter by acquisition status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All acquisition statuses</option>
            {ACQUISITION_STATUSES.map((value) => (
              <option key={value} value={value}>
                {label(value)}
              </option>
            ))}
          </Select>
        </div>
        {loading ? (
          <div className="project-skeleton">
            <Skeleton className="h-10" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : failed ? (
          <ErrorState
            onRetry={() => {
              setLoading(true);
              void loadParcels();
            }}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title="No parcel records"
            description="Add synthetic parcels to an active project to see them here."
          />
        ) : (
          <DataTable columns={columns} rows={items} caption="Land parcel records" />
        )}
      </CardContent>
    </Card>
  );
}
