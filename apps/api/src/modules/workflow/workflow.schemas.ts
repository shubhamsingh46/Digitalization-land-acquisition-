import { z } from "zod";
import { WORKFLOW_ELIGIBLE_ROLES, WORKFLOW_STAGE_KEYS } from "./workflow.types.js";

const mongoId = z.string().regex(/^[a-f\d]{24}$/i, "Identifier is invalid.");

export const workflowConfigurationSchema = z
  .object({
    stages: z
      .array(
        z
          .object({
            key: z.enum(WORKFLOW_STAGE_KEYS),
            label: z.string().trim().min(3).max(100),
            requiredRoles: z
              .array(z.enum(WORKFLOW_ELIGIBLE_ROLES))
              .min(1)
              .max(WORKFLOW_ELIGIBLE_ROLES.length),
            assignedOfficerId: mongoId.nullable().optional(),
          })
          .strict(),
      )
      .length(WORKFLOW_STAGE_KEYS.length),
  })
  .strict()
  .refine(
    (configuration) =>
      new Set(configuration.stages.map((stage) => stage.key)).size === WORKFLOW_STAGE_KEYS.length,
    {
      message: "Every illustrative stage must appear exactly once.",
      path: ["stages"],
    },
  );

export const workflowDecisionSchema = z
  .object({
    remarks: z.string().trim().max(1000).optional().default(""),
  })
  .strict();

export const workflowRejectionSchema = z
  .object({
    reason: z.string().trim().min(10, "Provide a reason with at least 10 characters.").max(1000),
  })
  .strict();

export const workflowCommentSchema = z
  .object({
    comment: z.string().trim().min(1).max(1000),
  })
  .strict();

export const workflowResubmissionSchema = z
  .object({
    note: z.string().trim().min(10, "Provide a response with at least 10 characters.").max(1000),
  })
  .strict();

export const notificationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    unreadOnly: z.enum(["true", "false"]).default("false"),
  })
  .strict();

export type WorkflowConfigurationInput = z.infer<typeof workflowConfigurationSchema>;
