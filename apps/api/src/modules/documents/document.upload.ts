import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import { env } from "../../config/env.js";
import { ApiError } from "../../shared/api-error.js";

export const documentStorageRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../",
  env.PRIVATE_DOCUMENTS_DIR,
);
const acceptedTypes = new Set(["application/pdf", "image/png", "image/jpeg"]);
export const documentUpload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => {
      void mkdir(documentStorageRoot, { recursive: true, mode: 0o700 }).then(
        () => callback(null, documentStorageRoot),
        (error: unknown) =>
          callback(
            error instanceof Error ? error : new Error("Private document storage is unavailable."),
            "",
          ),
      );
    },
    filename: (_request, _file, callback) => callback(null, `${randomUUID()}.upload`),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 8, fieldSize: 16 * 1024 },
  fileFilter: (_request, file, callback) => {
    if (!acceptedTypes.has(file.mimetype))
      return callback(new ApiError(415, "DOCUMENT_TYPE_NOT_ALLOWED", "Upload a PDF, PNG, or JPEG document."));
    callback(null, true);
  },
});
