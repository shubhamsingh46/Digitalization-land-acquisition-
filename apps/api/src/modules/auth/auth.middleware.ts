import type { NextFunction, Request, Response } from "express";
import { authService } from "./auth.service.js";
import { getSessionCookieName } from "./cookie.service.js";
import { ApiError } from "../../shared/api-error.js";

export async function requireAuthentication(request: Request, _response: Response, next: NextFunction) {
  const token = request.cookies?.[getSessionCookieName()];
  if (typeof token !== "string" || token.length > 4096) {
    return next(new ApiError(401, "UNAUTHENTICATED", "Sign in to continue."));
  }

  let claims: { userId: string; sessionId: string };
  try {
    claims = await authService.verifyToken(token);
  } catch {
    return next(new ApiError(401, "UNAUTHENTICATED", "Sign in to continue."));
  }

  try {
    const [session, user] = await Promise.all([
      authService.findSession(claims.sessionId, claims.userId),
      authService.findActiveUser(claims.userId),
    ]);
    if (!session || !user)
      throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired. Sign in again.");
    request.auth = {
      user: {
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt ?? null,
      },
      sessionId: session.id,
      csrfToken: session.csrfToken,
    };
    next();
  } catch (error) {
    next(error);
  }
}
