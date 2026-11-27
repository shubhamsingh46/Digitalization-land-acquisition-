import { z } from "zod";
import { PROJECT_STATUSES, PROJECT_TYPES } from "../projects/project.types.js";

const dateValue = z.string().date();

export const analyticsFilterSchema = z
  .object({
    state: z.string().trim().min(1).max(80).optional(),
    district: z.string().trim().min(1).max(100).optional(),
    projectType: z.enum(PROJECT_TYPES).optional(),
    projectStatus: z.enum(PROJECT_STATUSES).optional(),
    fromDate: dateValue.optional(),
    toDate: dateValue.optional(),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.fromDate && input.toDate && input.fromDate > input.toDate) {
      context.addIssue({
        code: "custom",
        path: ["fromDate"],
        message: "Start date must be on or before end date.",
      });
    }
  });

export const reportTypeSchema = z.enum(["projects", "compensation", "districts", "delay-risk"]);

export type AnalyticsFilters = z.infer<typeof analyticsFilterSchema>;
export type ReportType = z.infer<typeof reportTypeSchema>;
