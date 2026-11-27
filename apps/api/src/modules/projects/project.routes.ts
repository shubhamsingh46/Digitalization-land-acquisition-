import { Router } from "express";
import { requireAuthentication } from "../auth/auth.middleware.js";
import { requireCsrf, requirePermission } from "../auth/authorization.middleware.js";
import { validateBody } from "../../middleware/validate-body.js";
import {
  createProjectSchema,
  parcelInputSchema,
  updateProjectSchema,
  landownerInputSchema,
} from "./project.schemas.js";
import { projectController } from "./project.controller.js";

const router = Router();
router.use(requireAuthentication);

router.get("/landowners/me", requirePermission("landowners:self:read"), projectController.getMyLandowner);
router.get(
  "/landowners/linkable-accounts",
  requirePermission("landowners:update"),
  projectController.listLandownerAccounts,
);

router.get("/projects", requirePermission("projects:read"), projectController.listProjects);
router.post(
  "/projects",
  requireCsrf,
  requirePermission("projects:create"),
  validateBody(createProjectSchema),
  projectController.createProject,
);
router.get("/projects/:projectId", requirePermission("projects:read"), projectController.getProject);
router.put(
  "/projects/:projectId",
  requireCsrf,
  requirePermission("projects:update"),
  validateBody(updateProjectSchema),
  projectController.updateProject,
);
router.post(
  "/projects/:projectId/archive",
  requireCsrf,
  requirePermission("projects:archive"),
  projectController.archiveProject,
);
router.get(
  "/projects/:projectId/parcels",
  requirePermission("parcels:read"),
  projectController.listProjectParcels,
);
router.get(
  "/projects/:projectId/parcels/map",
  requirePermission("parcels:read"),
  projectController.getParcelMap,
);
router.post(
  "/projects/:projectId/parcels",
  requireCsrf,
  requirePermission("parcels:create"),
  validateBody(parcelInputSchema),
  projectController.createParcel,
);
router.get("/parcels", requirePermission("parcels:read"), projectController.listParcels);
router.get("/parcels/map", requirePermission("parcels:read"), projectController.getParcelMap);
router.get("/parcels/:parcelId", requirePermission("parcels:read"), projectController.getParcel);
router.put(
  "/parcels/:parcelId",
  requireCsrf,
  requirePermission("parcels:update"),
  validateBody(parcelInputSchema),
  projectController.updateParcel,
);

router.get("/landowners", requirePermission("landowners:read"), projectController.listLandowners);
router.post(
  "/landowners",
  requireCsrf,
  requirePermission("landowners:create"),
  validateBody(landownerInputSchema),
  projectController.createLandowner,
);
router.get("/landowners/:landownerId", requirePermission("landowners:read"), projectController.getLandowner);
router.put(
  "/landowners/:landownerId",
  requireCsrf,
  requirePermission("landowners:update"),
  validateBody(landownerInputSchema),
  projectController.updateLandowner,
);

export { router as projectRoutes };
