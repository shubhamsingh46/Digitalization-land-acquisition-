import { z } from "zod";
import {
  ACQUISITION_STAGES,
  ACQUISITION_STATUSES,
  COMPENSATION_STATUSES,
  LAND_CLASSIFICATIONS,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  VERIFICATION_STATUSES,
} from "./project.types.js";

const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Enter a valid calendar date.");
const mongoId = z.string().regex(/^[a-f\d]{24}$/i, "Identifier is invalid.");
const coordinate = z.number().finite();
const position = z.tuple([coordinate.min(-180).max(180), coordinate.min(-90).max(90)]);
const polygonRing = z
  .array(position)
  .min(4)
  .max(10_000)
  .refine((ring) => {
    const first = ring[0]!;
    const last = ring[ring.length - 1]!;
    return first[0] === last[0] && first[1] === last[1];
  }, "Polygon rings must be closed.");
export const geoJsonPolygonSchema = z
  .object({
    type: z.literal("Polygon"),
    coordinates: z.array(polygonRing).min(1).max(10),
  })
  .strict();
const projectFields = {
  projectName: z.string().trim().min(3).max(160),
  projectIdentifier: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9-]{2,39}$/),
  projectType: z.enum(PROJECT_TYPES),
  description: z.string().trim().min(10).max(2000),
  state: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(100),
  village: z.string().trim().min(2).max(120),
  implementingAgency: z.string().trim().min(2).max(160),
  projectBudget: z.number().finite().min(0).max(1_000_000_000_000),
  requiredLandAreaAcres: z.number().finite().min(0.01).max(1_000_000),
  projectStartDate: dateField,
  expectedCompletionDate: dateField,
  boundary: geoJsonPolygonSchema.nullable().optional().default(null),
  currentAcquisitionStage: z.enum(ACQUISITION_STAGES),
  projectStatus: z.enum(PROJECT_STATUSES),
  responsibleOfficer: mongoId.optional(),
};

function datesInOrder<T extends { projectStartDate: string; expectedCompletionDate: string }>(value: T) {
  return value.expectedCompletionDate > value.projectStartDate;
}

export const createProjectSchema = z
  .object(projectFields)
  .strict()
  .refine(datesInOrder, {
    message: "Expected completion must be after the project start date.",
    path: ["expectedCompletionDate"],
  });
export const updateProjectSchema = createProjectSchema;

export const projectListQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    state: z.string().trim().max(80).optional(),
    district: z.string().trim().max(100).optional(),
    projectType: z.enum(PROJECT_TYPES).optional(),
    projectStatus: z.enum(PROJECT_STATUSES).optional(),
    currentAcquisitionStage: z.enum(ACQUISITION_STAGES).optional(),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z
      .enum(["projectName", "createdAt", "projectBudget", "expectedCompletionDate", "projectStatus"])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
    includeArchived: z.enum(["true", "false"]).default("false"),
  })
  .strict();

export const geoJsonGeometrySchema = z
  .union([
    z
      .object({
        type: z.literal("Point"),
        coordinates: position,
      })
      .strict(),
    geoJsonPolygonSchema,
  ])
  .nullable();

export const parcelInputSchema = z
  .object({
    parcelIdentifier: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9-]{1,59}$/),
    surveyNumber: z.string().trim().min(1).max(80),
    village: z.string().trim().min(2).max(120),
    district: z.string().trim().min(2).max(100),
    landAreaAcres: z.number().finite().min(0.001).max(100_000),
    landClassification: z.enum(LAND_CLASSIFICATIONS),
    acquisitionStatus: z.enum(ACQUISITION_STATUSES),
    compensationStatus: z.enum(COMPENSATION_STATUSES),
    geometry: geoJsonGeometrySchema.optional().default(null),
  })
  .strict();

export const parcelListQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    projectId: mongoId.optional(),
    district: z.string().trim().max(100).optional(),
    village: z.string().trim().max(120).optional(),
    acquisitionStatus: z.enum(ACQUISITION_STATUSES).optional(),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(10),
    sortOrder: z.enum(["asc", "desc"]).default("asc"),
  })
  .strict();

export const parcelMapQuerySchema = z
  .object({
    projectId: mongoId.optional(),
    district: z.string().trim().max(100).optional(),
    village: z.string().trim().max(120).optional(),
    acquisitionStatus: z.enum(ACQUISITION_STATUSES).optional(),
    west: z.coerce.number().min(-180).max(180).optional(),
    south: z.coerce.number().min(-90).max(90).optional(),
    east: z.coerce.number().min(-180).max(180).optional(),
    north: z.coerce.number().min(-90).max(90).optional(),
    limit: z.coerce.number().int().min(1).max(1000).default(500),
  })
  .strict()
  .superRefine((query, context) => {
    const bounds = [query.west, query.south, query.east, query.north];
    const present = bounds.filter((value) => value !== undefined).length;
    if (present !== 0 && present !== 4) {
      context.addIssue({ code: "custom", message: "Provide all four viewport bounds.", path: ["west"] });
    }
    if (query.west !== undefined && query.east !== undefined && query.west >= query.east) {
      context.addIssue({ code: "custom", message: "West must be less than east.", path: ["west"] });
    }
    if (query.south !== undefined && query.north !== undefined && query.south >= query.north) {
      context.addIssue({ code: "custom", message: "South must be less than north.", path: ["south"] });
    }
  });

export type ParcelMapQueryInput = z.infer<typeof parcelMapQuerySchema>;

export const landownerInputSchema = z
  .object({
    userId: mongoId.nullable().optional().default(null),
    name: z.string().trim().min(2).max(160),
    email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9 ()-]{8,24}$/),
    address: z.string().trim().max(500).optional().default(""),
    verificationStatus: z.enum(VERIFICATION_STATUSES).default("unverified"),
    relatedParcelIds: z
      .array(mongoId)
      .max(100)
      .default([])
      .refine((ids) => new Set(ids).size === ids.length, "Related parcels must be unique."),
    documents: z
      .array(
        z
          .object({
            documentType: z.enum(["identity_proof", "title_deed", "consent", "other"]),
            status: z.enum(["not_received", "received", "verified"]),
          })
          .strict(),
      )
      .max(20)
      .default([]),
  })
  .strict();

export const landownerListQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(10),
  })
  .strict();

export type ProjectInput = z.infer<typeof createProjectSchema>;
export type ParcelInput = z.infer<typeof parcelInputSchema>;
export type LandownerInput = z.infer<typeof landownerInputSchema>;
