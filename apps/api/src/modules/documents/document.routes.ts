import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuthentication } from "../auth/auth.middleware.js";
import { requireCsrf, requirePermission } from "../auth/authorization.middleware.js";
import { documentController } from "./document.controller.js";
import { documentUpload } from "./document.upload.js";

const router = Router();
router.use(requireAuthentication);
router.use((_request, response, next) => {
  response.setHeader("Cache-Control", "private, no-store");
  next();
});
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  keyGenerator: (request) => request.auth!.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Document upload limit reached. Try again later." } },
});
router.get("/documents", requirePermission("documents:read"), documentController.list);
router.post(
  "/documents",
  uploadLimiter,
  requireCsrf,
  requirePermission("documents:upload"),
  documentUpload.single("file"),
  documentController.upload,
);
router.get(
  "/documents/:documentId/download",
  requirePermission("documents:read"),
  documentController.download,
);
router.patch(
  "/documents/:documentId/review",
  requireCsrf,
  requirePermission("documents:review"),
  documentController.review,
);
export { router as documentRoutes };
