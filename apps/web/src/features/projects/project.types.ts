export const PROJECT_TYPES = ["highway", "rail", "irrigation", "industrial", "urban", "other"] as const;
export const PROJECT_STATUSES = ["planned", "in_progress", "on_hold", "completed", "cancelled"] as const;
export const ACQUISITION_STAGES = [
  "planning",
  "notification",
  "survey",
  "valuation",
  "award",
  "compensation",
  "possession",
  "rehabilitation",
  "completed",
] as const;
export const LAND_CLASSIFICATIONS = [
  "agricultural",
  "residential",
  "commercial",
  "industrial",
  "forest",
  "government",
  "other",
] as const;
export const ACQUISITION_STATUSES = [
  "identified",
  "survey_pending",
  "notice_issued",
  "under_valuation",
  "award_pending",
  "compensation_in_progress",
  "acquired",
  "disputed",
] as const;
export type AcquisitionStatus = (typeof ACQUISITION_STATUSES)[number];
export const COMPENSATION_STATUSES = ["not_assessed", "assessed", "approved", "paid", "disputed"] as const;
export const VERIFICATION_STATUSES = ["unverified", "pending_review", "verified", "rejected"] as const;

export type GeoJsonPolygon = {
  type: "Polygon";
  coordinates: [number, number][][];
};

export type ProjectInput = {
  projectName: string;
  projectIdentifier: string;
  projectType: (typeof PROJECT_TYPES)[number];
  description: string;
  state: string;
  district: string;
  village: string;
  implementingAgency: string;
  projectBudget: number;
  requiredLandAreaAcres: number;
  projectStartDate: string;
  expectedCompletionDate: string;
  boundary?: GeoJsonPolygon | null;
  currentAcquisitionStage: (typeof ACQUISITION_STAGES)[number];
  projectStatus: (typeof PROJECT_STATUSES)[number];
  responsibleOfficer?: string;
};

export type Project = Omit<ProjectInput, "responsibleOfficer"> & {
  id: string;
  responsibleOfficer: { id: string; displayName: string } | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ParcelInput = {
  parcelIdentifier: string;
  surveyNumber: string;
  village: string;
  district: string;
  landAreaAcres: number;
  landClassification: (typeof LAND_CLASSIFICATIONS)[number];
  acquisitionStatus: (typeof ACQUISITION_STATUSES)[number];
  compensationStatus: (typeof COMPENSATION_STATUSES)[number];
  geometry: { type: "Point"; coordinates: [number, number] } | GeoJsonPolygon | null;
};

export type Parcel = ParcelInput & {
  id: string;
  project: { id: string; projectName: string; projectIdentifier: string } | null;
  projectId: string;
  ownerCount: number;
  createdAt: string;
  updatedAt: string;
};

export type LandownerInput = {
  userId?: string | null;
  name: string;
  email?: string;
  phone: string;
  address?: string;
  verificationStatus: (typeof VERIFICATION_STATUSES)[number];
  relatedParcelIds: string[];
  documents: {
    documentType: "identity_proof" | "title_deed" | "consent" | "other";
    status: "not_received" | "received" | "verified";
  }[];
};

export type Landowner = LandownerInput & {
  id: string;
  userId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PageResult<T> = { items: T[]; page: number; pageSize: number; total: number; totalPages: number };
