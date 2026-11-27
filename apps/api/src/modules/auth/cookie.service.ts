import type { CookieOptions, Response } from "express";
import { env } from "../../config/env.js";

export function getSessionCookieName() {
  return env.NODE_ENV === "production" ? "__Host-land_session" : "land_session";
}

function sessionCookieOptions(maxAge?: number): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(maxAge === undefined ? {} : { maxAge }),
  };
}

export function setSessionCookie(response: Response, token: string, expiresAt: Date) {
  response.cookie(
    getSessionCookieName(),
    token,
    sessionCookieOptions(Math.max(0, expiresAt.getTime() - Date.now())),
  );
}

export function clearSessionCookie(response: Response) {
  response.clearCookie(getSessionCookieName(), sessionCookieOptions());
}
