import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ROLES } from "../modules/auth/auth.types.js";
import {
  WORKFLOW_HISTORY_ACTIONS,
  WORKFLOW_STAGE_KEYS,
  WORKFLOW_STAGE_STATUSES,
  WORKFLOW_STATUSES,
} from "../modules/workflow/workflow.model-types.js";

const stageSchema = new Schema(
  {
    key: { type: String, enum: WORKFLOW_STAGE_KEYS, required: true },
    label: { type: String, required: true, trim: true, maxlength: 100 },
    sequence: { type: Number, required: true, min: 1 },
    status: { type: String, enum: WORKFLOW_STAGE_STATUSES, required: true },
    requiredRoles: [{ type: String, enum: ROLES, required: true }],
    assignedOfficerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    startedAt: { type: Date, default: null },
    decidedAt: { type: Date, default: null },
    decidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    remarks: { type: String, default: "", maxlength: 1000 },
    rejectionReason: { type: String, default: "", maxlength: 1000 },
  },
  { _id: false },
);

const historySchema = new Schema(
  {
    action: { type: String, enum: WORKFLOW_HISTORY_ACTIONS, required: true },
    stageKey: { type: String, enum: WORKFLOW_STAGE_KEYS, default: null },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actorRole: { type: String, enum: ROLES, required: true },
    note: { type: String, default: "", maxlength: 1000 },
    occurredAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: false },
);

const workflowCaseSchema = new Schema(
  {
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, unique: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    currentStageKey: { type: String, enum: [...WORKFLOW_STAGE_KEYS, null], default: null },
    status: { type: String, enum: WORKFLOW_STATUSES, required: true, default: "in_progress" },
    configurationVersion: { type: Number, min: 1, default: 1 },
    stages: { type: [stageSchema], required: true },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true, optimisticConcurrency: true },
);

workflowCaseSchema.index({ status: 1, currentStageKey: 1, updatedAt: -1 });
workflowCaseSchema.index({ "stages.assignedOfficerId": 1, "stages.status": 1 });

export type WorkflowCaseRecord = InferSchemaType<typeof workflowCaseSchema>;
export const WorkflowCase =
  (mongoose.models.WorkflowCase as Model<WorkflowCaseRecord> | undefined) ??
  mongoose.model<WorkflowCaseRecord>("WorkflowCase", workflowCaseSchema);
