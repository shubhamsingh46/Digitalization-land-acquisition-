import { Router } from "express";
import { requireAuthentication } from "../auth/auth.middleware.js";
import { requireCsrf, requirePermission } from "../auth/authorization.middleware.js";
import { validateBody } from "../../middleware/validate-body.js";
import { compensationController } from "./compensation.controller.js";
import { compensationCreateSchema } from "./compensation.schemas.js";

const router = Router();
router.use(requireAuthentication);
router.use((_request, response, next) => {
  response.setHeader("Cache-Control", "private, no-store");
  next();
});
router.get("/compensation", requirePermission("compensation:read"), compensationController.list);
router.post(
  "/compensation",
  requireCsrf,
  requirePermission("compensation:create"),
  validateBody(compensationCreateSchema),
  compensationController.create,
);
router.post(
  "/compensation/:compensationId/submit",
  requireCsrf,
  requirePermission("compensation:create"),
  compensationController.submit,
);
router.post(
  "/compensation/:compensationId/decision",
  requireCsrf,
  requirePermission("compensation:approve"),
  compensationController.decide,
);
router.post(
  "/compensation/:compensationId/demo-payment",
  requireCsrf,
  requirePermission("compensation:payment:record-demo"),
  compensationController.recordDemoPayment,
);
export { router as compensationRoutes };
