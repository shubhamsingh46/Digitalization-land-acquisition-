import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const notificationSchema = new Schema(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    workflowCaseId: { type: Schema.Types.ObjectId, ref: "WorkflowCase", default: null },
    stageKey: { type: String, default: null },
    category: {
      type: String,
      enum: ["workflow", "compensation", "documents", "project_delay"],
      default: "workflow",
    },
    kind: {
      type: String,
      enum: [
        "workflow_pending",
        "workflow_approved",
        "workflow_rejected",
        "workflow_resubmitted",
        "workflow_comment",
        "compensation_updated",
        "document_verification",
        "project_delay",
      ],
      required: true,
    },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 300 },
    readAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

notificationSchema.index({ recipientId: 1, readAt: 1, createdAt: -1 });

export type NotificationRecord = InferSchemaType<typeof notificationSchema>;
export const Notification =
  (mongoose.models.Notification as Model<NotificationRecord> | undefined) ??
  mongoose.model<NotificationRecord>("Notification", notificationSchema);

const notificationPreferenceSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    workflow: { type: Boolean, default: true },
    compensation: { type: Boolean, default: true },
    documents: { type: Boolean, default: true },
    project_delay: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false },
);

export type NotificationPreferenceRecord = InferSchemaType<typeof notificationPreferenceSchema>;
export const NotificationPreference =
  (mongoose.models.NotificationPreference as Model<NotificationPreferenceRecord> | undefined) ??
  mongoose.model<NotificationPreferenceRecord>("NotificationPreference", notificationPreferenceSchema);
