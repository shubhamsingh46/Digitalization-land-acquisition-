import { z } from "zod";
const id = z.string().regex(/^[a-f\d]{24}$/i);
export const documentMetadataSchema = z
  .object({
    projectId: id,
    parcelId: id.nullable().optional(),
    landownerId: id.nullable().optional(),
    compensationId: id.nullable().optional(),
    category: z.enum([
      "identity_proof",
      "title_deed",
      "survey",
      "assessment",
      "notification",
      "agreement",
      "other",
    ]),
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(500).default(""),
    previousDocumentId: id.optional(),
  })
  .strict();
export const documentReviewSchema = z
  .object({ status: z.enum(["verified", "rejected"]), note: z.string().trim().max(500).default("") })
  .strict();
