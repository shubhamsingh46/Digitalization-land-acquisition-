import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, ClipboardCheck, MapPin } from "lucide-react";
import { Link } from "react-router";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";
import type { PendingApproval } from "./workflow.types";

export function PendingApprovalsPage() {
  const [items, setItems] = useState<PendingApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const result = await apiRequest<{ items: PendingApproval[]; total: number }>(
        "/workflow/pending-approvals",
      );
      setItems(result.items);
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
  const columns: Column<PendingApproval>[] = [
    {
      key: "project",
      header: "Project",
      render: (item) => (
        <div className="table-primary-cell">
          <strong>{item.project.projectName}</strong>
          <span>{item.project.projectIdentifier}</span>
        </div>
      ),
    },
    {
      key: "stage",
      header: "Pending stage",
      render: (item) => (
        <div className="table-primary-cell">
          <strong>{item.stageLabel}</strong>
          <span>Stage {item.sequence} of 13</span>
        </div>
      ),
    },
    {
      key: "location",
      header: "Location",
      render: (item) => (
        <span className="table-inline-icon">
          <MapPin size={14} /> {item.project.district}, {item.project.state}
        </span>
      ),
    },
    {
      key: "started",
      header: "Waiting since",
      render: (item) =>
        item.startedAt
          ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(item.startedAt))
          : "—",
    },
    {
      key: "action",
      header: "",
      render: (item) => (
        <Link to={`/projects/${item.project.id}`} className="text-link">
          Review <ArrowUpRight size={14} />
        </Link>
      ),
    },
  ];
  return (
    <div className="dashboard-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> WORKFLOW
          </div>
          <h1>Pending approvals</h1>
          <p>Stages awaiting action from your role or assigned account.</p>
        </div>
      </div>
      <div className="demo-banner">
        <span className="demo-label">ILLUSTRATIVE WORKFLOW</span>
        <span>Workflow stages are configurable and do not represent authoritative legal procedures.</span>
      </div>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Items requiring review</CardTitle>
            <CardDescription>
              {items.length} workflow stage{items.length === 1 ? "" : "s"} currently available to you
            </CardDescription>
          </div>
          <Badge tone="info">{items.length} pending</Badge>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton className="h-14" key={i} />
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
              icon={ClipboardCheck}
              title="No pending approvals"
              description="When a project stage is assigned to you or your role, it will appear here."
            />
          ) : (
            <DataTable caption="Pending workflow approvals" columns={columns} rows={items} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
