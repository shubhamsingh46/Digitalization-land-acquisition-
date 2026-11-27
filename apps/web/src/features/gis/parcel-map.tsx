import { useCallback, useEffect, useMemo, useState } from "react";
import L, { type LatLngExpression, type Layer } from "leaflet";
import { GeoJSON, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { Filter, MapPinned } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";
import type { Project, PageResult } from "@/features/projects/project.types";
import { ACQUISITION_STATUSES, type AcquisitionStatus } from "@/features/projects/project.types";

export type ParcelProperties = {
  parcelId: string;
  parcelIdentifier: string;
  surveyNumber: string;
  projectId: string;
  projectName: string;
  projectIdentifier: string;
  district: string;
  village: string;
  landAreaAcres: number;
  landClassification: string;
  acquisitionStatus: AcquisitionStatus;
  compensationStatus: string;
  ownerCount: number;
};
type ParcelFeature = Feature<Geometry, ParcelProperties>;
type MapPayload = {
  type: "FeatureCollection";
  features: ParcelFeature[];
  projectBoundary: Geometry | null;
  project: { id: string; name: string; identifier: string } | null;
  limit: number;
  truncated: boolean;
  coordinateReference: string;
};
type MapFilters = { projectId: string; district: string; village: string; acquisitionStatus: string };
const COLORS: Record<string, string> = { acquired: "#23744f", disputed: "#bd493e" };
const DEFAULT_COLOR = "#be8128";
const TILE_URL = import.meta.env.VITE_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const label = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const parcelColor = (status: string) => COLORS[status] ?? DEFAULT_COLOR;

function FitGeoJson({
  data,
  boundary,
}: {
  data: FeatureCollection<Geometry, ParcelProperties>;
  boundary: Geometry | null;
}) {
  const map = useMap();
  useEffect(() => {
    const layer = L.geoJSON(data);
    if (boundary) layer.addData(boundary as GeoJSON.GeoJsonObject);
    const bounds = layer.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds.pad(0.12), { maxZoom: 16, animate: false });
  }, [boundary, data, map]);
  return null;
}

function FeatureMap({
  payload,
  onSelect,
}: {
  payload: MapPayload;
  onSelect: (feature: ParcelFeature, position: LatLngExpression) => void;
}) {
  const collection = useMemo<FeatureCollection<Geometry, ParcelProperties>>(
    () => ({ type: "FeatureCollection", features: payload.features }),
    [payload.features],
  );
  const onEachFeature = useCallback(
    (feature: ParcelFeature, layer: Layer) => {
      layer.on("click", () => {
        const spatialLayer = layer as Layer & {
          getBounds?: () => L.LatLngBounds;
          getLatLng?: () => L.LatLng;
        };
        const bounds = spatialLayer.getBounds?.();
        const position = bounds?.isValid() ? bounds.getCenter() : spatialLayer.getLatLng?.();
        if (position && feature.properties) onSelect(feature, [position.lat, position.lng]);
      });
    },
    [onSelect],
  );
  const style = useCallback(
    (feature?: GeoJSON.Feature<Geometry, ParcelProperties>) => ({
      color: parcelColor(feature?.properties?.acquisitionStatus ?? ""),
      fillColor: parcelColor(feature?.properties?.acquisitionStatus ?? ""),
      weight: 2,
      opacity: 0.92,
      fillOpacity: 0.38,
    }),
    [],
  );
  const pointToLayer = useCallback(
    (_feature: GeoJSON.Feature, latlng: L.LatLng) =>
      L.circleMarker(latlng, {
        radius: 7,
        weight: 2,
        color: "#ffffff",
        fillColor: parcelColor(
          (_feature.properties as ParcelProperties | undefined)?.acquisitionStatus ?? "",
        ),
        fillOpacity: 0.9,
      }),
    [],
  );
  return (
    <>
      <FitGeoJson data={collection} boundary={payload.projectBoundary} />
      <GeoJSON data={collection} style={style} pointToLayer={pointToLayer} onEachFeature={onEachFeature} />
      {payload.projectBoundary && (
        <GeoJSON
          data={payload.projectBoundary}
          style={{ color: "#286b9c", weight: 3, opacity: 0.95, fillOpacity: 0.04, dashArray: "7 5" }}
        />
      )}
    </>
  );
}

export function ParcelMap({
  fixedProjectId,
  initialDistrict = "",
  initialVillage = "",
}: {
  fixedProjectId?: string;
  initialDistrict?: string;
  initialVillage?: string;
}) {
  const [filters, setFilters] = useState<MapFilters>({
    projectId: fixedProjectId ?? "",
    district: initialDistrict,
    village: initialVillage,
    acquisitionStatus: "",
  });
  const [payload, setPayload] = useState<MapPayload | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selected, setSelected] = useState<{ feature: ParcelFeature; position: LatLngExpression } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [projectLoadFailed, setProjectLoadFailed] = useState(false);
  const [tileFailed, setTileFailed] = useState(false);

  useEffect(() => {
    if (fixedProjectId) return;
    let active = true;
    void apiRequest<PageResult<Project>>("/projects?page=1&pageSize=100")
      .then((result) => {
        if (active) setProjects(result.items);
      })
      .catch(() => {
        if (active) setProjectLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [fixedProjectId]);
  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (filters.projectId) params.set("projectId", filters.projectId);
    if (filters.district.trim()) params.set("district", filters.district.trim());
    if (filters.village.trim()) params.set("village", filters.village.trim());
    if (filters.acquisitionStatus) params.set("acquisitionStatus", filters.acquisitionStatus);
    params.set("limit", "500");
    return params.toString();
  }, [filters]);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    setSelected(null);
    try {
      const result = await apiRequest<MapPayload>(`/parcels/map?${query}`);
      setPayload(result);
    } catch (error) {
      setFailed(true);
      toast.error("Could not load parcel map", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  }, [query]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  const selectFilter = (name: keyof MapFilters, value: string) =>
    setFilters((current) => ({ ...current, [name]: value }));
  const selectedProject = projects.find((project) => project.id === filters.projectId);
  const isEmpty = !loading && !failed && payload?.features.length === 0;

  return (
    <Card className="parcel-map-card">
      <CardHeader>
        <div>
          <CardTitle>{fixedProjectId ? "Project GIS map" : "National parcel map"}</CardTitle>
          <CardDescription>
            Stored GeoJSON parcel shapes with acquisition status overlays. Geometry remains blank until
            supplied.
          </CardDescription>
        </div>
        {payload && (
          <Badge tone="info">
            {payload.features.length}
            {payload.truncated ? "+" : ""} mapped parcels
          </Badge>
        )}
      </CardHeader>
      <CardContent>
        <div className="map-filters" aria-label="Map filters">
          {!fixedProjectId && (
            <label>
              <span>Project</span>
              <select
                value={filters.projectId}
                onChange={(event) => selectFilter("projectId", event.target.value)}
              >
                <option value="">All projects</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.projectIdentifier} · {project.projectName}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            <span>District</span>
            <input
              value={filters.district}
              onChange={(event) => selectFilter("district", event.target.value)}
              placeholder="All districts"
            />
          </label>
          <label>
            <span>Village</span>
            <input
              value={filters.village}
              onChange={(event) => selectFilter("village", event.target.value)}
              placeholder="All villages"
            />
          </label>
          <label>
            <span>Acquisition status</span>
            <select
              value={filters.acquisitionStatus}
              onChange={(event) => selectFilter("acquisitionStatus", event.target.value)}
            >
              <option value="">All statuses</option>
              {ACQUISITION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {label(status)}
                </option>
              ))}
            </select>
          </label>
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <Filter size={15} /> Refresh map
          </Button>
        </div>
        {projectLoadFailed && (
          <p className="map-inline-error" role="alert">
            Project filter options could not be loaded. You can still filter by district or village.
          </p>
        )}
        {payload?.truncated && (
          <p className="map-inline-warning" role="status">
            Showing the first {payload.limit} parcel shapes. Narrow the filters to inspect a smaller area.
          </p>
        )}
        {failed ? (
          <ErrorState onRetry={() => void load()} />
        ) : loading && !payload ? (
          <Skeleton className="h-96" />
        ) : (
          <div className="map-shell">
            <MapContainer
              className="parcel-leaflet-map"
              center={[0, 0]}
              zoom={2}
              minZoom={2}
              maxZoom={19}
              scrollWheelZoom
              preferCanvas
            >
              <TileLayer
                url={TILE_URL}
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
                eventHandlers={{ tileerror: () => setTileFailed(true), tileload: () => setTileFailed(false) }}
              />
              {payload && (
                <FeatureMap
                  payload={payload}
                  onSelect={(feature, position) => setSelected({ feature, position })}
                />
              )}
              {selected && (
                <Popup position={selected.position} eventHandlers={{ remove: () => setSelected(null) }}>
                  <div className="parcel-map-popup">
                    <strong>{selected.feature.properties.parcelIdentifier}</strong>
                    <span>Survey {selected.feature.properties.surveyNumber}</span>
                    <span>
                      {selected.feature.properties.village}, {selected.feature.properties.district}
                    </span>
                    <span>
                      {selected.feature.properties.landAreaAcres.toLocaleString("en-IN")} acres ·{" "}
                      {label(selected.feature.properties.landClassification)}
                    </span>
                    <span>Status: {label(selected.feature.properties.acquisitionStatus)}</span>
                    <span>Compensation: {label(selected.feature.properties.compensationStatus)}</span>
                    <span>
                      {selected.feature.properties.ownerCount} linked owner record(s); personal details are
                      restricted.
                    </span>
                  </div>
                </Popup>
              )}
            </MapContainer>
            <div className="map-legend" aria-label="Map legend">
              <strong>Legend</strong>
              <span>
                <i className="legend-boundary" /> Project boundary
              </span>
              <span>
                <i className="legend-acquired" /> Acquired
              </span>
              <span>
                <i className="legend-pending" /> Pending
              </span>
              <span>
                <i className="legend-disputed" /> Disputed
              </span>
            </div>
            {tileFailed && (
              <div className="map-tile-error" role="status">
                Base map tiles are unavailable. Parcel shapes may still be inspected.
              </div>
            )}
            {loading && payload && (
              <div className="map-loading-overlay" role="status">
                Updating map…
              </div>
            )}
            {isEmpty && (
              <div className="map-empty-overlay">
                <MapPinned size={20} />
                <strong>No parcel geometry in this view</strong>
                <span>
                  Add verified or clearly labeled demo GeoJSON to parcels to visualize their locations.
                </span>
              </div>
            )}
          </div>
        )}
        <p className="dashboard-footnote map-attribution-note">
          {payload?.project ? `${payload.project.identifier} · ` : ""}
          {selectedProject ? `${selectedProject.projectIdentifier} · ` : ""}
          {payload?.coordinateReference ?? "GeoJSON coordinates"}. OSM base tiles require an internet
          connection.
        </p>
      </CardContent>
    </Card>
  );
}
