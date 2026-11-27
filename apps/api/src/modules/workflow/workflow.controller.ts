import type { Request, Response } from "express";
import { ApiError } from "../../shared/api-error.js";
import {
  notificationQuerySchema,
  workflowCommentSchema,
  workflowConfigurationSchema,
  workflowDecisionSchema,
  workflowRejectionSchema,
  workflowResubmissionSchema,
} from "./workflow.schemas.js";
import { WORKFLOW_STAGE_KEYS, type WorkflowStageKey } from "./workflow.types.js";
import { workflowService } from "./workflow.service.js";
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from "../notifications/notification.service.js";
import { z } from "zod";

const notificationPreferencesSchema = z
  .object({
    workflow: z.boolean(),
    compensation: z.boolean(),
    documents: z.boolean(),
    project_delay: z.boolean(),
  })
  .strict();

function param(value: string | string[] | undefined, name: string) {
  if (typeof value !== "string")
    throw new ApiError(404, `${name.toUpperCase()}_NOT_FOUND`, `${name} was not found.`);
  return value;
}

function stageParam(value: string | string[] | undefined): WorkflowStageKey {
  if (typeof value !== "string" || !WORKFLOW_STAGE_KEYS.includes(value as WorkflowStageKey)) {
    throw new ApiError(404, "WORKFLOW_STAGE_NOT_FOUND", "Workflow stage was not found.");
  }
  return value as WorkflowStageKey;
}

export const workflowController = {
  async getProjectWorkflow(request: Request, response: Response) {
    response.status(200).json({
      data: { workflow: await workflowService.getForProject(param(request.params.projectId, "Project")) },
    });
  },
  async initializeProjectWorkflow(request: Request, response: Response) {
    const workflow = await workflowService.initialize(
      param(request.params.projectId, "Project"),
      request.auth!.user,
      String(request.id),
    );
    response.status(201).json({ data: { workflow } });
  },
  async configureProjectWorkflow(request: Request, response: Response) {
    const workflow = await workflowService.configure(
      param(request.params.projectId, "Project"),
      workflowConfigurationSchema.parse(request.body),
      request.auth!.user,
      String(request.id),
    );
    response.status(200).json({ data: { workflow } });
  },
  async approveStage(request: Request, response: Response) {
    const { remarks } = workflowDecisionSchema.parse(request.body);
    const workflow = await workflowService.approve(
      param(request.params.projectId, "Project"),
      stageParam(request.params.stageKey),
      remarks,
      request.auth!.user,
      String(request.id),
    );
    response.status(200).json({ data: { workflow } });
  },
  async rejectStage(request: Request, response: Response) {
    const { reason } = workflowRejectionSchema.parse(request.body);
    const workflow = await workflowService.reject(
      param(request.params.projectId, "Project"),
      stageParam(request.params.stageKey),
      reason,
      request.auth!.user,
      String(request.id),
    );
    response.status(200).json({ data: { workflow } });
  },
  async resubmitStage(request: Request, response: Response) {
    const { note } = workflowResubmissionSchema.parse(request.body);
    const workflow = await workflowService.resubmit(
      param(request.params.projectId, "Project"),
      stageParam(request.params.stageKey),
      note,
      request.auth!.user,
      String(request.id),
    );
    response.status(200).json({ data: { workflow } });
  },
  async addComment(request: Request, response: Response) {
    const { comment } = workflowCommentSchema.parse(request.body);
    const workflow = await workflowService.comment(
      param(request.params.projectId, "Project"),
      stageParam(request.params.stageKey),
      comment,
      request.auth!.user,
      String(request.id),
    );
    response.status(200).json({ data: { workflow } });
  },
  async listPendingApprovals(request: Request, response: Response) {
    response.status(200).json({ data: await workflowService.listPendingApprovals(request.auth!.user) });
  },
  async listEligibleOfficers(_request: Request, response: Response) {
    response.status(200).json({ data: { items: await workflowService.listEligibleOfficers() } });
  },
  async listNotifications(request: Request, response: Response) {
    response.status(200).json({
      data: await workflowService.listNotifications(
        request.auth!.user.id,
        notificationQuerySchema.parse(request.query),
      ),
    });
  },
  async markNotificationRead(request: Request, response: Response) {
    const notification = await workflowService.markNotificationRead(
      param(request.params.notificationId, "Notification"),
      request.auth!.user.id,
    );
    response.status(200).json({ data: { notification } });
  },
  async getNotificationPreferences(request: Request, response: Response) {
    response
      .status(200)
      .json({ data: { preferences: await getNotificationPreferences(request.auth!.user.id) } });
  },
  async updateNotificationPreferences(request: Request, response: Response) {
    const preferences = notificationPreferencesSchema.parse(request.body);
    response.status(200).json({
      data: { preferences: await updateNotificationPreferences(request.auth!.user.id, preferences) },
    });
  },
};
