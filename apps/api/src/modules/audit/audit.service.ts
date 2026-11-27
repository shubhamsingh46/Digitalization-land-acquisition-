import { WorkflowAudit } from "../../models/workflow-audit.model.js";

const AUDIT_PAGE_SIZE = 100;

export const auditService = {
  async listRecent() {
    const events = await WorkflowAudit.find().sort({ occurredAt: -1, _id: -1 }).limit(AUDIT_PAGE_SIZE).lean();
    return {
      items: events.map((event) => ({
        id: String(event._id),
        projectId: String(event.projectId),
        workflowCaseId: String(event.workflowCaseId),
        actorId: String(event.actorId),
        actorRole: event.actorRole,
        action: event.action,
        stageKey: event.stageKey ?? null,
        occurredAt: event.occurredAt,
      })),
    };
  },
};
