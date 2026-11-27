import type { Request, Response } from "express";
import mongoose from "mongoose";
import { ApiError } from "../../shared/api-error.js";
import { delayPredictionSchema } from "./ai.schemas.js";
import { aiService } from "./ai.service.js";

function requestId(request: Request) {
  return String(request.id ?? "unknown").slice(0, 80);
}

export const aiController = {
  async predictDelay(request: Request, response: Response) {
    const input = delayPredictionSchema.parse(request.body);
    response.status(200).json({ data: await aiService.predictDelay(input, requestId(request)) });
  },
  async analyzeDocument(request: Request, response: Response) {
    const documentId = request.params.documentId;
    if (typeof documentId !== "string" || !mongoose.isValidObjectId(documentId))
      throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    response
      .status(200)
      .json({ data: await aiService.analyzeDocument(documentId, request.auth!.user, requestId(request)) });
  },
  async projectDecisionSupport(request: Request, response: Response) {
    const projectId = request.params.projectId;
    if (typeof projectId !== "string" || !mongoose.isValidObjectId(projectId))
      throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
    response
      .status(200)
      .json({ data: await aiService.projectDecisionSupport(projectId, requestId(request)) });
  },
};
