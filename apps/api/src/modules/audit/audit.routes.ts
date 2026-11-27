import { Router } from "express";
import { requireAuthentication } from "../auth/auth.middleware.js";
import { requirePermission } from "../auth/authorization.middleware.js";
import { auditController } from "./audit.controller.js";

const router = Router();
router.use(requireAuthentication, requirePermission("audit:read"));
router.get("/audit-logs", auditController.listRecent);

export { router as auditRoutes };
