import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function SystemSettingsPage() {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/health/ready", { credentials: "include", signal: controller.signal })
      .then((response) => setReady(response.ok))
      .catch(() => setReady(false));
    return () => controller.abort();
  }, []);

  return (
    <div className="dashboard-page space-y-6">
      <header className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" />
            ADMINISTRATION
          </div>
          <h1>System settings</h1>
          <p>Runtime health and deployment-managed configuration.</p>
        </div>
      </header>
      <div className="demo-banner">
        <span className="demo-label">SECURE CONFIGURATION</span>
        <span>
          Secrets, database connection strings, and internal service tokens are managed in the deployment
          environment and are never exposed in this page.
        </span>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription>API and database readiness</CardDescription>
            <CardTitle>{ready === null ? "Checking…" : ready ? "Ready" : "Unavailable"}</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge tone={ready ? "success" : "warning"}>
              {ready === null ? "checking" : ready ? "healthy" : "not ready"}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Application mode</CardDescription>
            <CardTitle>Demonstration environment</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            This prototype is not connected to government systems.
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Account security</CardTitle>
          <CardDescription>
            Manage your administrator password separately from system deployment settings.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link className="text-sm font-medium text-primary hover:underline" to="/account/password">
            Open password &amp; security
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
