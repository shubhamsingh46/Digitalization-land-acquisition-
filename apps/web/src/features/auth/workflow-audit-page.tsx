import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { ROLE_LABELS, type Role } from "./auth.types";
import { apiRequest } from "@/lib/api-client";

type AuditEvent = {
  id: string;
  projectId: string;
  workflowCaseId: string;
  actorId: string;
  actorRole: Role;
  action: string;
  stageKey: string | null;
  occurredAt: string;
};

export function WorkflowAuditPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ items: AuditEvent[] }>("/audit-logs", { signal: controller.signal })
      .then((result) => setEvents(result.items))
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  if (loading)
    return (
      <div className="dashboard-page space-y-4" aria-busy="true">
        <Skeleton className="h-24" />
        <Skeleton className="h-80" />
      </div>
    );
  if (failed)
    return (
      <div className="dashboard-page">
        <ErrorState
          onRetry={() => {
            setFailed(false);
            setLoading(true);
            setRetry((value) => value + 1);
          }}
        />
      </div>
    );

  return (
    <div className="dashboard-page space-y-6">
      <header className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" />
            ADMINISTRATION
          </div>
          <h1>Workflow audit</h1>
          <p>Recent recorded workflow changes across projects.</p>
        </div>
      </header>
      <div className="demo-banner">
        <span className="demo-label">AUDIT SCOPE</span>
        <span>
          This prototype records workflow changes. It does not yet provide a general audit trail for every
          system action.
        </span>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Recent events</CardTitle>
          <CardDescription>Showing the latest 100 events.</CardDescription>
        </CardHeader>
        <CardContent>
          {events.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-muted-foreground">
                    <th className="p-3">Time</th>
                    <th className="p-3">Action</th>
                    <th className="p-3">Stage</th>
                    <th className="p-3">Actor role</th>
                    <th className="p-3">Project ID</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr className="border-b last:border-0" key={event.id}>
                      <td className="p-3 text-muted-foreground">
                        {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(
                          new Date(event.occurredAt),
                        )}
                      </td>
                      <td className="p-3">
                        <Badge>{event.action.replaceAll("_", " ")}</Badge>
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {event.stageKey?.replaceAll("_", " ") ?? "—"}
                      </td>
                      <td className="p-3">{ROLE_LABELS[event.actorRole]}</td>
                      <td className="p-3 font-mono text-xs text-muted-foreground">{event.projectId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No audit events yet"
              description="Workflow actions will appear here when they are recorded."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
