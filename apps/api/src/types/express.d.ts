import type { PublicUser } from "../modules/auth/auth.types.js";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        user: PublicUser;
        sessionId: string;
        csrfToken: string;
      };
    }
  }
}

export {};
