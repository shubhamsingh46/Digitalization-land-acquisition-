import type { Request, Response } from "express";
import { authService } from "./auth.service.js";
import { clearSessionCookie, setSessionCookie } from "./cookie.service.js";
import { ROLE_LABELS, ROLE_PERMISSIONS, ROLES, type AccountStatus } from "./auth.types.js";

export const authController = {
  async register(request: Request, response: Response) {
    const user = await authService.registerLandowner(request.body);
    response
      .status(202)
      .json({ data: { user }, message: "Registration received. Access is pending administrator approval." });
  },

  async login(request: Request, response: Response) {
    const result = await authService.login(request.body);
    setSessionCookie(response, result.accessToken, result.expiresAt);
    response.status(200).json({ data: { user: result.user, csrfToken: result.csrfToken } });
  },

  async me(request: Request, response: Response) {
    response.status(200).json({ data: { user: request.auth?.user, csrfToken: request.auth?.csrfToken } });
  },

  async csrf(request: Request, response: Response) {
    response.status(200).json({ data: { csrfToken: request.auth?.csrfToken } });
  },

  async logout(request: Request, response: Response) {
    if (request.auth) await authService.logout(request.auth.sessionId);
    clearSessionCookie(response);
    response.status(204).end();
  },

  async updateProfile(request: Request, response: Response) {
    const user = await authService.updateProfile(request.auth!.user.id, request.body);
    response.status(200).json({ data: { user } });
  },

  async changePassword(request: Request, response: Response) {
    await authService.changePassword(request.auth!.user.id, request.body);
    clearSessionCookie(response);
    response.status(204).end();
  },

  async listAccounts(_request: Request, response: Response) {
    const users = await authService.listAccounts();
    response.status(200).json({ data: { users } });
  },

  async listRolePermissions(_request: Request, response: Response) {
    response.status(200).json({
      data: {
        roles: ROLES.map((role) => ({ role, label: ROLE_LABELS[role], permissions: ROLE_PERMISSIONS[role] })),
      },
    });
  },

  async createAccount(request: Request, response: Response) {
    const user = await authService.createAccount(request.body);
    response.status(201).json({
      data: { user },
      message: "Account created pending activation. Share initial credentials out of band.",
    });
  },

  async updateAccountStatus(request: Request, response: Response) {
    const { userId } = request.params;
    if (typeof userId !== "string") {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Account not found." } });
      return;
    }
    const user = await authService.updateAccountStatus(
      userId,
      request.body.status as AccountStatus,
      request.auth!.user.id,
    );
    response.status(200).json({ data: { user } });
  },
};
