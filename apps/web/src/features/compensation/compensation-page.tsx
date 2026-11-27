import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Download, FileCheck2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog } from "@/components/ui/dialog";
import { FormField, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/features/auth/use-auth";
import type { Project, Parcel, Landowner, PageResult } from "@/features/projects/project.types";

type CompensationItem = {
  id: string;
  project: { id: string; name?: string; identifier?: string };
  parcel: { id: string; identifier?: string; surveyNumber?: string };
  landownerId: string;
  assessedAmount: number;
  approvedAmount: number | null;
  currency: "INR";
  approvalStatus: "draft" | "submitted" | "approved" | "rejected";
  rejectionReason: string;
  paymentStatus: "pending" | "demo_recorded";
  paymentDate: string | null;
  paymentReference: string | null;
};
type CompensationResult = {
  items: CompensationItem[];
  summary: {
    assessed: number;
    approved: number;
    pendingPayment: number;
    demoRecorded: number;
    records: number;
  };
};
const money = (amount: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    amount,
  );
const label = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const tone = (status: string) =>
  status === "approved" || status === "demo_recorded"
    ? "success"
    : status === "rejected"
      ? "danger"
      : status === "submitted"
        ? "warning"
        : "neutral";
const officerRoles = [
  "super_admin",
  "central_government_officer",
  "state_government_officer",
  "district_collector",
  "land_acquisition_officer",
];
const dataEntryRoles = officerRoles;

function CompensationActions({
  item,
  canApprove,
  canEnter,
}: {
  item: CompensationItem;
  canApprove: boolean;
  canEnter: boolean;
}) {
  const [reviewOpen, setReviewOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState(String(item.assessedAmount));
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const action = async (path: string, body?: Record<string, unknown>) => {
    setBusy(true);
    try {
      await apiRequest(`/compensation/${item.id}${path}`, {
        method: "POST",
        body: JSON.stringify(body ?? {}),
      });
      toast.success("Compensation record updated");
      window.dispatchEvent(new Event("compensation:updated"));
      setReviewOpen(false);
      setPaymentOpen(false);
    } catch (error) {
      toast.error("Could not update compensation record", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      {canEnter && ["draft", "rejected"].includes(item.approvalStatus) && (
        <Button size="sm" variant="secondary" onClick={() => void action("/submit")}>
          Submit for approval
        </Button>
      )}
      {canApprove && item.approvalStatus === "submitted" && (
        <Dialog
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          trigger={<Button size="sm">Review</Button>}
          title="Review assessment"
          description="An authorized officer must make this decision. No automatic decision is applied."
          footer={
            <>
              <Button variant="secondary" onClick={() => setReviewOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={busy || reason.trim().length < 5}
                onClick={() => void action("/decision", { decision: "reject", reason })}
              >
                Return assessment
              </Button>
              <Button
                disabled={busy || !Number.isFinite(Number(amount))}
                onClick={() =>
                  void action("/decision", {
                    decision: "approve",
                    approvedAmount: Number(amount),
                    note: "Officer approved the assessment.",
                  })
                }
              >
                Approve
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <FormField label="Approved amount (INR)" htmlFor={`approved-${item.id}`}>
              <Input
                id={`approved-${item.id}`}
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </FormField>
            <FormField label="Reason (required to return)" htmlFor={`reason-${item.id}`}>
              <Textarea
                id={`reason-${item.id}`}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={1000}
              />
            </FormField>
          </div>
        </Dialog>
      )}
      {canApprove && item.approvalStatus === "approved" && item.paymentStatus === "pending" && (
        <Dialog
          open={paymentOpen}
          onOpenChange={setPaymentOpen}
          trigger={
            <Button size="sm" variant="subtle">
              Add demo payment record
            </Button>
          }
          title="Record mock payment status"
          description="Demonstration metadata only. This does not send money or confirm a bank transaction."
          footer={
            <>
              <Button variant="secondary" onClick={() => setPaymentOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={busy || reference.trim().length < 3}
                onClick={() => void action("/demo-payment", { paymentDate: date, demoReference: reference })}
              >
                Save demo record
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <FormField label="Demonstration date" htmlFor={`payment-date-${item.id}`}>
              <Input
                id={`payment-date-${item.id}`}
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </FormField>
            <FormField label="Mock reference" htmlFor={`payment-reference-${item.id}`}>
              <Input
                id={`payment-reference-${item.id}`}
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                maxLength={60}
                placeholder="e.g. SAMPLE-001"
              />
            </FormField>
          </div>
        </Dialog>
      )}
    </div>
  );
}

export function CompensationPage() {
  const { state } = useAuth();
  const role = state.status === "authenticated" ? state.user.role : "landowner";
  const canEnter = dataEntryRoles.includes(role);
  const canApprove = officerRoles.includes(role);
  const [result, setResult] = useState<CompensationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [owners, setOwners] = useState<Landowner[]>([]);
  const [projectId, setProjectId] = useState("");
  const [parcelId, setParcelId] = useState("");
  const [landownerId, setLandownerId] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const load = useCallback(async () => {
    setFailed(false);
    try {
      setResult(await apiRequest<CompensationResult>("/compensation"));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    const handle = () => void load();
    window.addEventListener("compensation:updated", handle);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("compensation:updated", handle);
    };
  }, [load]);
  useEffect(() => {
    if (!canEnter) return;
    const timer = window.setTimeout(() => {
      void Promise.all([
        apiRequest<PageResult<Project>>("/projects?pageSize=100"),
        apiRequest<PageResult<Parcel>>("/parcels?pageSize=100"),
        apiRequest<PageResult<Landowner>>("/landowners?pageSize=100"),
      ])
        .then(([p, l, o]) => {
          setProjects(p.items);
          setParcels(l.items);
          setOwners(o.items);
        })
        .catch(() => toast.error("Assessment references could not be loaded"));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [canEnter]);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      await apiRequest("/compensation", {
        method: "POST",
        body: JSON.stringify({
          projectId,
          parcelId,
          landownerId,
          assessedAmount: Number(amount),
          assessmentNotes: notes,
        }),
      });
      toast.success("Assessment draft created");
      setAmount("");
      setNotes("");
      await load();
    } catch (error) {
      toast.error("Could not create assessment", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  }
  function exportReport() {
    const rows = [
      [
        "Project",
        "Parcel",
        "Assessed INR",
        "Approved INR",
        "Approval status",
        "Payment status",
        "Payment date",
      ],
      ...(result?.items ?? []).map((item) => [
        item.project.identifier ?? item.project.id,
        item.parcel.identifier ?? item.parcel.id,
        item.assessedAmount,
        item.approvedAmount ?? "",
        item.approvalStatus,
        item.paymentStatus,
        item.paymentDate ?? "",
      ]),
    ];
    const csv = rows
      .map((row) => row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "compensation-demo-report.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }
  const columns: Column<CompensationItem>[] = [
    {
      key: "project",
      header: "Project / parcel",
      render: (item) => (
        <div>
          <strong>{item.project.identifier ?? item.project.id}</strong>
          <small className="block text-muted-foreground">
            {item.project.name ?? "Project"} ·{" "}
            {item.parcel.identifier ?? item.parcel.surveyNumber ?? item.parcel.id}
          </small>
        </div>
      ),
    },
    { key: "assessment", header: "Assessment", render: (item) => money(item.assessedAmount) },
    {
      key: "approved",
      header: "Approved",
      render: (item) => (item.approvedAmount === null ? "—" : money(item.approvedAmount)),
    },
    {
      key: "approval",
      header: "Approval",
      render: (item) => <Badge tone={tone(item.approvalStatus)}>{label(item.approvalStatus)}</Badge>,
    },
    {
      key: "payment",
      header: "Payment status",
      render: (item) => (
        <div>
          <Badge tone={tone(item.paymentStatus)}>
            {item.paymentStatus === "demo_recorded" ? "Demo record" : "Pending"}
          </Badge>
          {item.paymentDate && (
            <small className="mt-1 block text-muted-foreground">
              {new Date(item.paymentDate).toLocaleDateString("en-IN")} · {item.paymentReference}
            </small>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (item) => <CompensationActions item={item} canApprove={canApprove} canEnter={canEnter} />,
    },
  ];
  const summary = result?.summary;
  return (
    <div className="dashboard-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> ACQUISITION FINANCE
          </div>
          <h1>Compensation management</h1>
          <p>Track assessments, human approvals, pending amounts, and synthetic payment records.</p>
        </div>
        <Button variant="secondary" onClick={exportReport} disabled={!result?.items.length}>
          <Download size={16} /> Export report
        </Button>
      </div>
      <div className="demo-banner">
        <span className="demo-label">DEMO PAYMENT DATA</span>
        <span>
          Payment records are mock metadata only. No banking integration exists and no funds are transferred.
        </span>
      </div>
      {loading ? (
        <div className="metrics-grid mt-5">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-28" />
          ))}
        </div>
      ) : failed ? (
        <ErrorState
          onRetry={() => {
            setLoading(true);
            void load();
          }}
        />
      ) : (
        <div className="metrics-grid mt-5">
          {[
            {
              label: "Assessed",
              value: summary?.assessed ?? 0,
              help: `${summary?.records ?? 0} assessment records`,
            },
            { label: "Approved", value: summary?.approved ?? 0, help: "Officer-approved amount" },
            {
              label: "Pending payment",
              value: summary?.pendingPayment ?? 0,
              help: "Approved, without a demo record",
            },
            {
              label: "Demo payment records",
              value: summary?.demoRecorded ?? 0,
              help: "Synthetic status total only",
            },
          ].map((metric) => (
            <Card key={metric.label} className="metric-card">
              <CardContent className="pt-5">
                <p className="metric-label">{metric.label}</p>
                <strong className="metric-value">{money(metric.value)}</strong>
                <small className="metric-note">{metric.help}</small>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {canEnter && (
        <Card className="mt-5">
          <CardHeader>
            <div>
              <CardTitle>New compensation assessment</CardTitle>
              <CardDescription>
                Start a draft tied to a project, parcel, and landowner record.
              </CardDescription>
            </div>
            <Wallet size={19} />
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(event) => void create(event)}
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
            >
              <FormField label="Project" htmlFor="comp-project">
                <Select
                  required
                  id="comp-project"
                  value={projectId}
                  onChange={(event) => {
                    setProjectId(event.target.value);
                    setParcelId("");
                  }}
                >
                  <option value="">Select project</option>
                  {projects.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.projectIdentifier} · {item.projectName}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Parcel" htmlFor="comp-parcel">
                <Select
                  required
                  id="comp-parcel"
                  value={parcelId}
                  onChange={(event) => setParcelId(event.target.value)}
                >
                  <option value="">Select parcel</option>
                  {parcels
                    .filter((item) => item.projectId === projectId)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.parcelIdentifier} · {item.surveyNumber}
                      </option>
                    ))}
                </Select>
              </FormField>
              <FormField label="Landowner" htmlFor="comp-owner">
                <Select
                  required
                  id="comp-owner"
                  value={landownerId}
                  onChange={(event) => setLandownerId(event.target.value)}
                >
                  <option value="">Select landowner</option>
                  {owners
                    .filter((item) => item.relatedParcelIds.includes(parcelId))
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {item.verificationStatus}
                      </option>
                    ))}
                </Select>
              </FormField>
              <FormField label="Assessed amount (INR)" htmlFor="comp-amount">
                <Input
                  id="comp-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </FormField>
              <FormField label="Assessment notes" htmlFor="comp-notes">
                <Textarea
                  id="comp-notes"
                  value={notes}
                  maxLength={1000}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </FormField>
              <div className="flex items-end">
                <Button type="submit" disabled={saving || !projectId || !parcelId || !landownerId}>
                  {saving ? "Saving…" : "Create draft"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
      <Card className="mt-5">
        <CardHeader>
          <div>
            <CardTitle>Compensation register</CardTitle>
            <CardDescription>Summary and report values are based on available demo records.</CardDescription>
          </div>
          <FileCheck2 size={19} />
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
          ) : result?.items.length ? (
            <DataTable
              columns={columns}
              rows={result.items}
              caption="Compensation assessments and payment status"
            />
          ) : (
            <EmptyState
              icon={Wallet}
              title="No compensation records"
              description="Create a draft assessment to begin tracking compensation for a parcel."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
