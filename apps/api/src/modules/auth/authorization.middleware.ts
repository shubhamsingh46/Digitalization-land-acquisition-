import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../../shared/api-error.js";
import { hasPermission, type Permission } from "./auth.types.js";

function safeEqual(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left);
  const rightBytes = Buffer.from(right);
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function requireCsrf(request: Request, _response: Response, next: NextFunction) {
  if (!unsafeMethods.has(request.method)) return next();
  const submitted = request.get("x-csrf-token");
  if (!request.auth || !submitted || !safeEqual(submitted, request.auth.csrfToken)) {
    return next(new ApiError(403, "CSRF_INVALID", "The request could not be verified."));
  }
  next();
}

export function requirePermission(permission: Permission) {
  return (request: Request, _response: Response, next: NextFunction) => {
    if (!request.auth) return next(new ApiError(401, "UNAUTHENTICATED", "Sign in to continue."));
    if (!hasPermission(request.auth.user.role, permission)) {
      return next(new ApiError(403, "FORBIDDEN", "You do not have permission to perform this action."));
    }
    next();
  };
}
