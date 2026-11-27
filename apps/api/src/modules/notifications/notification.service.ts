import mongoose from "mongoose";
import { Notification, NotificationPreference } from "../../models/notification.model.js";
import { publishNotifications } from "../../realtime/socket.js";
import { logger } from "../../shared/logger.js";
import { enabledNotificationRecipients, type NotificationCategory } from "./notification-rules.js";
export { enabledNotificationRecipients } from "./notification-rules.js";

export async function createNotifications(
  recipients: string[],
  input: {
    projectId: string;
    workflowCaseId?: string | null;
    stageKey?: string | null;
    category: NotificationCategory;
    kind:
      | "workflow_pending"
      | "workflow_approved"
      | "workflow_rejected"
      | "workflow_resubmitted"
      | "workflow_comment"
      | "compensation_updated"
      | "document_verification"
      | "project_delay";
    title: string;
    message: string;
    excludeUserId?: string;
  },
) {
  const ids = [...new Set(recipients)].filter(
    (id) => mongoose.isValidObjectId(id) && id !== input.excludeUserId,
  );
  if (!ids.length) return;
  try {
    const preferences = await NotificationPreference.find({ userId: { $in: ids } }).lean();
    const allowed = enabledNotificationRecipients(ids, input.category, preferences, input.excludeUserId);
    if (!allowed.length) return;
    const created = await Notification.insertMany(
      allowed.map((recipientId) => ({
        recipientId,
        projectId: input.projectId,
        workflowCaseId: input.workflowCaseId ?? null,
        stageKey: input.stageKey ?? null,
        category: input.category,
        kind: input.kind,
        title: input.title,
        message: input.message,
      })),
    );
    publishNotifications(
      allowed,
      created.map((item) => String(item._id)),
    );
  } catch (error) {
    logger.error(
      { errorType: error instanceof Error ? error.name : "unknown", category: input.category },
      "Notification creation failed",
    );
  }
}

export const DEFAULT_NOTIFICATION_PREFERENCES: {
  workflow: boolean;
  compensation: boolean;
  documents: boolean;
  project_delay: boolean;
} = {
  workflow: true,
  compensation: true,
  documents: true,
  project_delay: true,
} as const;

export async function getNotificationPreferences(userId: string) {
  const current = await NotificationPreference.findOne({ userId }).lean();
  return {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(current
      ? {
          workflow: current.workflow,
          compensation: current.compensation,
          documents: current.documents,
          project_delay: current.project_delay,
        }
      : {}),
  };
}

export async function updateNotificationPreferences(
  userId: string,
  preferences: typeof DEFAULT_NOTIFICATION_PREFERENCES,
) {
  const saved = await NotificationPreference.findOneAndUpdate(
    { userId },
    { $set: preferences },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean();
  return {
    workflow: saved!.workflow,
    compensation: saved!.compensation,
    documents: saved!.documents,
    project_delay: saved!.project_delay,
  };
}
