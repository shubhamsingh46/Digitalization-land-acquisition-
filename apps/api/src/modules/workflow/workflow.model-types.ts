import { WORKFLOW_STAGE_DEFINITIONS } from "./workflow.types.js";

export const WORKFLOW_STAGE_KEYS = WORKFLOW_STAGE_DEFINITIONS.map((stage) => stage.key);
export const WORKFLOW_STAGE_STATUSES = ["locked", "pending", "approved", "rejected"] as const;
export const WORKFLOW_STATUSES = ["in_progress", "needs_revision", "completed"] as const;
export const WORKFLOW_HISTORY_ACTIONS = [
  "workflow_initialized",
  "configuration_updated",
  "stage_approved",
  "stage_rejected",
  "stage_resubmitted",
  "comment_added",
] as const;
