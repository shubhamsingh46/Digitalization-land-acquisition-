import { z } from "zod";

export const delayPredictionSchema = z
  .object({
    project_type: z.enum(["highway", "rail", "irrigation", "industrial", "urban", "other"]),
    required_land_area_acres: z.number().finite().min(0.01).max(1_000_000),
    affected_parcels: z.number().int().min(0).max(100_000),
    pending_approvals: z.number().int().min(0).max(1_000),
    compensation_completion_percent: z.number().finite().min(0).max(100),
    documentation_completion_percent: z.number().finite().min(0).max(100),
    workflow_stages_pending: z.number().int().min(0).max(13),
    historical_processing_duration_days: z.number().int().min(0).max(5_000),
  })
  .strict();
