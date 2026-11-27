import { hasPermission, type Permission, type PublicUser, type Role } from "../auth/auth.types.js";
import type { WorkflowStageKey, WorkflowStageStatus } from "./workflow.types.js";

export type WorkflowActor = Pick<PublicUser, "id" | "role">;
export type WorkflowStageRule = {
  key: WorkflowStageKey;
  status: WorkflowStageStatus;
  requiredRoles: readonly Role[];
  assignedOfficerId?: string | null;
};

export type WorkflowTransition = "approve" | "reject" | "comment" | "resubmit";

export function canActOnWorkflowStage(
  stage: WorkflowStageRule,
  actor: WorkflowActor,
  requiredAction: WorkflowTransition,
): boolean {
  const permissionByAction: Record<WorkflowTransition, Permission> = {
    approve: "workflow:approve",
    reject: "workflow:reject",
    comment: "workflow:comment",
    resubmit: "workflow:resubmit",
  };
  if (!hasPermission(actor.role, permissionByAction[requiredAction])) return false;
  if (stage.assignedOfficerId && stage.assignedOfficerId !== actor.id) return false;
  if (!stage.assignedOfficerId && actor.role !== "super_admin" && !stage.requiredRoles.includes(actor.role))
    return false;
  if (requiredAction === "approve" || requiredAction === "reject") return stage.status === "pending";
  if (requiredAction === "resubmit") return stage.status === "rejected";
  return true;
}

export function nextWorkflowStageKey(
  orderedStageKeys: readonly WorkflowStageKey[],
  currentStageKey: WorkflowStageKey,
): WorkflowStageKey | null {
  const currentIndex = orderedStageKeys.indexOf(currentStageKey);
  if (currentIndex < 0) return null;
  return orderedStageKeys[currentIndex + 1] ?? null;
}

export function assertWorkflowStageIsCurrent(
  stageKey: WorkflowStageKey,
  currentStageKey: WorkflowStageKey | null,
): boolean {
  return stageKey === currentStageKey;
}
