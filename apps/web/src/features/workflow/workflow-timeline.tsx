import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, Circle, Clock3, MessageSquare, Settings2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { ROLE_LABELS, type Role } from "@/features/auth/auth.types";
import { useAuth } from "@/features/auth/use-auth";
import { apiRequest, ApiError } from "@/lib/api-client";
import type { Workflow, WorkflowStage } from "./workflow.types";

type Officer = { id: string; displayName: string; role: Role };
const dateTime = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : "—";
const label = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export function WorkflowTimeline({
  projectId,
  responsibleOfficerId,
}: {
  projectId: string;
  responsibleOfficerId?: string | null;
}) {
  const { state } = useAuth();
  const user = state.status === "authenticated" ? state.user : null;
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [decision, setDecision] = useState<{
    stage: WorkflowStage;
    action: "approve" | "reject" | "resubmit" | "comment";
  } | null>(null);
  const [note, setNote] = useState("");
  const [draftStages, setDraftStages] = useState<WorkflowStage[]>([]);
  const canConfigure = ["super_admin", "central_government_officer", "state_government_officer"].includes(
    user?.role ?? "",
  );
  const currentStage = useMemo(
    () => workflow?.stages.find((stage) => stage.key === workflow.currentStageKey) ?? null,
    [workflow],
  );

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const result = await apiRequest<{ workflow: Workflow | null }>(`/projects/${projectId}/workflow`);
      setWorkflow(result.workflow);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [projectId]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function initialize() {
    setBusy(true);
    try {
      const result = await apiRequest<{ workflow: Workflow }>(`/projects/${projectId}/workflow`, {
        method: "POST",
      });
      setWorkflow(result.workflow);
      toast.success("Illustrative workflow initialized");
    } catch (error) {
      toast.error("Could not initialize workflow", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  async function openConfiguration() {
    if (!workflow) return;
    setDraftStages(workflow.stages.map((stage) => ({ ...stage })));
    setBusy(true);
    try {
      const result = await apiRequest<{ items: Officer[] }>("/workflow/eligible-officers");
      setOfficers(result.items);
      setConfigOpen(true);
    } catch (error) {
      toast.error("Could not load eligible officers", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  async function saveConfiguration() {
    if (!workflow) return;
    setBusy(true);
    try {
      const result = await apiRequest<{ workflow: Workflow }>(
        `/projects/${projectId}/workflow/configuration`,
        {
          method: "PUT",
          body: JSON.stringify({
            stages: draftStages.map(({ key, label: stageLabel, requiredRoles, assignedOfficer }) => ({
              key,
              label: stageLabel,
              requiredRoles,
              assignedOfficerId: assignedOfficer?.id ?? null,
            })),
          }),
        },
      );
      setWorkflow(result.workflow);
      setConfigOpen(false);
      toast.success("Workflow configuration saved");
    } catch (error) {
      toast.error("Could not save configuration", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  async function submitAction() {
    if (!decision || !workflow) return;
    if (decision.action === "reject" && note.trim().length < 10) {
      toast.error("Add a rejection reason of at least 10 characters");
      return;
    }
    if (decision.action === "resubmit" && note.trim().length < 10) {
      toast.error("Add a response of at least 10 characters");
      return;
    }
    if (decision.action === "comment" && !note.trim()) {
      toast.error("Enter a comment");
      return;
    }
    setBusy(true);
    const route = { approve: "approve", reject: "reject", resubmit: "resubmit", comment: "comments" }[
      decision.action
    ];
    const body =
      decision.action === "approve"
        ? { remarks: note.trim() }
        : decision.action === "reject"
          ? { reason: note.trim() }
          : decision.action === "resubmit"
            ? { note: note.trim() }
            : { comment: note.trim() };
    try {
      const result = await apiRequest<{ workflow: Workflow }>(
        `/projects/${projectId}/workflow/stages/${decision.stage.key}/${route}`,
        { method: "POST", body: JSON.stringify(body) },
      );
      setWorkflow(result.workflow);
      setDecision(null);
      setNote("");
      toast.success(
        decision.action === "approve"
          ? "Approval recorded"
          : decision.action === "reject"
            ? "Stage returned for revision"
            : decision.action === "resubmit"
              ? "Stage resubmitted"
              : "Comment added",
      );
    } catch (error) {
      toast.error("Workflow action was not recorded", {
        description: error instanceof ApiError ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  if (loading)
    return (
      <Card>
        <CardHeader>
          <CardTitle>Acquisition workflow</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-52" />
        </CardContent>
      </Card>
    );
  if (failed)
    return (
      <Card>
        <CardContent className="pt-5">
          <ErrorState
            onRetry={() => {
              setLoading(true);
              void load();
            }}
          />
        </CardContent>
      </Card>
    );
  if (!workflow)
    return (
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Acquisition workflow</CardTitle>
            <CardDescription>
              Illustrative prototype stages. Configure applicable procedures according to legislation and
              state rules.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <EmptyState
            title="Workflow not initialized"
            description="Initialize this project's illustrative acquisition workflow to begin tracking stages."
            action={
              canConfigure ? (
                <Button disabled={busy} onClick={() => void initialize()}>
                  Initialize workflow
                </Button>
              ) : undefined
            }
          />
        </CardContent>
      </Card>
    );

  function canDecide(stage: WorkflowStage) {
    return (
      !!user &&
      stage.key === workflow?.currentStageKey &&
      stage.status === "pending" &&
      (!stage.assignedOfficer ||
        stage.assignedOfficer.id === user.id ||
        (!stage.assignedOfficer && (user.role === "super_admin" || stage.requiredRoles.includes(user.role))))
    );
  }
  const canComment =
    !!user &&
    [
      "super_admin",
      "central_government_officer",
      "state_government_officer",
      "district_collector",
      "land_acquisition_officer",
      "field_officer",
      "project_implementing_agency",
    ].includes(user.role);

  return (
    <>
      <Card className="workflow-card">
        <CardHeader>
          <div>
            <CardTitle>Acquisition workflow</CardTitle>
            <CardDescription>
              Illustrative workflow only. Legal and state specific procedures must be configured by competent
              authorities.
            </CardDescription>
          </div>
          <div className="page-actions">
            {canConfigure && !workflow.configurationLocked && (
              <Button variant="secondary" disabled={busy} onClick={() => void openConfiguration()}>
                <Settings2 size={15} /> Configure
              </Button>
            )}
            <Badge
              tone={
                workflow.status === "completed"
                  ? "success"
                  : workflow.status === "needs_revision"
                    ? "warning"
                    : "info"
              }
            >
              {label(workflow.status)}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="workflow-summary">
            <span>Current stage</span>
            <strong>{currentStage?.label ?? "Workflow complete"}</strong>
            <span>Configuration v{workflow.configurationVersion}</span>
          </div>
          {workflow.status === "needs_revision" && currentStage && (
            <div className="workflow-callout">
              <strong>Revision requested</strong>
              <span>{currentStage.rejectionReason}</span>
              {user &&
                (user.id === responsibleOfficerId ||
                  [
                    "super_admin",
                    "central_government_officer",
                    "state_government_officer",
                    "district_collector",
                    "land_acquisition_officer",
                    "field_officer",
                    "project_implementing_agency",
                  ].includes(user.role)) && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setDecision({ stage: currentStage, action: "resubmit" });
                      setNote("");
                    }}
                  >
                    Resubmit stage
                  </Button>
                )}
            </div>
          )}
          <ol className="workflow-timeline" aria-label="Project workflow stages">
            {workflow.stages.map((stage) => {
              const isCurrent = stage.key === workflow.currentStageKey;
              const Icon =
                stage.status === "approved"
                  ? Check
                  : stage.status === "rejected"
                    ? X
                    : stage.status === "pending"
                      ? Clock3
                      : Circle;
              return (
                <li
                  key={stage.key}
                  className={`workflow-stage workflow-${stage.status}${isCurrent ? " workflow-current" : ""}`}
                >
                  <span className="workflow-marker">
                    <Icon size={15} />
                  </span>
                  <div className="workflow-stage-main">
                    <div className="workflow-stage-heading">
                      <div>
                        <strong>
                          {stage.sequence}. {stage.label}
                        </strong>
                        <span>
                          {stage.assignedOfficer
                            ? `Assigned to ${stage.assignedOfficer.displayName}`
                            : stage.requiredRoles.map((role) => ROLE_LABELS[role]).join(" · ")}
                        </span>
                      </div>
                      <Badge
                        tone={
                          stage.status === "approved"
                            ? "success"
                            : stage.status === "rejected"
                              ? "warning"
                              : stage.status === "pending"
                                ? "info"
                                : "neutral"
                        }
                      >
                        {label(stage.status)}
                      </Badge>
                    </div>
                    {(stage.decidedAt || stage.rejectionReason) && (
                      <p className="workflow-stage-meta">
                        {stage.decidedAt ? `Updated ${dateTime(stage.decidedAt)}` : ""}
                        {stage.decidedBy ? ` · ${stage.decidedBy.displayName}` : ""}
                        {stage.remarks ? ` · ${stage.remarks}` : ""}
                        {stage.rejectionReason ? ` · Reason: ${stage.rejectionReason}` : ""}
                      </p>
                    )}
                    {isCurrent && (
                      <div className="workflow-stage-actions">
                        {canDecide(stage) && (
                          <>
                            <Button
                              size="sm"
                              onClick={() => {
                                setDecision({ stage, action: "approve" });
                                setNote("");
                              }}
                            >
                              <Check size={14} /> Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setDecision({ stage, action: "reject" });
                                setNote("");
                              }}
                            >
                              <X size={14} /> Return
                            </Button>
                          </>
                        )}
                        {canComment && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setDecision({ stage, action: "comment" });
                              setNote("");
                            }}
                          >
                            <MessageSquare size={14} /> Comment
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <details className="workflow-history">
            <summary>
              <Clock3 size={15} /> Stage history ({workflow.history.length})
            </summary>
            <ol>
              {workflow.history.map((item) => (
                <li key={item.id}>
                  <strong>{label(item.action)}</strong>
                  <span>
                    {item.stageKey ? label(item.stageKey) : "Workflow"} · {item.actor.displayName} ·{" "}
                    {dateTime(item.occurredAt)}
                  </span>
                  {item.note && <p>{item.note}</p>}
                </li>
              ))}
            </ol>
          </details>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(decision)}
        onOpenChange={(open) => {
          if (!open && !busy) setDecision(null);
        }}
        trigger={<span />}
        title={
          decision
            ? {
                approve: "Record stage approval",
                reject: "Return stage for revision",
                resubmit: "Resubmit stage",
                comment: "Add workflow comment",
              }[decision.action]
            : "Workflow action"
        }
        description="This action is recorded in the project's stage history and audit trail."
      >
        {decision && (
          <div className="form-stack">
            <p>
              <strong>{decision.stage.label}</strong>
            </p>
            <label className="field-label" htmlFor="workflow-note">
              {decision.action === "reject"
                ? "Rejection reason (required)"
                : decision.action === "resubmit"
                  ? "Response to requested revision"
                  : decision.action === "comment"
                    ? "Comment"
                    : "Remarks (optional)"}
            </label>
            <textarea
              id="workflow-note"
              className="textarea-control"
              rows={4}
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={
                decision.action === "reject"
                  ? "Explain what needs to be addressed"
                  : "Add context for the stage history"
              }
            />
          </div>
        )}
        <div className="dialog-action-row">
          <Button variant="secondary" disabled={busy} onClick={() => setDecision(null)}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            variant={decision?.action === "reject" ? "danger" : "primary"}
            onClick={() => void submitAction()}
          >
            {busy ? "Saving…" : "Record action"}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={configOpen}
        onOpenChange={(open) => !busy && setConfigOpen(open)}
        trigger={<span />}
        title="Configure illustrative workflow"
        description="Adjust stage labels, order, eligible roles, and assignees for this prototype project."
      >
        <div className="workflow-config-list">
          {draftStages.map((stage, index) => (
            <div className="workflow-config-row" key={stage.key}>
              <div className="workflow-reorder">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Move ${stage.label} up`}
                  disabled={index === 0}
                  onClick={() =>
                    setDraftStages((items) => {
                      const next = [...items];
                      [next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
                      return next;
                    })
                  }
                >
                  <ArrowUp size={14} />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Move ${stage.label} down`}
                  disabled={index === draftStages.length - 1}
                  onClick={() =>
                    setDraftStages((items) => {
                      const next = [...items];
                      [next[index], next[index + 1]] = [next[index + 1]!, next[index]!];
                      return next;
                    })
                  }
                >
                  <ArrowDown size={14} />
                </Button>
              </div>
              <label className="workflow-config-field">
                <span>Stage label</span>
                <input
                  value={stage.label}
                  maxLength={100}
                  onChange={(event) =>
                    setDraftStages((items) =>
                      items.map((item) =>
                        item.key === stage.key ? { ...item, label: event.target.value } : item,
                      ),
                    )
                  }
                />
              </label>
              <label className="workflow-config-field">
                <span>Eligible roles</span>
                <select
                  multiple
                  value={stage.requiredRoles}
                  onChange={(event) => {
                    const requiredRoles = Array.from(
                      event.target.selectedOptions,
                      (option) => option.value as Role,
                    );
                    setDraftStages((items) =>
                      items.map((item) => (item.key === stage.key ? { ...item, requiredRoles } : item)),
                    );
                  }}
                >
                  {(Object.keys(ROLE_LABELS) as Role[])
                    .filter((role) => role !== "landowner")
                    .map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                </select>
              </label>
              <label className="workflow-config-field">
                <span>Assigned officer (optional)</span>
                <select
                  value={stage.assignedOfficer?.id ?? ""}
                  onChange={(event) => {
                    const officer = officers.find((candidate) => candidate.id === event.target.value) ?? null;
                    setDraftStages((items) =>
                      items.map((item) =>
                        item.key === stage.key ? { ...item, assignedOfficer: officer } : item,
                      ),
                    );
                  }}
                >
                  {/* Empty option restores role based eligibility; choosing an officer also narrows eligible role. */}
                  <option value="">Any eligible officer</option>
                  {officers
                    .filter((officer) => stage.requiredRoles.includes(officer.role))
                    .map((officer) => (
                      <option value={officer.id} key={officer.id}>
                        {officer.displayName} · {ROLE_LABELS[officer.role]}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          ))}
        </div>
        <div className="dialog-action-row">
          <Button variant="secondary" disabled={busy} onClick={() => setConfigOpen(false)}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => void saveConfiguration()}>
            {busy ? "Saving…" : "Save configuration"}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
