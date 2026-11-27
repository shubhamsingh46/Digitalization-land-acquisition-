import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { projectRoutes } from "./modules/projects/project.routes.js";
import { workflowRoutes } from "./modules/workflow/workflow.routes.js";
import { compensationRoutes } from "./modules/compensation/compensation.routes.js";
import { documentRoutes } from "./modules/documents/document.routes.js";
import { aiRoutes } from "./modules/ai/ai.routes.js";
import { analyticsRoutes } from "./modules/analytics/analytics.routes.js";
import { auditRoutes } from "./modules/audit/audit.routes.js";
import { errorHandler } from "./middleware/error-handler.js";
import { ApiError } from "./shared/api-error.js";
import { logger } from "./shared/logger.js";

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY_HOPS);
app.use(helmet());
app.use(
  cors({
    origin: env.WEB_ORIGIN,
    credentials: true,
    allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Request-ID"],
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(
  pinoHttp({
    logger,
    serializers: {
      req: (request) => ({
        id: request.id,
        method: request.method,
        url: request.url?.split("?", 1)[0]?.slice(0, 240),
      }),
    },
  }),
);

const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
app.use((request, _response, next) => {
  if (unsafeMethods.has(request.method) && request.get("origin") !== env.WEB_ORIGIN) {
    return next(new ApiError(403, "ORIGIN_INVALID", "The request origin is not allowed."));
  }
  next();
});

app.get("/api/v1/health/live", (_request, response) => {
  response.status(200).json({ status: "ok" });
});

app.get("/api/v1/health/ready", (_request, response) => {
  const ready = mongoose.connection.readyState === 1;
  response.status(ready ? 200 : 503).json({ status: ready ? "ready" : "not_ready" });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1", projectRoutes);
app.use("/api/v1", workflowRoutes);
app.use("/api/v1", compensationRoutes);
app.use("/api/v1", documentRoutes);
app.use("/api/v1", aiRoutes);
app.use("/api/v1", analyticsRoutes);
app.use("/api/v1", auditRoutes);

app.use((_request, response) => {
  response.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "The requested resource was not found.",
    },
  });
});

app.use(errorHandler);
