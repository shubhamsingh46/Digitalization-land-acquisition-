import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { ParcelTable } from "./parcel-table";

export function ParcelsPage() {
  return (
    <div className="dashboard-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> DEMO PARCEL REGISTER
          </div>
          <h1>Land parcels</h1>
          <p>Search parcel, survey, district, and acquisition status records.</p>
        </div>
        <Link className="button bg-card text-foreground border border-border" to="/projects">
          View projects <ArrowRight size={15} />
        </Link>
      </div>
      <div className="demo-banner">
        <span className="demo-label">OWNER PRIVACY</span>
        <span>
          Parcel rows show an owner count only. Names and contact data require the restricted landowner
          workspace.
        </span>
      </div>
      <ParcelTable />
      <p className="dashboard-footnote">
        To add parcel records, open an active project and use its parcel register.{" "}
        <Link to="/projects" className="text-link">
          Browse projects
        </Link>
        .
      </p>
    </div>
  );
}
