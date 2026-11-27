import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Download, FileText, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { FormField, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/features/auth/use-auth";
import type { Project, Parcel, Landowner, PageResult } from "@/features/projects/project.types";

type ManagedDocument = {
  id: string;
  projectId: string;
  parcelId: string | null;
  landownerId: string | null;
  category: string;
  title: string;
  description: string;
  status: "uploaded" | "under_review" | "verified" | "rejected";
  reviewNote: string;
  version: number;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};
const categories = [
  "identity_proof",
  "title_deed",
  "survey",
  "assessment",
  "notification",
  "agreement",
  "other",
] as const;
const label = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const statusTone = (status: string) =>
  status === "verified"
    ? "success"
    : status === "rejected"
      ? "danger"
      : status === "under_review"
        ? "warning"
        : "neutral";

export function DocumentsPage() {
  const { state } = useAuth();
  const user = state.status === "authenticated" ? state.user : null;
  const canUpload = [
    "super_admin",
    "central_government_officer",
    "state_government_officer",
    "district_collector",
    "land_acquisition_officer",
    "field_officer",
  ].includes(user?.role ?? "");
  const canReview = [
    "super_admin",
    "central_government_officer",
    "state_government_officer",
    "district_collector",
    "land_acquisition_officer",
  ].includes(user?.role ?? "");
  const canLinkOwner = canReview;
  const [documents, setDocuments] = useState<ManagedDocument[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [owners, setOwners] = useState<Landowner[]>([]);
  const [projectId, setProjectId] = useState("");
  const [parcelId, setParcelId] = useState("");
  const [landownerId, setLandownerId] = useState("");
  const [category, setCategory] = useState<(typeof categories)[number]>("other");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [previousDocumentId, setPreviousDocumentId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const result = await apiRequest<{ items: ManagedDocument[] }>("/documents");
      setDocuments(result.items);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    if (!canUpload) return;
    const timer = window.setTimeout(() => {
      void Promise.all([
        apiRequest<PageResult<Project>>("/projects?pageSize=100"),
        apiRequest<PageResult<Parcel>>("/parcels?pageSize=100"),
      ])
        .then(async ([projectResult, parcelResult]) => {
          setProjects(projectResult.items);
          setParcels(parcelResult.items);
          if (canLinkOwner) {
            const ownerResult = await apiRequest<PageResult<Landowner>>("/landowners?pageSize=100");
            setOwners(ownerResult.items);
          }
        })
        .catch(() => toast.error("Some upload references could not be loaded"));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [canLinkOwner, canUpload]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!file) {
      toast.error("Choose a PDF, PNG, or JPEG file");
      return;
    }
    const data = new FormData();
    data.set("file", file);
    data.set("projectId", projectId);
    data.set("category", category);
    data.set("title", title);
    data.set("description", description);
    if (parcelId) data.set("parcelId", parcelId);
    if (landownerId) data.set("landownerId", landownerId);
    if (previousDocumentId) data.set("previousDocumentId", previousDocumentId);
    setSaving(true);
    try {
      await apiRequest<{ document: ManagedDocument }>("/documents", { method: "POST", body: data });
      toast.success("Document uploaded to private storage");
      setTitle("");
      setDescription("");
      setFile(null);
      setPreviousDocumentId("");
      form.reset();
      await load();
    } catch (error) {
      toast.error("Document upload failed", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  }
  async function download(item: ManagedDocument) {
    try {
      const response = await fetch(`/api/v1/documents/${item.id}/download`, {
        credentials: "include",
        headers: { Accept: item.mimeType },
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error?.message ?? "Download was denied.");
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = item.originalName;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      toast.error("Could not download this document", {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  }
  async function review(item: ManagedDocument, status: "verified" | "rejected") {
    try {
      const result = await apiRequest<{ document: ManagedDocument }>(`/documents/${item.id}/review`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          note:
            status === "rejected"
              ? "Please provide a clearer or complete document."
              : "Verified by authorized reviewer.",
        }),
      });
      setDocuments((items) =>
        items.map((document) => (document.id === item.id ? result.document : document)),
      );
      toast.success(status === "verified" ? "Document marked verified" : "Document returned for correction");
    } catch (error) {
      toast.error("Review could not be saved", {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  }

  const columns: Column<ManagedDocument>[] = [
    {
      key: "title",
      header: "Document",
      render: (item) => (
        <div>
          <strong>{item.title}</strong>
          <small className="block text-muted-foreground">
            {item.originalName} · v{item.version}
          </small>
        </div>
      ),
    },
    { key: "category", header: "Category", render: (item) => label(item.category) },
    {
      key: "status",
      header: "Status",
      render: (item) => (
        <div>
          <Badge tone={statusTone(item.status)}>{label(item.status)}</Badge>
          {item.reviewNote && <small className="mt-1 block text-muted-foreground">{item.reviewNote}</small>}
        </div>
      ),
    },
    { key: "size", header: "Size", render: (item) => `${(item.sizeBytes / 1024 / 1024).toFixed(2)} MB` },
    {
      key: "actions",
      header: "Actions",
      render: (item) => (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void download(item)}>
            <Download size={14} /> Download
          </Button>
          {canReview && ["uploaded", "under_review"].includes(item.status) && (
            <>
              <Button size="sm" variant="subtle" onClick={() => void review(item, "verified")}>
                Verify
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void review(item, "rejected")}>
                Return
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="dashboard-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> RECORDS &amp; EVIDENCE
          </div>
          <h1>Documents</h1>
          <p>Private project and land record documents with controlled download and review.</p>
        </div>
      </div>
      <div className="demo-banner">
        <span className="demo-label">PRIVATE STORAGE</span>
        <span>
          Files stay behind authenticated API access. Supported uploads: PDF, PNG, JPEG · maximum 10 MB. No
          public file links are created.
        </span>
      </div>
      {canUpload && (
        <Card className="mt-5">
          <CardHeader>
            <div>
              <CardTitle>Upload a document</CardTitle>
              <CardDescription>
                Upload a new document or add a version to an existing document group.
              </CardDescription>
            </div>
            <UploadCloud size={20} />
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(event) => void upload(event)}
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            >
              <FormField label="Project" htmlFor="document-project">
                <Select
                  required
                  id="document-project"
                  value={projectId}
                  onChange={(event) => setProjectId(event.target.value)}
                >
                  <option value="">Select project</option>
                  {projects.map((project) => (
                    <option value={project.id} key={project.id}>
                      {project.projectIdentifier} · {project.projectName}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Category" htmlFor="document-category">
                <Select
                  id="document-category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value as typeof category)}
                >
                  {categories.map((item) => (
                    <option key={item} value={item}>
                      {label(item)}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Document title" htmlFor="document-title">
                <Input
                  id="document-title"
                  required
                  minLength={2}
                  maxLength={160}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Survey report"
                />
              </FormField>
              <FormField label="Related parcel (optional)" htmlFor="document-parcel">
                <Select
                  id="document-parcel"
                  value={parcelId}
                  onChange={(event) => setParcelId(event.target.value)}
                >
                  <option value="">No specific parcel</option>
                  {parcels
                    .filter((parcel) => !projectId || parcel.projectId === projectId)
                    .map((parcel) => (
                      <option key={parcel.id} value={parcel.id}>
                        {parcel.parcelIdentifier} · {parcel.surveyNumber}
                      </option>
                    ))}
                </Select>
              </FormField>
              <FormField label="Related landowner (optional)" htmlFor="document-owner">
                <Select
                  id="document-owner"
                  value={landownerId}
                  onChange={(event) => setLandownerId(event.target.value)}
                >
                  <option value="">No specific landowner</option>
                  {owners
                    .filter((owner) => !parcelId || owner.relatedParcelIds.includes(parcelId))
                    .map((owner) => (
                      <option key={owner.id} value={owner.id}>
                        {owner.name} · {owner.verificationStatus}
                      </option>
                    ))}
                </Select>
              </FormField>
              <FormField label="New version of (optional)" htmlFor="document-version">
                <Select
                  id="document-version"
                  value={previousDocumentId}
                  onChange={(event) => setPreviousDocumentId(event.target.value)}
                >
                  <option value="">Create new document group</option>
                  {documents
                    .filter(
                      (item) =>
                        item.projectId === projectId &&
                        (!parcelId || item.parcelId === parcelId) &&
                        (!landownerId || item.landownerId === landownerId) &&
                        item.category === category,
                    )
                    .map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.title} · v{item.version}
                      </option>
                    ))}
                </Select>
              </FormField>
              <FormField label="Description" htmlFor="document-description">
                <Textarea
                  id="document-description"
                  value={description}
                  maxLength={500}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </FormField>
              <FormField label="File" htmlFor="document-file" hint="Accepted: PDF, PNG, JPEG; up to 10 MB.">
                <Input
                  id="document-file"
                  type="file"
                  accept="application/pdf,image/png,image/jpeg"
                  required
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
              </FormField>
              <div className="flex items-end">
                <Button type="submit" disabled={saving || !projectId}>
                  {saving ? "Uploading…" : "Upload privately"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
      <Card className="mt-5">
        <CardHeader>
          <div>
            <CardTitle>Document register</CardTitle>
            <CardDescription>
              Metadata and status are visible only to authorized workspace users.
            </CardDescription>
          </div>
          <FileText size={19} />
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-48" />
          ) : failed ? (
            <ErrorState
              onRetry={() => {
                setLoading(true);
                void load();
              }}
            />
          ) : documents.length ? (
            <DataTable columns={columns} rows={documents} caption="Managed project documents" />
          ) : (
            <EmptyState
              icon={FileText}
              title="No documents yet"
              description="Uploaded project evidence will appear in this register."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
