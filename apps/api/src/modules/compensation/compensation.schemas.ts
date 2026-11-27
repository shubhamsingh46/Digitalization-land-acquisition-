import { z } from "zod";
const id = z.string().regex(/^[a-f\d]{24}$/i);
export const compensationCreateSchema = z
  .object({
    projectId: id,
    parcelId: id,
    landownerId: id,
    assessedAmount: z.number().finite().min(0).max(1_000_000_000_000),
    assessmentNotes: z.string().trim().max(1000).default(""),
  })
  .strict();
export const compensationDecisionSchema = z.discriminatedUnion("decision", [
  z
    .object({
      decision: z.literal("approve"),
      approvedAmount: z.number().finite().min(0).max(1_000_000_000_000),
      note: z.string().trim().max(1000).default(""),
    })
    .strict(),
  z.object({ decision: z.literal("reject"), reason: z.string().trim().min(5).max(1000) }).strict(),
]);
export const demoPaymentSchema = z
  .object({ paymentDate: z.string().date(), demoReference: z.string().trim().min(3).max(60) })
  .strict();
