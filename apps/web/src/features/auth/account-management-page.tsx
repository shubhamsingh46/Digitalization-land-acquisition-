import { Plus, Shield, UserRound } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog } from "@/components/ui/dialog";
import { FormField, Input, Select } from "@/components/ui/form";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";
import { ROLE_LABELS, ROLES, type AccountStatus, type AuthUser, type Role } from "./auth.types";
import { useAuth } from "./use-auth";

type AccountRow = AuthUser & { id: string };

function statusTone(status: AccountStatus) {
  if (status === "active") return "success";
  if (status === "pending") return "warning";
  if (status === "suspended") return "danger";
  return "neutral";
}

function CreateAccountForm({ onCreated }: { onCreated: (user: AuthUser) => void }) {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("central_government_officer");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      const result = await apiRequest<{ user: AuthUser }>("/auth/users", {
        method: "POST",
        body: JSON.stringify({ displayName, email, password, role }),
      });
      onCreated(result.user);
      toast.success("Account created", {
        description: "It remains pending until activated. Share initial credentials out of band.",
      });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not create this account.");
    }
  }

  return (
    <form id="create-account-form" className="form-stack" onSubmit={handleSubmit}>
      <FormField label="Name" htmlFor="account-name">
        <Input
          id="account-name"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          minLength={2}
          maxLength={120}
          required
        />
      </FormField>
      <FormField label="Email" htmlFor="account-email">
        <Input
          id="account-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          maxLength={254}
          required
        />
      </FormField>
      <FormField label="Role" htmlFor="account-role">
        <Select id="account-role" value={role} onChange={(event) => setRole(event.target.value as Role)}>
          {ROLES.filter((item) => item !== "super_admin").map((item) => (
            <option key={item} value={item}>
              {ROLE_LABELS[item]}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField
        label="Temporary password"
        htmlFor="account-password"
        hint="At least 12 characters. Share out of band; the system does not send email."
      >
        <Input
          id="account-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          minLength={12}
          maxLength={128}
          required
        />
      </FormField>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <p className="demo-notice">
        The account will be created in Pending status and cannot sign in until activated.
      </p>
    </form>
  );
}

export function AccountManagementPage() {
  const { state } = useAuth();
  const canCreateAccounts = state.status === "authenticated" && state.user.role === "super_admin";
  const [users, setUsers] = useState<AccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const result = await apiRequest<{ users: AccountRow[] }>("/auth/users");
      setUsers(result.users);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadUsers(), 0);
    return () => window.clearTimeout(timer);
  }, [loadUsers]);

  function refreshUsers() {
    setLoading(true);
    setError(false);
    void loadUsers();
  }

  async function updateStatus(userId: string, status: AccountStatus) {
    try {
      const result = await apiRequest<{ user: AccountRow }>(`/auth/users/${userId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setUsers((current) => current.map((user) => (user.id === userId ? result.user : user)));
      toast.success("Account status updated");
    } catch (requestError) {
      toast.error("Could not update account", {
        description: requestError instanceof Error ? requestError.message : undefined,
      });
    }
  }

  const columns: Column<AccountRow>[] = [
    {
      key: "user",
      header: "User",
      render: (user) => (
        <div className="account-user-cell">
          <span className="account-avatar">
            <UserRound size={15} />
          </span>
          <span>
            <strong>{user.displayName}</strong>
            <small>{user.email}</small>
          </span>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (user) => <span className="muted-cell">{ROLE_LABELS[user.role]}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (user) => <Badge tone={statusTone(user.status)}>{user.status}</Badge>,
    },
    {
      key: "created",
      header: "Created",
      render: (user) => (
        <span className="muted-cell">
          {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(user.createdAt))}
        </span>
      ),
    },
    {
      key: "access",
      header: "Access",
      align: "right",
      render: (user) => (
        <Select
          aria-label={`Change status for ${user.displayName}`}
          className="account-status-select"
          value={user.status === "pending" ? "pending" : user.status}
          onChange={(event) => void updateStatus(user.id, event.target.value as AccountStatus)}
        >
          {user.status === "pending" && (
            <option value="pending" disabled>
              Pending
            </option>
          )}
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="disabled">Disabled</option>
        </Select>
      ),
    },
  ];

  return (
    <div className="dashboard-page account-management-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> ADMINISTRATION
          </div>
          <h1>User access</h1>
          <p>Provision accounts and manage access status.</p>
        </div>
        <Button variant="secondary" onClick={refreshUsers}>
          <Shield size={15} /> Refresh
        </Button>
      </div>
      <div className="demo-banner">
        <span className="demo-label">ACCESS CONTROL</span>
        <span>
          Privileged roles are assigned by Super Admin. Public registration is limited to pending Landowner
          accounts.
        </span>
      </div>
      <Card className="account-table-card">
        <CardHeader>
          <div>
            <CardTitle>Accounts</CardTitle>
            <CardDescription>Account credentials are never displayed here.</CardDescription>
          </div>
          <CardAction>
            {canCreateAccounts && (
              <Dialog
                trigger={
                  <Button onClick={() => setDialogOpen(true)}>
                    <Plus size={15} /> Create account
                  </Button>
                }
                title="Provision an account"
                description="Create an initial account that remains pending until reviewed."
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                footer={
                  <>
                    <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" form="create-account-form" disabled={loading}>
                      Create pending account
                    </Button>
                  </>
                }
              >
                <CreateAccountForm
                  onCreated={(user) => {
                    setUsers((current) => [user as AccountRow, ...current]);
                    setDialogOpen(false);
                  }}
                />
              </Dialog>
            )}
          </CardAction>
        </CardHeader>
        {loading ? (
          <div className="account-loading">
            <Skeleton className="h-10" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : error ? (
          <ErrorState onRetry={refreshUsers} />
        ) : users.length === 0 ? (
          <EmptyState
            title="No accounts yet"
            description="Account records will appear here after an administrator provisions them."
          />
        ) : (
          <DataTable columns={columns} rows={users} caption="User access accounts" />
        )}
      </Card>
      <p className="dashboard-footnote">
        Initial passwords must be shared through an approved secure channel; no email or external identity
        integration is configured.
      </p>
    </div>
  );
}
