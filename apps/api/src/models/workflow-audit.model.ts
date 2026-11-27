import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ROLES } from "../modules/auth/auth.types.js";
import { WORKFLOW_HISTORY_ACTIONS, WORKFLOW_STAGE_KEYS } from "../modules/workflow/workflow.model-types.js";

const workflowAuditSchema = new Schema(
  {
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    workflowCaseId: { type: Schema.Types.ObjectId, ref: "WorkflowCase", required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actorRole: { type: String, enum: ROLES, required: true },
    action: { type: String, enum: WORKFLOW_HISTORY_ACTIONS, required: true },
    stageKey: { type: String, enum: [...WORKFLOW_STAGE_KEYS, null], default: null },
    requestId: { type: String, maxlength: 100, default: null },
    occurredAt: { type: Date, required: true, default: Date.now },
  },
  { versionKey: false, timestamps: false },
);

workflowAuditSchema.index({ projectId: 1, occurredAt: -1 });
workflowAuditSchema.index({ actorId: 1, occurredAt: -1 });

export type WorkflowAuditRecord = InferSchemaType<typeof workflowAuditSchema>;
export const WorkflowAudit =
  (mongoose.models.WorkflowAudit as Model<WorkflowAuditRecord> | undefined) ??
  mongoose.model<WorkflowAuditRecord>("WorkflowAudit", workflowAuditSchema);
