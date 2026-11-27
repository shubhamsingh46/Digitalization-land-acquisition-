import type { Role } from "@/features/auth/auth.types";

export type WorkflowStageKey =
  | "project_proposal"
  | "initial_scrutiny"
  | "land_survey"
  | "landowner_verification"
  | "social_impact_assessment"
  | "preliminary_notification"
  | "objection_management"
  | "compensation_assessment"
  | "compensation_approval"
  | "compensation_disbursement"
  | "land_possession"
  | "rehabilitation_resettlement"
  | "acquisition_completion";

export type WorkflowStage = {
  key: WorkflowStageKey;
  label: string;
  sequence: number;
  status: "locked" | "pending" | "approved" | "rejected";
  requiredRoles: Role[];
  assignedOfficer: { id: string; displayName: string; role: Role } | null;
  startedAt: string | null;
  decidedAt: string | null;
  decidedBy: { id: string; displayName: string; role: Role } | null;
  remarks: string;
  rejectionReason: string;
};

export type WorkflowHistoryEntry = {
  id: string;
  action: string;
  stageKey: WorkflowStageKey | null;
  actor: { id: string; displayName: string; role: Role };
  actorRole: Role;
  note: string;
  occurredAt: string;
};

export type Workflow = {
  id: string;
  projectId: string;
  currentStageKey: WorkflowStageKey | null;
  status: "in_progress" | "needs_revision" | "completed";
  configurationVersion: number;
  configurationLocked: boolean;
  stages: WorkflowStage[];
  history: WorkflowHistoryEntry[];
  createdAt: string;
  updatedAt: string;
};

export type PendingApproval = {
  id: string;
  workflowId: string;
  project: { id: string; projectName: string; projectIdentifier: string; state: string; district: string };
  stageKey: WorkflowStageKey;
  stageLabel: string;
  sequence: number;
  requiredRoles: Role[];
  assignedOfficerId: string | null;
  startedAt: string | null;
};

export type WorkflowNotification = {
  id: string;
  kind: string;
  category?: "workflow" | "compensation" | "documents" | "project_delay";
  title: string;
  message: string;
  stageKey: WorkflowStageKey | null;
  project: { id: string; projectName: string; projectIdentifier: string } | null;
  readAt: string | null;
  createdAt: string;
};
