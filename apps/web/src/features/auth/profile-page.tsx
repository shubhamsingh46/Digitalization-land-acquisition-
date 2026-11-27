import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/form";
import { useAuth } from "./use-auth";
import { ROLE_LABELS, type AuthUser } from "./auth.types";
import { apiRequest } from "@/lib/api-client";

export function ProfilePage() {
  const { state, retrySession } = useAuth();
  const user = state.status === "authenticated" ? state.user : null;
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!user) return null;

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await apiRequest<{ user: AuthUser }>("/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ displayName }),
      });
      setDisplayName(result.user.displayName);
      await retrySession();
      toast.success("Profile updated");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Profile could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dashboard-page space-y-6">
      <header className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" />
            ACCOUNT
          </div>
          <h1>My profile</h1>
          <p>Review the identity and access role on your signed-in account.</p>
        </div>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>Account details</CardTitle>
          <CardDescription>Your role is assigned and verified by the server.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="form-stack max-w-xl" onSubmit={(event) => void saveProfile(event)}>
            <FormField label="Display name" htmlFor="profile-name">
              <Input
                id="profile-name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                minLength={2}
                maxLength={120}
                required
              />
            </FormField>
            <FormField label="Email" htmlFor="profile-email">
              <Input id="profile-email" value={user.email} readOnly />
            </FormField>
            <FormField label="Role" htmlFor="profile-role">
              <Input id="profile-role" value={ROLE_LABELS[user.role]} readOnly />
            </FormField>
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" disabled={saving || displayName.trim() === user.displayName}>
              {saving ? "Saving…" : "Save profile"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
