import { Router } from "express";
import { requireAuthentication } from "../auth/auth.middleware.js";
import { requireCsrf, requirePermission } from "../auth/authorization.middleware.js";
import { workflowController } from "./workflow.controller.js";

const router = Router();
router.use(requireAuthentication);

router.get(
  "/workflow/pending-approvals",
  requirePermission("workflow:read"),
  workflowController.listPendingApprovals,
);
router.get(
  "/workflow/eligible-officers",
  requirePermission("workflow:configure"),
  workflowController.listEligibleOfficers,
);
router.get("/notifications", requirePermission("notifications:read"), workflowController.listNotifications);
router.patch(
  "/notifications/:notificationId/read",
  requireCsrf,
  requirePermission("notifications:update"),
  workflowController.markNotificationRead,
);
router.get(
  "/notifications/preferences",
  requirePermission("notifications:read"),
  workflowController.getNotificationPreferences,
);
router.put(
  "/notifications/preferences",
  requireCsrf,
  requirePermission("notifications:preferences:update"),
  workflowController.updateNotificationPreferences,
);

router.get(
  "/projects/:projectId/workflow",
  requirePermission("workflow:read"),
  workflowController.getProjectWorkflow,
);
router.post(
  "/projects/:projectId/workflow",
  requireCsrf,
  requirePermission("workflow:configure"),
  workflowController.initializeProjectWorkflow,
);
router.put(
  "/projects/:projectId/workflow/configuration",
  requireCsrf,
  requirePermission("workflow:configure"),
  workflowController.configureProjectWorkflow,
);
router.post(
  "/projects/:projectId/workflow/stages/:stageKey/approve",
  requireCsrf,
  requirePermission("workflow:approve"),
  workflowController.approveStage,
);
router.post(
  "/projects/:projectId/workflow/stages/:stageKey/reject",
  requireCsrf,
  requirePermission("workflow:reject"),
  workflowController.rejectStage,
);
router.post(
  "/projects/:projectId/workflow/stages/:stageKey/resubmit",
  requireCsrf,
  requirePermission("workflow:resubmit"),
  workflowController.resubmitStage,
);
router.post(
  "/projects/:projectId/workflow/stages/:stageKey/comments",
  requireCsrf,
  requirePermission("workflow:comment"),
  workflowController.addComment,
);

export { router as workflowRoutes };
