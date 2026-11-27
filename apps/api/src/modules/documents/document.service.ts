import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { chmod, open, readFile, rm, stat } from "node:fs/promises";
import { basename, relative, resolve, sep } from "node:path";
import mongoose from "mongoose";
import type { Response } from "express";
import { DocumentRecordModel } from "../../models/document.model.js";
import { Landowner } from "../../models/landowner.model.js";
import { Parcel } from "../../models/parcel.model.js";
import { Project } from "../../models/project.model.js";
import { Compensation } from "../../models/compensation.model.js";
import { ApiError } from "../../shared/api-error.js";
import type { PublicUser } from "../auth/auth.types.js";
import { createNotifications } from "../notifications/notification.service.js";
import { canAccessDocument } from "./document-access.js";
import { documentStorageRoot } from "./document.upload.js";

type DocumentCategory =
  "identity_proof" | "title_deed" | "survey" | "assessment" | "notification" | "agreement" | "other";

const filePath = (key: string) => {
  if (!/^[a-f\d-]{36}\.upload$/i.test(key))
    throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
  const path = resolve(documentStorageRoot, key);
  if (
    relative(documentStorageRoot, path).startsWith(`..${sep}`) ||
    relative(documentStorageRoot, path) === ".."
  )
    throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
  return path;
};
function cleanName(value: string) {
  return (
    basename(value)
      .replace(/\p{Cc}/gu, "_")
      .replaceAll("/", "_")
      .replaceAll("\\", "_")
      .slice(0, 180) || "document"
  );
}
function publicDocument(item: Record<string, unknown>) {
  return {
    id: String(item._id),
    projectId: String(item.projectId),
    parcelId: item.parcelId ? String(item.parcelId) : null,
    landownerId: item.landownerId ? String(item.landownerId) : null,
    compensationId: item.compensationId ? String(item.compensationId) : null,
    category: String(item.category),
    title: String(item.title),
    description: String(item.description ?? ""),
    status: String(item.status),
    reviewNote: String(item.reviewNote ?? ""),
    reviewedAt: (item.reviewedAt as Date | null | undefined) ?? null,
    documentGroupId: String(item.documentGroupId),
    version: Number(item.version),
    originalName: String(item.originalName),
    mimeType: String(item.mimeType),
    sizeBytes: Number(item.sizeBytes),
    sha256: String(item.sha256),
    uploadedBy: String(item.uploadedBy),
    createdAt: item.createdAt as Date,
    updatedAt: item.updatedAt as Date,
  };
}

export const documentService = {
  async list(actor: PublicUser, projectId?: string) {
    if (actor.role !== "landowner" && !canAccessDocument(actor, null))
      throw new ApiError(403, "DOCUMENT_ACCESS_FORBIDDEN", "You do not have permission to view documents.");
    const filter: Record<string, unknown> = {};
    if (projectId) {
      if (!mongoose.isValidObjectId(projectId))
        throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
      filter.projectId = projectId;
    }
    if (actor.role === "landowner") {
      const owner = await Landowner.findOne({ userId: actor.id }).select("_id").lean();
      if (!owner) return { items: [] };
      filter.landownerId = owner._id;
    }
    const records = await DocumentRecordModel.find(filter)
      .sort({ documentGroupId: 1, version: -1 })
      .limit(500)
      .lean();
    return { items: records.map((item) => publicDocument(item as unknown as Record<string, unknown>)) };
  },
  async create(
    input: {
      projectId: string;
      parcelId?: string | null;
      landownerId?: string | null;
      compensationId?: string | null;
      category: DocumentCategory;
      title: string;
      description: string;
      previousDocumentId?: string;
    },
    file: Express.Multer.File,
    actor: PublicUser,
  ) {
    let persisted = false;
    try {
      await chmod(file.path, 0o600);
      const [project, parcel, owner, compensation] = await Promise.all([
        Project.findById(input.projectId).select("_id"),
        input.parcelId
          ? Parcel.findOne({ _id: input.parcelId, projectId: input.projectId }).select("_id")
          : null,
        input.landownerId
          ? Landowner.findOne({
              _id: input.landownerId,
              ...(input.parcelId ? { relatedParcelIds: input.parcelId } : {}),
            }).select("_id userId")
          : null,
        input.compensationId
          ? Compensation.findOne({
              _id: input.compensationId,
              projectId: input.projectId,
              ...(input.parcelId ? { parcelId: input.parcelId } : {}),
              ...(input.landownerId ? { landownerId: input.landownerId } : {}),
            }).select("_id")
          : null,
      ]);
      if (
        !project ||
        (input.parcelId && !parcel) ||
        (input.landownerId && !owner) ||
        (input.compensationId && !compensation)
      )
        throw new ApiError(
          400,
          "DOCUMENT_LINK_INVALID",
          "The document references do not belong to the selected project and parcel.",
        );
      if (input.landownerId && !input.parcelId)
        throw new ApiError(
          400,
          "DOCUMENT_PARCEL_REQUIRED",
          "A related parcel is required when linking a landowner.",
        );
      if (actor.role === "landowner" && (!owner || String(owner.userId) !== actor.id))
        throw new ApiError(
          403,
          "DOCUMENT_UPLOAD_FORBIDDEN",
          "You may only upload documents for your own verified account link.",
        );
      const handle = await open(file.path, "r");
      try {
        const signature = Buffer.alloc(8);
        const { bytesRead } = await handle.read(signature, 0, 8, 0);
        const bytes = signature.subarray(0, bytesRead);
        const valid =
          (file.mimetype === "application/pdf" && bytes.subarray(0, 5).toString() === "%PDF-") ||
          (file.mimetype === "image/png" && bytes.subarray(0, 4).equals(Buffer.from([137, 80, 78, 71]))) ||
          (file.mimetype === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8);
        if (!valid)
          throw new ApiError(
            415,
            "DOCUMENT_SIGNATURE_INVALID",
            "The file content does not match its accepted type.",
          );
      } finally {
        await handle.close();
      }
      const groupId = input.previousDocumentId
        ? await this.getVersionGroup(input.previousDocumentId, actor, input)
        : randomUUID();
      const latestVersion = groupId
        ? await DocumentRecordModel.findOne({ documentGroupId: groupId })
            .sort({ version: -1 })
            .select("version")
            .lean()
        : null;
      const storageKey = basename(file.path);
      const record = await DocumentRecordModel.create({
        projectId: input.projectId,
        parcelId: input.parcelId ?? null,
        landownerId: input.landownerId ?? null,
        compensationId: input.compensationId ?? null,
        category: input.category,
        title: input.title,
        description: input.description,
        status: "uploaded",
        documentGroupId: groupId,
        version: (latestVersion?.version ?? 0) + 1,
        originalName: cleanName(file.originalname),
        storageKey,
        mimeType: file.mimetype as "application/pdf" | "image/png" | "image/jpeg",
        sizeBytes: file.size,
        sha256: await new Promise<string>((resolveHash, reject) => {
          const hash = createHash("sha256");
          createReadStream(file.path)
            .on("data", (chunk) => hash.update(chunk))
            .on("error", reject)
            .on("end", () => resolveHash(hash.digest("hex")));
        }),
        uploadedBy: actor.id,
      });
      persisted = true;
      await createNotifications(
        [
          String(
            (await Project.findById(input.projectId).select("responsibleOfficer").lean())
              ?.responsibleOfficer ?? "",
          ),
        ],
        {
          projectId: input.projectId,
          category: "documents",
          kind: "document_verification",
          title: "Document uploaded for review",
          message: `${record.title} is ready for document verification.`,
        },
      );
      return publicDocument(record.toObject() as unknown as Record<string, unknown>);
    } catch (error) {
      if (!persisted) await rm(file.path, { force: true });
      throw error;
    }
  },
  async getVersionGroup(
    documentId: string,
    actor: PublicUser,
    input: {
      projectId: string;
      parcelId?: string | null;
      landownerId?: string | null;
      category: DocumentCategory;
    },
  ) {
    if (!mongoose.isValidObjectId(documentId))
      throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    const item = await DocumentRecordModel.findById(documentId);
    if (!item) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    const owner = item.landownerId
      ? await Landowner.findById(item.landownerId).select("userId").lean()
      : null;
    if (!canAccessDocument(actor, owner?.userId ? String(owner.userId) : null))
      throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    if (
      String(item.projectId) !== input.projectId ||
      String(item.parcelId ?? "") !== String(input.parcelId ?? "") ||
      String(item.landownerId ?? "") !== String(input.landownerId ?? "") ||
      item.category !== input.category
    )
      throw new ApiError(
        400,
        "DOCUMENT_VERSION_SCOPE_MISMATCH",
        "A new version must keep the original project, parcel, landowner, and category.",
      );
    return item.documentGroupId;
  },
  async download(documentId: string, actor: PublicUser, response: Response) {
    if (!mongoose.isValidObjectId(documentId))
      throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    const item = await DocumentRecordModel.findById(documentId).select("+storageKey");
    if (!item) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    const owner = item.landownerId
      ? await Landowner.findById(item.landownerId).select("userId").lean()
      : null;
    if (!canAccessDocument(actor, owner?.userId ? String(owner.userId) : null))
      throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    const path = filePath(item.storageKey);
    try {
      await stat(path);
    } catch {
      throw new ApiError(404, "DOCUMENT_CONTENT_MISSING", "The private file is unavailable.");
    }
    response.setHeader("Content-Type", item.mimeType);
    response.setHeader("Content-Length", item.sizeBytes);
    response.setHeader(
      "Content-Disposition",
      `attachment; filename*=UTF-8''${encodeURIComponent(cleanName(item.originalName))}`,
    );
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    await new Promise<void>((resolveStream, reject) => {
      const stream = createReadStream(path);
      stream.on("error", reject);
      response.on("finish", resolveStream);
      stream.pipe(response);
    });
  },
  async readForAnalysis(documentId: string, actor: PublicUser) {
    if (!mongoose.isValidObjectId(documentId))
      throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    const item = await DocumentRecordModel.findById(documentId).select("+storageKey");
    if (!item) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    const owner = item.landownerId
      ? await Landowner.findById(item.landownerId).select("userId").lean()
      : null;
    if (!canAccessDocument(actor, owner?.userId ? String(owner.userId) : null))
      throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    const path = filePath(item.storageKey);
    try {
      await stat(path);
      return {
        filename: cleanName(item.originalName),
        mimeType: item.mimeType,
        bytes: await readFile(path),
      };
    } catch {
      throw new ApiError(404, "DOCUMENT_CONTENT_MISSING", "The private file is unavailable.");
    }
  },
  async review(documentId: string, status: "verified" | "rejected", note: string, actor: PublicUser) {
    if (!mongoose.isValidObjectId(documentId))
      throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    const record = await DocumentRecordModel.findById(documentId);
    if (!record) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
    if (["verified", "rejected"].includes(record.status))
      throw new ApiError(
        409,
        "DOCUMENT_ALREADY_REVIEWED",
        "A reviewed document cannot be re-reviewed. Upload a new version to correct it.",
      );
    record.status = status;
    record.reviewNote = note;
    record.reviewedBy = new mongoose.Types.ObjectId(actor.id);
    record.reviewedAt = new Date();
    await record.save();
    const owner = record.landownerId
      ? await Landowner.findById(record.landownerId).select("userId").lean()
      : null;
    if (owner?.userId)
      await createNotifications([String(owner.userId)], {
        projectId: String(record.projectId),
        category: "documents",
        kind: "document_verification",
        title: status === "verified" ? "Document verified" : "Document needs correction",
        message:
          note ||
          (status === "verified"
            ? "Your document has been marked verified."
            : "Your document was returned for correction."),
      });
    return publicDocument(record.toObject() as unknown as Record<string, unknown>);
  },
};
