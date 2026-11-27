import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, Clock3 } from "lucide-react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";
import type { WorkflowNotification } from "./workflow.types";

type Preferences = { workflow: boolean; compensation: boolean; documents: boolean; project_delay: boolean };
const preferenceLabels: { key: keyof Preferences; label: string; description: string }[] = [
  { key: "workflow", label: "Workflow updates", description: "Approvals, decisions, and stage changes" },
  { key: "compensation", label: "Compensation", description: "Assessment and demo payment record updates" },
  { key: "documents", label: "Documents", description: "Uploads and verification outcomes" },
  {
    key: "project_delay",
    label: "Project schedule",
    description: "Projects that pass their expected completion date",
  },
];

export function NotificationsPage() {
  const [items, setItems] = useState<WorkflowNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [preferenceSaving, setPreferenceSaving] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const result = await apiRequest<{ items: WorkflowNotification[]; unreadCount: number }>(
        "/notifications?pageSize=50",
      );
      setItems(result.items);
      setUnreadCount(result.unreadCount);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    const handleNewNotification = () => void load();
    window.addEventListener("notifications:new", handleNewNotification);
    return () => window.removeEventListener("notifications:new", handleNewNotification);
  }, [load]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void apiRequest<{ preferences: Preferences }>("/notifications/preferences")
        .then((result) => setPreferences(result.preferences))
        .catch(() => setPreferences(null));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  async function markRead(id: string) {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: "PATCH", body: JSON.stringify({}) });
      setItems((current) =>
        current.map((item) => (item.id === id ? { ...item, readAt: new Date().toISOString() } : item)),
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (error) {
      toast.error("Could not update notification", {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  }
  async function savePreference(key: keyof Preferences, checked: boolean) {
    if (!preferences) return;
    const next = { ...preferences, [key]: checked };
    setPreferences(next);
    setPreferenceSaving(true);
    try {
      const result = await apiRequest<{ preferences: Preferences }>("/notifications/preferences", {
        method: "PUT",
        body: JSON.stringify(next),
      });
      setPreferences(result.preferences);
    } catch (error) {
      setPreferences(preferences);
      toast.error("Preference was not saved", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setPreferenceSaving(false);
    }
  }
  return (
    <div className="dashboard-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> WORKSPACE
          </div>
          <h1>Notifications</h1>
          <p>Live workspace activity, compensation updates, and document reviews.</p>
        </div>
      </div>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Recent notifications</CardTitle>
            <CardDescription>Your account's workflow activity</CardDescription>
          </div>
          <Badge tone={unreadCount ? "info" : "neutral"}>{unreadCount} unread</Badge>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton className="h-16" key={i} />
              ))}
            </div>
          ) : failed ? (
            <ErrorState
              onRetry={() => {
                setLoading(true);
                void load();
              }}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="You're all caught up"
              description="Notifications about project workflow activity will appear here."
            />
          ) : (
            <ul className="notification-list">
              {items.map((item) => (
                <li className={`notification-item${item.readAt ? " notification-read" : ""}`} key={item.id}>
                  <span className="notification-icon">
                    <Clock3 size={16} />
                  </span>
                  <div className="notification-copy">
                    <strong>{item.title}</strong>
                    <p>{item.message}</p>
                    <span>
                      {item.project?.projectIdentifier ?? "Workspace update"} ·{" "}
                      {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(
                        new Date(item.createdAt),
                      )}
                    </span>
                    {item.project && (
                      <Link to={`/projects/${item.project.id}`} className="text-link">
                        Open project
                      </Link>
                    )}
                  </div>
                  {!item.readAt && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void markRead(item.id)}
                      aria-label={`Mark ${item.title} as read`}
                    >
                      <CheckCheck size={15} /> Mark read
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card className="mt-5">
        <CardHeader>
          <div>
            <CardTitle>Notification preferences</CardTitle>
            <CardDescription>
              Choose which activity appears in your in-app inbox and realtime alerts.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {preferenceLabels.map(({ key, label, description }) => (
            <label
              key={key}
              className="flex cursor-pointer items-center justify-between gap-4 py-4 first:pt-1 last:pb-1"
            >
              <span>
                <strong className="block text-sm">{label}</strong>
                <small className="text-muted-foreground">{description}</small>
              </span>
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={preferences?.[key] ?? true}
                disabled={!preferences || preferenceSaving}
                onChange={(event) => void savePreference(key, event.target.checked)}
                aria-label={label}
              />
            </label>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
