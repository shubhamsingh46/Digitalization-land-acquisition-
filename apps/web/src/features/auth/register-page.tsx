import { ArrowLeft, CheckCircle2, Layers3, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form";
import { useAuth } from "./use-auth";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await register(displayName.trim(), email.trim(), password);
      navigate("/pending-access", { replace: true });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Registration could not be submitted.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card register-card">
        <Link to="/login" className="auth-brand">
          <span className="auth-brand-mark">
            <Layers3 size={20} />
          </span>
          <span>
            <strong>
              LAND<span>OS</span>
            </strong>
            <small>ACQUISITION PLATFORM</small>
          </span>
        </Link>
        <div className="auth-heading">
          <div className="auth-kicker">LANDOWNER ACCESS</div>
          <h1>Request an account</h1>
          <p>Create a landowner account for administrator review.</p>
        </div>
        <div className="pending-notice">
          <ShieldCheck size={18} />
          <span>
            <strong>Approval required</strong>
            <small>Your account remains pending until reviewed by an administrator.</small>
          </span>
        </div>
        <form className="auth-form" onSubmit={handleSubmit}>
          <FormField label="Full name" htmlFor="register-name">
            <Input
              id="register-name"
              autoComplete="name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              minLength={2}
              maxLength={120}
            />
          </FormField>
          <FormField label="Email address" htmlFor="register-email">
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              maxLength={254}
            />
          </FormField>
          <FormField
            label="Password"
            htmlFor="register-password"
            hint="Use at least 12 characters. Do not reuse a password from another service."
          >
            <Input
              id="register-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={12}
              maxLength={128}
            />
          </FormField>
          <FormField label="Confirm password" htmlFor="register-confirm">
            <Input
              id="register-confirm"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              minLength={12}
              maxLength={128}
            />
          </FormField>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          <Button className="auth-submit" type="submit" disabled={submitting}>
            {submitting ? "Submitting request…" : "Submit for review"}
            <CheckCircle2 size={16} />
          </Button>
        </form>
        <p className="auth-register-copy">
          <Link to="/login">
            <ArrowLeft size={13} /> Back to sign in
          </Link>
        </p>
      </section>
      <footer className="auth-footer">
        <span>LANDOS · ODISHA PROTOTYPE</span>
        <span>Personal information is for this demonstration only.</span>
      </footer>
    </main>
  );
}
