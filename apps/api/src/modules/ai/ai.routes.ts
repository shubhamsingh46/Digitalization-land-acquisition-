import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuthentication } from "../auth/auth.middleware.js";
import { requirePermission } from "../auth/authorization.middleware.js";
import { validateBody } from "../../middleware/validate-body.js";
import { aiController } from "./ai.controller.js";
import { delayPredictionSchema } from "./ai.schemas.js";

const router = Router();
router.use(requireAuthentication, requirePermission("ai:use"));
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  keyGenerator: (request) => request.auth!.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "AI request limit reached. Try again later." } },
});
router.use(aiLimiter);
router.post("/ai/delay-predictions", validateBody(delayPredictionSchema), aiController.predictDelay);
router.post(
  "/ai/documents/:documentId/analyze",
  requirePermission("documents:read"),
  aiController.analyzeDocument,
);
router.post(
  "/ai/projects/:projectId/decision-support",
  requirePermission("projects:read"),
  aiController.projectDecisionSupport,
);

export { router as aiRoutes };
