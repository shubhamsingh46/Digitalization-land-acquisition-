import mongoose, { type HydratedDocument } from "mongoose";
import { Notification as NotificationModel } from "../../models/notification.model.js";
import { Project } from "../../models/project.model.js";
import { User } from "../../models/user.model.js";
import { WorkflowAudit } from "../../models/workflow-audit.model.js";
import { WorkflowCase } from "../../models/workflow-case.model.js";
import { ApiError } from "../../shared/api-error.js";
import { logger } from "../../shared/logger.js";
import { hasPermission, type PublicUser, type Role } from "../auth/auth.types.js";
import { projectStageService } from "../projects/project-stage.service.js";
import { createNotifications } from "../notifications/notification.service.js";
import { canActOnWorkflowStage, nextWorkflowStageKey, type WorkflowTransition } from "./workflow-rules.js";
import type { WorkflowConfigurationInput } from "./workflow.schemas.js";
import {
  WORKFLOW_ELIGIBLE_ROLES,
  WORKFLOW_STAGE_DEFINITIONS,
  type WorkflowHistoryAction,
  type WorkflowStageKey,
} from "./workflow.types.js";

type WorkflowDocument = HydratedDocument<import("../../models/workflow-case.model.js").WorkflowCaseRecord>;
type WorkflowEntryAction = {
  action: WorkflowHistoryAction;
  stageKey?: WorkflowStageKey | null;
  actor: PublicUser;
  note?: string;
  requestId?: string;
};

async function workflowDto(workflow: WorkflowDocument) {
  const actorIds = new Set<string>();
  for (const stage of workflow.stages) if (stage.decidedBy) actorIds.add(String(stage.decidedBy));
  for (const item of workflow.history) actorIds.add(String(item.actorId));
  for (const stage of workflow.stages)
    if (stage.assignedOfficerId) actorIds.add(String(stage.assignedOfficerId));
  const users = await User.find({ _id: { $in: [...actorIds] } })
    .select("displayName role")
    .lean();
  const userMap = new Map(
    users.map((user) => [
      String(user._id),
      { id: String(user._id), displayName: user.displayName, role: user.role },
    ]),
  );
  const configurationLocked = workflow.history.some(
    (item) => item.action !== "workflow_initialized" && item.action !== "configuration_updated",
  );
  return {
    id: workflow.id,
    projectId: String(workflow.projectId),
    currentStageKey: workflow.currentStageKey ?? null,
    status: workflow.status,
    configurationVersion: workflow.configurationVersion,
    configurationLocked,
    stages: workflow.stages
      .slice()
      .sort((left, right) => left.sequence - right.sequence)
      .map((stage) => ({
        key: stage.key,
        label: stage.label,
        sequence: stage.sequence,
        status: stage.status,
        requiredRoles: stage.requiredRoles,
        assignedOfficer: stage.assignedOfficerId
          ? (userMap.get(String(stage.assignedOfficerId)) ?? null)
          : null,
        startedAt: stage.startedAt ?? null,
        decidedAt: stage.decidedAt ?? null,
        decidedBy: stage.decidedBy ? (userMap.get(String(stage.decidedBy)) ?? null) : null,
        remarks: stage.remarks,
        rejectionReason: stage.rejectionReason,
      })),
    history: workflow.history
      .slice()
      .sort((left, right) => left.occurredAt.getTime() - right.occurredAt.getTime())
      .map((item) => ({
        id: String(item._id),
        action: item.action,
        stageKey: item.stageKey ?? null,
        actor: userMap.get(String(item.actorId)) ?? {
          id: String(item.actorId),
          displayName: "Former user",
          role: item.actorRole,
        },
        actorRole: item.actorRole,
        note: item.note,
        occurredAt: item.occurredAt,
      })),
    createdAt: workflow.createdAt,
    updatedAt: workflow.updatedAt,
  };
}

function appendHistory(workflow: WorkflowDocument, entry: WorkflowEntryAction) {
  workflow.history.push({
    action: entry.action,
    stageKey: entry.stageKey ?? null,
    actorId: entry.actor.id,
    actorRole: entry.actor.role,
    note: entry.note ?? "",
    occurredAt: new Date(),
  });
}

async function persistWorkflow(workflow: WorkflowDocument, entry: WorkflowEntryAction) {
  appendHistory(workflow, entry);
  try {
    await workflow.save();
  } catch (error) {
    if (error instanceof mongoose.Error.VersionError) {
      throw new ApiError(
        409,
        "WORKFLOW_CONCURRENT_UPDATE",
        "Another workflow action was saved. Refresh and try again.",
      );
    }
    throw error;
  }
  try {
    await WorkflowAudit.create({
      projectId: workflow.projectId,
      workflowCaseId: workflow._id,
      actorId: entry.actor.id,
      actorRole: entry.actor.role,
      action: entry.action,
      stageKey: entry.stageKey ?? null,
      requestId: entry.requestId ?? null,
      occurredAt: new Date(),
    });
  } catch (error) {
    logger.error(
      { errorType: error instanceof Error ? error.name : "unknown", action: entry.action },
      "Workflow audit append failed; embedded history remains available",
    );
  }
}

async function notifyRecipients(
  recipientIds: string[],
  input: {
    projectId: string;
    workflowCaseId: string;
    stageKey?: WorkflowStageKey | null;
    kind:
      | "workflow_pending"
      | "workflow_approved"
      | "workflow_rejected"
      | "workflow_resubmitted"
      | "workflow_comment";
    title: string;
    message: string;
    excludeUserId?: string;
  },
) {
  try {
    await createNotifications(recipientIds, { ...input, category: "workflow" });
  } catch (error) {
    logger.error(
      { errorType: error instanceof Error ? error.name : "unknown", kind: input.kind },
      "Workflow notification delivery failed",
    );
  }
}

async function assignedRecipients(
  assignedOfficerId: unknown,
  requiredRoles: readonly Role[],
): Promise<string[]> {
  if (assignedOfficerId) return [String(assignedOfficerId)];
  const recipients = await User.find({ role: { $in: requiredRoles }, status: "active" })
    .select("_id")
    .limit(500)
    .lean();
  return recipients.map((user) => String(user._id));
}

async function notifyPendingStage(workflow: WorkflowDocument, stage: WorkflowDocument["stages"][number]) {
  const recipients = await assignedRecipients(stage.assignedOfficerId, stage.requiredRoles as Role[]);
  await notifyRecipients(recipients, {
    projectId: String(workflow.projectId),
    workflowCaseId: workflow.id,
    stageKey: stage.key as WorkflowStageKey,
    kind: "workflow_pending",
    title: "Workflow action pending",
    message: `${stage.label} is ready for review.`,
  });
}

async function projectForWorkflow(projectId: string) {
  if (!mongoose.isValidObjectId(projectId))
    throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
  const project = await Project.findById(projectId);
  if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
  return project;
}

function requireWorkflowPermissions(actor: PublicUser, action: WorkflowTransition) {
  const permissionByAction: Record<WorkflowTransition, import("../auth/auth.types.js").Permission> = {
    approve: "workflow:approve",
    reject: "workflow:reject",
    comment: "workflow:comment",
    resubmit: "workflow:resubmit",
  };
  const permission = permissionByAction[action];
  if (!hasPermission(actor.role, permission)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to perform this workflow action.");
  }
}

function requireCurrentStage(workflow: WorkflowDocument, stageKey: string) {
  if (workflow.currentStageKey !== stageKey) {
    throw new ApiError(
      409,
      "WORKFLOW_STAGE_NOT_CURRENT",
      "Only the current workflow stage can receive a decision.",
    );
  }
  const stage = workflow.stages.find((item) => item.key === stageKey);
  if (!stage) throw new ApiError(404, "WORKFLOW_STAGE_NOT_FOUND", "Workflow stage was not found.");
  return stage;
}

function assertDecisionAllowed(
  workflow: WorkflowDocument,
  stage: WorkflowDocument["stages"][number],
  actor: PublicUser,
  action: "approve" | "reject",
) {
  if (workflow.status !== "in_progress") {
    throw new ApiError(
      409,
      "WORKFLOW_NOT_ACTIONABLE",
      "This workflow needs a resubmission before review can continue.",
    );
  }
  if (
    !canActOnWorkflowStage(
      {
        key: stage.key,
        status: stage.status,
        requiredRoles: stage.requiredRoles as Role[],
        assignedOfficerId: stage.assignedOfficerId ? String(stage.assignedOfficerId) : null,
      },
      actor,
      action,
    )
  ) {
    throw new ApiError(
      403,
      "WORKFLOW_ACTOR_NOT_ASSIGNED",
      "You are not assigned or eligible to decide this stage.",
    );
  }
}

export const workflowService = {
  async initialize(projectId: string, actor: PublicUser, requestId?: string) {
    const project = await projectForWorkflow(projectId);
    const existing = await WorkflowCase.findOne({ projectId });
    if (existing) return workflowDto(existing);
    const now = new Date();
    const stages = WORKFLOW_STAGE_DEFINITIONS.map((definition, index) => ({
      key: definition.key,
      label: definition.label,
      sequence: index + 1,
      status: index === 0 ? "pending" : "locked",
      requiredRoles: [...definition.requiredRoles],
      assignedOfficerId: null,
      startedAt: index === 0 ? now : null,
      decidedAt: null,
      decidedBy: null,
      remarks: "",
      rejectionReason: "",
    }));
    let workflow: WorkflowDocument;
    try {
      workflow = await WorkflowCase.create({
        projectId: project._id,
        createdBy: actor.id,
        currentStageKey: WORKFLOW_STAGE_DEFINITIONS[0].key,
        status: "in_progress",
        configurationVersion: 1,
        stages,
        history: [
          {
            action: "workflow_initialized",
            actorId: actor.id,
            actorRole: actor.role,
            note: "Illustrative workflow initialized.",
            occurredAt: now,
          },
        ],
      });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
        const concurrentWorkflow = await WorkflowCase.findOne({ projectId });
        if (concurrentWorkflow) return workflowDto(concurrentWorkflow);
      }
      throw error;
    }
    await projectStageService.syncWorkflowStage(project.id, WORKFLOW_STAGE_DEFINITIONS[0].key);
    const initialStage = workflow.stages[0];
    if (initialStage) await this.notifyForStage(workflow, initialStage);
    await this.writeInitialAudit(workflow, actor, requestId);
    return workflowDto(workflow);
  },

  async getForProject(projectId: string) {
    await projectForWorkflow(projectId);
    const workflow = await WorkflowCase.findOne({ projectId });
    return workflow ? workflowDto(workflow) : null;
  },

  async configure(
    projectId: string,
    input: WorkflowConfigurationInput,
    actor: PublicUser,
    requestId?: string,
  ) {
    const workflow = await WorkflowCase.findOne({ projectId });
    if (!workflow) throw new ApiError(404, "WORKFLOW_NOT_FOUND", "Initialize this project's workflow first.");
    const locked = workflow.history.some(
      (item) => !["workflow_initialized", "configuration_updated"].includes(item.action),
    );
    if (locked)
      throw new ApiError(
        409,
        "WORKFLOW_CONFIGURATION_LOCKED",
        "Workflow configuration is locked after a stage action is recorded.",
      );
    const assigneeIds = input.stages.flatMap((stage) =>
      stage.assignedOfficerId ? [stage.assignedOfficerId] : [],
    );
    const uniqueAssigneeIds = [...new Set(assigneeIds)];
    const activeUsers = uniqueAssigneeIds.length
      ? await User.find({ _id: { $in: uniqueAssigneeIds }, status: "active" })
          .select("_id role")
          .lean()
      : [];
    if (activeUsers.length !== uniqueAssigneeIds.length) {
      throw new ApiError(400, "WORKFLOW_ASSIGNEE_INVALID", "Every assigned officer must be an active user.");
    }
    const officerRoles = new Map(activeUsers.map((user) => [String(user._id), user.role as Role]));
    for (const stage of input.stages) {
      if (
        stage.assignedOfficerId &&
        !stage.requiredRoles.includes(officerRoles.get(stage.assignedOfficerId) as never)
      ) {
        throw new ApiError(
          400,
          "WORKFLOW_ASSIGNEE_ROLE_MISMATCH",
          `The assigned officer is not eligible for ${stage.label}.`,
        );
      }
    }
    const oldStages = new Map(workflow.stages.map((stage) => [stage.key, stage]));
    const firstStageKey = input.stages[0]!.key;
    workflow.stages.splice(
      0,
      workflow.stages.length,
      ...input.stages.map((stage, index) => {
        const existingStage = oldStages.get(stage.key)!;
        return {
          key: stage.key,
          label: stage.label,
          sequence: index + 1,
          status: stage.key === firstStageKey ? "pending" : "locked",
          requiredRoles: stage.requiredRoles,
          assignedOfficerId: stage.assignedOfficerId ?? null,
          startedAt: stage.key === firstStageKey ? (existingStage.startedAt ?? new Date()) : null,
          decidedAt: null,
          decidedBy: null,
          remarks: "",
          rejectionReason: "",
        };
      }),
    );
    workflow.currentStageKey = firstStageKey;
    workflow.status = "in_progress";
    workflow.configurationVersion += 1;
    await persistWorkflow(workflow, {
      action: "configuration_updated",
      stageKey: firstStageKey,
      actor,
      note: `Configuration version ${workflow.configurationVersion} saved.`,
      requestId,
    });
    await projectForWorkflow(projectId);
    await projectStageService.syncWorkflowStage(projectId, firstStageKey);
    const currentStage = workflow.stages.find((stage) => stage.key === firstStageKey)!;
    await this.notifyForStage(workflow, currentStage);
    return workflowDto(workflow);
  },

  async approve(
    projectId: string,
    stageKey: WorkflowStageKey,
    remarks: string,
    actor: PublicUser,
    requestId?: string,
  ) {
    requireWorkflowPermissions(actor, "approve");
    const workflow = await WorkflowCase.findOne({ projectId });
    if (!workflow) throw new ApiError(404, "WORKFLOW_NOT_FOUND", "Initialize this project's workflow first.");
    const stage = requireCurrentStage(workflow, stageKey);
    assertDecisionAllowed(workflow, stage, actor, "approve");
    const previousStageKey = stage.key;
    const nextKey = nextWorkflowStageKey(
      workflow.stages
        .slice()
        .sort((a, b) => a.sequence - b.sequence)
        .map((item) => item.key as WorkflowStageKey),
      previousStageKey as WorkflowStageKey,
    );
    stage.status = "approved";
    stage.decidedAt = new Date();
    stage.decidedBy = new mongoose.Types.ObjectId(actor.id);
    stage.remarks = remarks;
    if (nextKey) {
      const next = workflow.stages.find((item) => item.key === nextKey)!;
      next.status = "pending";
      next.startedAt = new Date();
      workflow.currentStageKey = nextKey;
    } else {
      workflow.currentStageKey = null;
      workflow.status = "completed";
    }
    await persistWorkflow(workflow, {
      action: "stage_approved",
      stageKey: previousStageKey as WorkflowStageKey,
      actor,
      note: remarks,
      requestId,
    });
    const project = await projectForWorkflow(projectId);
    await projectStageService.syncWorkflowStage(projectId, nextKey);
    const recipientIds = [String(project.responsibleOfficer), String(project.createdBy)];
    await notifyRecipients(recipientIds, {
      projectId,
      workflowCaseId: workflow.id,
      stageKey: previousStageKey as WorkflowStageKey,
      kind: "workflow_approved",
      title: "Workflow stage approved",
      message: `${stage.label} was approved${nextKey ? "; the next stage is open." : "; acquisition workflow is complete."}`,
      excludeUserId: actor.id,
    });
    if (nextKey)
      await this.notifyForStage(
        workflow,
        workflow.stages.find((item) => item.key === nextKey)!,
      );
    return workflowDto(workflow);
  },

  async reject(
    projectId: string,
    stageKey: WorkflowStageKey,
    reason: string,
    actor: PublicUser,
    requestId?: string,
  ) {
    requireWorkflowPermissions(actor, "reject");
    const workflow = await WorkflowCase.findOne({ projectId });
    if (!workflow) throw new ApiError(404, "WORKFLOW_NOT_FOUND", "Initialize this project's workflow first.");
    const stage = requireCurrentStage(workflow, stageKey);
    assertDecisionAllowed(workflow, stage, actor, "reject");
    stage.status = "rejected";
    stage.decidedAt = new Date();
    stage.decidedBy = new mongoose.Types.ObjectId(actor.id);
    stage.rejectionReason = reason;
    workflow.status = "needs_revision";
    await persistWorkflow(workflow, {
      action: "stage_rejected",
      stageKey: stageKey,
      actor,
      note: reason,
      requestId,
    });
    const project = await projectForWorkflow(projectId);
    await notifyRecipients([String(project.responsibleOfficer), String(project.createdBy)], {
      projectId,
      workflowCaseId: workflow.id,
      stageKey,
      kind: "workflow_rejected",
      title: "Workflow stage requires revision",
      message: `${stage.label} was returned for revision: ${reason.slice(0, 180)}`,
      excludeUserId: actor.id,
    });
    return workflowDto(workflow);
  },

  async resubmit(
    projectId: string,
    stageKey: WorkflowStageKey,
    note: string,
    actor: PublicUser,
    requestId?: string,
  ) {
    requireWorkflowPermissions(actor, "resubmit");
    const [workflow, project] = await Promise.all([
      WorkflowCase.findOne({ projectId }),
      projectForWorkflow(projectId),
    ]);
    if (!workflow) throw new ApiError(404, "WORKFLOW_NOT_FOUND", "Initialize this project's workflow first.");
    const stage = requireCurrentStage(workflow, stageKey);
    const responsibleOfficer = String(project.responsibleOfficer) === actor.id;
    const eligibleSubmitter =
      stage.requiredRoles.includes(actor.role) && hasPermission(actor.role, "workflow:resubmit");
    if (
      workflow.status !== "needs_revision" ||
      stage.status !== "rejected" ||
      (!responsibleOfficer && !eligibleSubmitter)
    ) {
      throw new ApiError(
        403,
        "WORKFLOW_RESUBMISSION_FORBIDDEN",
        "Only the responsible officer or an eligible submitting role can resubmit this stage.",
      );
    }
    stage.status = "pending";
    stage.startedAt = new Date();
    stage.decidedAt = null;
    stage.decidedBy = null;
    stage.rejectionReason = "";
    stage.remarks = "";
    workflow.status = "in_progress";
    await persistWorkflow(workflow, { action: "stage_resubmitted", stageKey, actor, note, requestId });
    await this.notifyForStage(workflow, stage);
    return workflowDto(workflow);
  },

  async comment(
    projectId: string,
    stageKey: WorkflowStageKey,
    comment: string,
    actor: PublicUser,
    requestId?: string,
  ) {
    requireWorkflowPermissions(actor, "comment");
    const workflow = await WorkflowCase.findOne({ projectId });
    if (!workflow) throw new ApiError(404, "WORKFLOW_NOT_FOUND", "Initialize this project's workflow first.");
    const stage = workflow.stages.find((item) => item.key === stageKey);
    if (!stage) throw new ApiError(404, "WORKFLOW_STAGE_NOT_FOUND", "Workflow stage was not found.");
    await persistWorkflow(workflow, { action: "comment_added", stageKey, actor, note: comment, requestId });
    const project = await projectForWorkflow(projectId);
    await notifyRecipients(
      [
        String(project.responsibleOfficer),
        ...(stage.assignedOfficerId ? [String(stage.assignedOfficerId)] : []),
      ],
      {
        projectId,
        workflowCaseId: workflow.id,
        stageKey,
        kind: "workflow_comment",
        title: "Workflow comment added",
        message: `${stage.label}: ${comment.slice(0, 180)}`,
        excludeUserId: actor.id,
      },
    );
    return workflowDto(workflow);
  },

  async listPendingApprovals(actor: PublicUser) {
    if (!hasPermission(actor.role, "workflow:read"))
      throw new ApiError(403, "FORBIDDEN", "You cannot view workflow approvals.");
    const workflows = await WorkflowCase.find({ status: "in_progress", currentStageKey: { $ne: null } })
      .sort({ updatedAt: 1 })
      .limit(500)
      .lean();
    const pending = workflows.flatMap((workflow) => {
      const stage = workflow.stages.find(
        (item) => item.key === workflow.currentStageKey && item.status === "pending",
      );
      if (!stage || !canActOnWorkflowStage(stage as never, actor, "approve")) return [];
      return [
        { workflowId: String(workflow._id), projectId: String(workflow.projectId), stageKey: stage.key },
      ];
    });
    if (!pending.length) return { items: [], total: 0 };
    const projects = await Project.find({ _id: { $in: pending.map((item) => item.projectId) } })
      .select("projectName projectIdentifier state district")
      .lean();
    const projectMap = new Map(projects.map((project) => [String(project._id), project]));
    const caseIds = pending.map((item) => item.workflowId);
    const cases = await WorkflowCase.find({ _id: { $in: caseIds } })
      .select("_id stages")
      .lean();
    const caseMap = new Map(cases.map((workflow) => [String(workflow._id), workflow]));
    return {
      items: pending.flatMap((item) => {
        const currentCase = caseMap.get(item.workflowId);
        const stage = currentCase?.stages.find((candidate) => candidate.key === item.stageKey);
        const project = projectMap.get(item.projectId);
        if (!stage || !project) return [];
        return [
          {
            id: `${item.workflowId}:${stage.key}`,
            workflowId: item.workflowId,
            project: {
              id: item.projectId,
              projectName: project.projectName,
              projectIdentifier: project.projectIdentifier,
              state: project.state,
              district: project.district,
            },
            stageKey: stage.key,
            stageLabel: stage.label,
            sequence: stage.sequence,
            requiredRoles: stage.requiredRoles,
            assignedOfficerId: stage.assignedOfficerId ? String(stage.assignedOfficerId) : null,
            startedAt: stage.startedAt,
          },
        ];
      }),
      total: pending.length,
    };
  },

  async listEligibleOfficers() {
    return User.find({ status: "active", role: { $in: WORKFLOW_ELIGIBLE_ROLES } })
      .select("displayName role")
      .sort({ displayName: 1 })
      .limit(500)
      .lean()
      .then((users) =>
        users.map((user) => ({ id: String(user._id), displayName: user.displayName, role: user.role })),
      );
  },

  async listNotifications(
    actorId: string,
    input: { page: number; pageSize: number; unreadOnly: "true" | "false" },
  ) {
    const filter: Record<string, unknown> = { recipientId: actorId };
    if (input.unreadOnly === "true") filter.readAt = null;
    const [items, total, unreadCount] = await Promise.all([
      NotificationModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((input.page - 1) * input.pageSize)
        .limit(input.pageSize)
        .populate("projectId", "projectName projectIdentifier")
        .lean(),
      NotificationModel.countDocuments(filter),
      NotificationModel.countDocuments({ recipientId: actorId, readAt: null }),
    ]);
    return {
      items: items.map((item) => {
        const project = item.projectId as unknown as Record<string, unknown>;
        return {
          id: String(item._id),
          kind: item.kind,
          category: item.category,
          title: item.title,
          message: item.message,
          stageKey: item.stageKey,
          project: project?._id
            ? {
                id: String(project._id),
                projectName: project.projectName,
                projectIdentifier: project.projectIdentifier,
              }
            : null,
          readAt: item.readAt,
          createdAt: item.createdAt,
        };
      }),
      page: input.page,
      pageSize: input.pageSize,
      total,
      totalPages: Math.ceil(total / input.pageSize),
      unreadCount,
    };
  },

  async markNotificationRead(notificationId: string, actorId: string) {
    if (!mongoose.isValidObjectId(notificationId))
      throw new ApiError(404, "NOTIFICATION_NOT_FOUND", "Notification was not found.");
    const result = await NotificationModel.findOneAndUpdate(
      { _id: notificationId, recipientId: actorId },
      { $set: { readAt: new Date() } },
      { new: true },
    );
    if (!result) throw new ApiError(404, "NOTIFICATION_NOT_FOUND", "Notification was not found.");
    return { id: result.id, readAt: result.readAt };
  },

  async notifyForStage(workflow: WorkflowDocument, stage: WorkflowDocument["stages"][number]) {
    await notifyPendingStage(workflow, stage);
  },

  async writeInitialAudit(workflow: WorkflowDocument, actor: PublicUser, requestId?: string) {
    try {
      await WorkflowAudit.create({
        projectId: workflow.projectId,
        workflowCaseId: workflow._id,
        actorId: actor.id,
        actorRole: actor.role,
        action: "workflow_initialized",
        stageKey: workflow.currentStageKey,
        requestId: requestId ?? null,
      });
    } catch (error) {
      logger.error(
        { errorType: error instanceof Error ? error.name : "unknown" },
        "Workflow initialization audit append failed; embedded history remains available",
      );
    }
  },
};
