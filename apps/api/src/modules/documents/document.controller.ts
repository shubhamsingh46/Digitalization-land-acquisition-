import type { Request, Response } from "express";
import { rm } from "node:fs/promises";
import { ApiError } from "../../shared/api-error.js";
import { documentReviewSchema, documentMetadataSchema } from "./document.schemas.js";
import { documentService } from "./document.service.js";

function param(value: string | string[] | undefined) {
  if (typeof value !== "string") throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
  return value;
}
export const documentController = {
  async list(request: Request, response: Response) {
    response.status(200).json({
      data: await documentService.list(
        request.auth!.user,
        typeof request.query.projectId === "string" ? request.query.projectId : undefined,
      ),
    });
  },
  async upload(request: Request, response: Response) {
    const file = request.file;
    if (!file) throw new ApiError(400, "DOCUMENT_FILE_REQUIRED", "Choose a document file to upload.");
    try {
      const input = documentMetadataSchema.parse(request.body);
      const result = await documentService.create(input, file, request.auth!.user);
      response.status(201).json({ data: { document: result } });
    } catch (error) {
      await rm(file.path, { force: true });
      throw error;
    }
  },
  async download(request: Request, response: Response) {
    await documentService.download(param(request.params.documentId), request.auth!.user, response);
  },
  async review(request: Request, response: Response) {
    const input = documentReviewSchema.parse(request.body);
    response.status(200).json({
      data: {
        document: await documentService.review(
          param(request.params.documentId),
          input.status,
          input.note,
          request.auth!.user,
        ),
      },
    });
  },
};
