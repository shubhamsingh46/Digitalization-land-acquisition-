import { ArrowRight, Eye, EyeOff, Layers3, LockKeyhole } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { useAuth } from "./use-auth";

export function LoginPage() {
  const { state, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  if (state.status === "authenticated") return <Navigate to="/" replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.code === "ACCOUNT_NOT_ACTIVE") {
        setError("This account is awaiting administrator approval or is currently unavailable.");
      } else {
        setError(requestError instanceof Error ? requestError.message : "Sign in failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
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
          <div className="auth-kicker">SECURE ACCESS</div>
          <h1>Welcome back</h1>
          <p>Sign in to your government land acquisition workspace.</p>
        </div>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="auth-label" htmlFor="login-email">
            Work email
          </label>
          <Input
            id="login-email"
            type="email"
            autoComplete="username"
            placeholder="you@department.gov.in"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            maxLength={254}
          />
          <div className="auth-password-label">
            <label className="auth-label" htmlFor="login-password">
              Password
            </label>
            <span>
              <LockKeyhole size={12} /> Secure session
            </span>
          </div>
          <div className="auth-password-input">
            <Input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              maxLength={128}
            />
            <button
              type="button"
              className="password-visibility"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          <Button className="auth-submit" type="submit" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in securely"}
            <ArrowRight size={16} />
          </Button>
        </form>
        <div className="auth-separator">
          <span>DEMO ENVIRONMENT</span>
        </div>
        <p className="auth-register-copy">
          Landowner access? <Link to="/register">Request an account</Link>
        </p>
        <p className="auth-disclaimer">
          Access is limited to approved accounts. This prototype is not connected to government identity
          systems.
        </p>
      </section>
      <footer className="auth-footer">
        <span>LANDOS · ODISHA PROTOTYPE</span>
        <span>Secure access portal</span>
      </footer>
    </main>
  );
}
