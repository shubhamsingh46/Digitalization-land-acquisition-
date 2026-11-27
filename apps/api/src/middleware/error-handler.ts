import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { ApiError } from "../shared/api-error.js";
import { logger } from "../shared/logger.js";

export const errorHandler: ErrorRequestHandler = (error: unknown, request, response, _next) => {
  if (error instanceof ZodError) {
    response.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Check the submitted values and try again.",
        requestId: request.id,
        details: error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
      },
    });
    return;
  }

  if (error instanceof ApiError) {
    response.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        requestId: request.id,
        ...(error.details ? { details: error.details } : {}),
      },
    });
    return;
  }

  const status =
    typeof error === "object" && error !== null
      ? Number("status" in error ? error.status : "statusCode" in error ? error.statusCode : 0)
      : 0;
  const errorCode = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
  if (status === 400 || status === 413 || errorCode.startsWith("LIMIT_")) {
    const payloadTooLarge = status === 413 || errorCode === "LIMIT_FILE_SIZE";
    const safeStatus = payloadTooLarge ? 413 : 400;
    response.status(safeStatus).json({
      error: {
        code: payloadTooLarge ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
        message: payloadTooLarge ? "Request body or file is too large." : "Request body or file is invalid.",
        requestId: request.id,
      },
    });
    return;
  }

  logger.error(
    {
      errorType: error instanceof Error ? error.name : "unknown",
      requestId: request.id,
      method: request.method,
      path: request.path,
    },
    "Unhandled request error",
  );
  response.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred.",
      requestId: request.id,
    },
  });
};
