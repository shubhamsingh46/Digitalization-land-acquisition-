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
export const COMPENSATION_STATUSES = ["not_assessed", "assessed", "approved", "paid", "disputed"] as const;
export const VERIFICATION_STATUSES = ["unverified", "pending_review", "verified", "rejected"] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type AcquisitionStage = (typeof ACQUISITION_STAGES)[number];
export type LandClassification = (typeof LAND_CLASSIFICATIONS)[number];
export type AcquisitionStatus = (typeof ACQUISITION_STATUSES)[number];
export type CompensationStatus = (typeof COMPENSATION_STATUSES)[number];
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export type GeoJsonGeometry =
  { type: "Point"; coordinates: [number, number] } | { type: "Polygon"; coordinates: number[][][] };
