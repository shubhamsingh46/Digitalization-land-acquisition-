import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuthentication } from "../auth/auth.middleware.js";
import { requirePermission } from "../auth/authorization.middleware.js";
import { analyticsController } from "./analytics.controller.js";

const router = Router();
router.use(requireAuthentication, requirePermission("analytics:read"));
const reportExportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  keyGenerator: (request) => request.auth!.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Report export limit reached. Try again later." } },
});
router.get("/analytics/dashboard", analyticsController.dashboard);
router.get(
  "/analytics/reports/:reportType.csv",
  requirePermission("reports:export"),
  reportExportLimiter,
  analyticsController.exportReport,
);

export { router as analyticsRoutes };
