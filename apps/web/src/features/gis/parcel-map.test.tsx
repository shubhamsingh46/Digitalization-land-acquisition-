import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeatureCollection, Geometry } from "geojson";
import type { AcquisitionStatus } from "@/features/projects/project.types";
import type { ParcelProperties } from "./parcel-map";
import { ParcelMap } from "./parcel-map";

vi.mock("leaflet", () => ({
  default: {
    geoJSON: () => ({
      addData: () => undefined,
      getBounds: () => ({ isValid: () => false }),
    }),
    circleMarker: () => ({}),
  },
}));

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: { children: ReactNode }) => <div data-testid="leaflet-map">{children}</div>,
  TileLayer: () => null,
  Popup: ({ children }: { children: ReactNode }) => <div role="dialog">{children}</div>,
  useMap: () => ({ fitBounds: vi.fn() }),
  GeoJSON: ({
    data,
    onEachFeature,
  }: {
    data: FeatureCollection;
    onEachFeature?: (feature: never, layer: never) => void;
  }) => {
    const features = "features" in data ? data.features : [];
    return (
      <div>
        {features.map((feature) => {
          let clickHandler: (() => void) | undefined;
          const layer = {
            on: (_event: string, handler: () => void) => {
              clickHandler = handler;
            },
            getBounds: () => ({ isValid: () => true, getCenter: () => ({ lat: 20.5, lng: 85.8 }) }),
          };
          onEachFeature?.(feature as never, layer as never);
          const properties = feature.properties as ParcelProperties;
          return (
            <button key={properties.parcelId} type="button" onClick={() => clickHandler?.()}>
              {properties.parcelIdentifier}
            </button>
          );
        })}
      </div>
    );
  },
}));

const projectId = "507f1f77bcf86cd799439011";
const payload: FeatureCollection<Geometry, ParcelProperties> & {
  projectBoundary: Geometry | null;
  project: { id: string; name: string; identifier: string };
  limit: number;
  truncated: boolean;
  coordinateReference: string;
} = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      id: "parcel-1",
      geometry: { type: "Point", coordinates: [0, 0] },
      properties: {
        parcelId: "parcel-1",
        parcelIdentifier: "DEMO-PCL-01",
        surveyNumber: "SYN-101",
        projectId,
        projectName: "Synthetic Demo Project",
        projectIdentifier: "DEMO-001",
        district: "Demo District",
        village: "Demo Village",
        landAreaAcres: 1.5,
        landClassification: "agricultural",
        acquisitionStatus: "acquired" as AcquisitionStatus,
        compensationStatus: "paid",
        ownerCount: 2,
      },
    },
  ],
  projectBoundary: null,
  project: { id: projectId, name: "Synthetic Demo Project", identifier: "DEMO-001" },
  limit: 500,
  truncated: false,
  coordinateReference: "WGS84 / CRS84 (longitude, latitude)",
};

describe("parcel map interactions", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ data: payload }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("selects a parcel shape and opens a popup with its parcel details", async () => {
    render(<ParcelMap fixedProjectId={projectId} />);
    const parcelShape = await screen.findByRole("button", { name: "DEMO-PCL-01" });
    fireEvent.click(parcelShape);
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
    expect(screen.getByText("Survey SYN-101")).toBeTruthy();
    expect(screen.getByText("Demo Village, Demo District")).toBeTruthy();
    expect(screen.getByText(/personal details are restricted/i)).toBeTruthy();
  });
});
