import { ArrowRight, Sparkles } from "lucide-react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";

export function SectionPage({ title, description }: { title: string; description: string }) {
  const navigate = useNavigate();
  return (
    <div className="dashboard-page section-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> DEMONSTRATION WORKSPACE
          </div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>
      <div className="demo-banner">
        <span className="demo-label">FOUNDATION</span>
        <span>
          This module is scaffolded for the approved project roadmap and has no connected records yet.
        </span>
      </div>
      <Card className="section-empty-card">
        <EmptyState
          icon={Sparkles}
          title="A dedicated workspace is coming next"
          description="This screen is part of the UI foundation. Project data, approvals, and actions will be added in their respective implementation phases."
          action={
            <Button variant="ghost" onClick={() => navigate("/")}>
              Back to overview <ArrowRight size={15} />
            </Button>
          }
        />
      </Card>
    </div>
  );
}
