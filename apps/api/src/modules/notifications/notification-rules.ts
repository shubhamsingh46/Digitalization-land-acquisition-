import mongoose from "mongoose";

export type NotificationCategory = "workflow" | "compensation" | "documents" | "project_delay";
export function enabledNotificationRecipients(
  recipients: string[],
  category: NotificationCategory,
  preferences: readonly { userId: unknown; [key: string]: unknown }[],
  excludeUserId?: string,
) {
  const optedOut = new Set(
    preferences.filter((preference) => preference[category] === false).map((item) => String(item.userId)),
  );
  return [...new Set(recipients)].filter(
    (id) => mongoose.isValidObjectId(id) && id !== excludeUserId && !optedOut.has(id),
  );
}
