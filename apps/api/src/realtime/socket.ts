import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { env } from "../config/env.js";
import { Notification } from "../models/notification.model.js";
import { authService } from "../modules/auth/auth.service.js";
import { getSessionCookieName } from "../modules/auth/cookie.service.js";
import { hasPermission } from "../modules/auth/auth.types.js";
import { logger } from "../shared/logger.js";

let io: Server | undefined;
export function initializeRealtime(server: HttpServer) {
  io = new Server(server, {
    cors: { origin: env.WEB_ORIGIN, credentials: true },
    transports: ["websocket", "polling"],
    allowRequest: (request, callback) => {
      const origin = request.headers.origin;
      callback(null, !origin || origin === env.WEB_ORIGIN);
    },
  });
  io.use(async (socket, next) => {
    try {
      const cookieHeader = socket.handshake.headers.cookie ?? "";
      const cookie = cookieHeader
        .split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith(`${getSessionCookieName()}=`));
      if (!cookie) return next(new Error("unauthorized"));
      const token = decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1));
      const claims = await authService.verifyToken(token);
      const [session, user] = await Promise.all([
        authService.findSession(claims.sessionId, claims.userId),
        authService.findActiveUser(claims.userId),
      ]);
      if (!session || !user || !hasPermission(user.role, "notifications:read"))
        return next(new Error("unauthorized"));
      socket.data.userId = user.id;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });
  io.on("connection", (socket) => socket.join(`user:${socket.data.userId as string}`));
  return io;
}

export function publishNotification(
  userId: string,
  notification: {
    id: string;
    category: string;
    title: string;
    message: string;
    projectId: string;
    createdAt: Date;
  },
) {
  io?.to(`user:${userId}`).emit("notification:new", notification);
}

export function publishNotifications(userIds: string[], notificationIds: string[]) {
  if (!io || !notificationIds.length) return;
  void Notification.find({ _id: { $in: notificationIds } })
    .select("recipientId category title message projectId createdAt")
    .lean()
    .then((items) =>
      items.forEach((item) =>
        publishNotification(String(item.recipientId), {
          id: String(item._id),
          category: item.category,
          title: item.title,
          message: item.message,
          projectId: String(item.projectId),
          createdAt: item.createdAt,
        }),
      ),
    )
    .catch((error: unknown) =>
      logger.warn(
        { errorType: error instanceof Error ? error.name : "unknown", recipients: userIds.length },
        "Realtime notification event could not be published",
      ),
    );
}
