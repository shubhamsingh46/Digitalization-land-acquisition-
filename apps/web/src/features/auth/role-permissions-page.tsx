import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";
import { ROLE_LABELS, type Role } from "./auth.types";

type RolePolicy = { role: Role; label: string; permissions: string[] };

const label = (permission: string) =>
  permission
    .split(":")
    .map((part) => part.replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()))
    .join(" · ");

export function RolePermissionsPage() {
  const [roles, setRoles] = useState<RolePolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ roles: RolePolicy[] }>("/auth/roles", { signal: controller.signal })
      .then((result) => setRoles(result.roles))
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
        <Skeleton className="h-64" />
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
          <h1>Roles &amp; permissions</h1>
          <p>Review the API-enforced capability policy for each account role.</p>
        </div>
      </header>
      <div className="demo-banner">
        <span className="demo-label">POLICY</span>
        <span>
          Permissions are defined in the server role policy and cannot be changed from the browser. Assign a
          role when provisioning an account.
        </span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {roles.map(({ role, label: roleLabel, permissions }) => (
          <Card key={role}>
            <CardHeader>
              <CardTitle>{roleLabel || ROLE_LABELS[role]}</CardTitle>
              <CardDescription>{permissions.length} permissions</CardDescription>
            </CardHeader>
            <CardContent>
              {permissions.length ? (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {permissions.map((permission) => (
                    <li className="text-sm text-muted-foreground" key={permission}>
                      • {label(permission)}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No permissions" description="This role has no configured actions." />
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
