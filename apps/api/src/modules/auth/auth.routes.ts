import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authController } from "./auth.controller.js";
import { requireAuthentication } from "./auth.middleware.js";
import { requireCsrf, requirePermission } from "./authorization.middleware.js";
import {
  accountStatusSchema,
  createUserSchema,
  loginSchema,
  passwordChangeSchema,
  profileSchema,
  registerSchema,
} from "./auth.schemas.js";
import { validateBody } from "../../middleware/validate-body.js";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_request, response) => response.statusCode < 400 || response.statusCode === 403,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many sign-in attempts. Try again later." } },
});

const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many registration attempts. Try again later." } },
});

router.post("/register", registrationLimiter, validateBody(registerSchema), authController.register);
router.post("/login", loginLimiter, validateBody(loginSchema), authController.login);

router.use(requireAuthentication);
router.get("/me", authController.me);
router.get("/csrf", authController.csrf);
router.post("/logout", requireCsrf, authController.logout);
router.patch(
  "/profile",
  requireCsrf,
  requirePermission("profile:update"),
  validateBody(profileSchema),
  authController.updateProfile,
);
router.patch(
  "/password",
  requireCsrf,
  requirePermission("profile:password:update"),
  validateBody(passwordChangeSchema),
  authController.changePassword,
);
router.get("/users", requirePermission("users:read"), authController.listAccounts);
router.get("/roles", requirePermission("users:read"), authController.listRolePermissions);
router.post(
  "/users",
  requireCsrf,
  requirePermission("users:create"),
  validateBody(createUserSchema),
  authController.createAccount,
);
router.patch(
  "/users/:userId/status",
  requireCsrf,
  requirePermission("users:status:update"),
  validateBody(accountStatusSchema),
  authController.updateAccountStatus,
);

export { router as authRoutes };
