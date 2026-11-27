import { ArrowLeft, CheckCircle2, ShieldX } from "lucide-react";
import { Link } from "react-router";

export function PendingAccessPage() {
  return (
    <main className="auth-page">
      <section className="auth-card access-result-card">
        <div className="result-icon result-pending">
          <CheckCircle2 size={23} />
        </div>
        <div className="auth-kicker">REQUEST RECEIVED</div>
        <h1>Approval is pending</h1>
        <p>
          Your landowner account has been submitted for administrator review. You can sign in after it is
          activated.
        </p>
        <Link className="result-link" to="/login">
          <ArrowLeft size={15} /> Return to sign in
        </Link>
      </section>
    </main>
  );
}

export function ForbiddenPage() {
  return (
    <main className="auth-page">
      <section className="auth-card access-result-card">
        <div className="result-icon result-forbidden">
          <ShieldX size={23} />
        </div>
        <div className="auth-kicker">ACCESS CONTROL</div>
        <h1>Access not permitted</h1>
        <p>
          Your account does not have permission to open this workspace. Contact your administrator if you
          believe this is incorrect.
        </p>
        <Link className="result-link" to="/">
          <ArrowLeft size={15} /> Return to your dashboard
        </Link>
      </section>
    </main>
  );
}
