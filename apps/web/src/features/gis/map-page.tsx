import { ParcelMap } from "./parcel-map";

export function MapPage() {
  return (
    <div className="dashboard-page">
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="kicker-dot" /> GIS WORKSPACE
          </div>
          <h1>Land parcel map</h1>
          <p>Explore only parcel and project geometries stored in this demonstration workspace.</p>
        </div>
      </div>
      <div className="demo-banner">
        <span className="demo-label">GEOMETRY SOURCE</span>
        <span>
          Maps do not infer parcel boundaries. Add user-provided or clearly labeled sample GeoJSON to see
          parcel shapes.
        </span>
      </div>
      <ParcelMap />
    </div>
  );
}
