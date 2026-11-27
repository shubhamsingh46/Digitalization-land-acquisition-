import mongoose, { type HydratedDocument } from "mongoose";
import { Landowner } from "../../models/landowner.model.js";
import { Parcel } from "../../models/parcel.model.js";
import { Project, type ProjectRecord } from "../../models/project.model.js";
import { User } from "../../models/user.model.js";
import { ApiError } from "../../shared/api-error.js";
import type { ProjectInput } from "./project.schemas.js";
import type { ParcelInput } from "./project.schemas.js";
import type { PublicUser } from "../auth/auth.types.js";
import { workflowService } from "../workflow/workflow.service.js";
import { createNotifications } from "../notifications/notification.service.js";

type ProjectDocument = HydratedDocument<ProjectRecord>;
type ProjectQuery = {
  q?: string;
  state?: string;
  district?: string;
  projectType?: string;
  projectStatus?: string;
  currentAcquisitionStage?: string;
  page: number;
  pageSize: number;
  sortBy: "projectName" | "createdAt" | "projectBudget" | "expectedCompletionDate" | "projectStatus";
  sortOrder: "asc" | "desc";
  includeArchived: "true" | "false";
};

function safePattern(value: string) {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

function formatDate(value: unknown) {
  return new Date(
    value instanceof Date || typeof value === "string" || typeof value === "number" ? value : String(value),
  )
    .toISOString()
    .slice(0, 10);
}

function projectDto(project: ProjectDocument | Record<string, unknown>) {
  const value = project as unknown as Record<string, unknown>;
  const officer = value.responsibleOfficer;
  const populatedOfficer =
    officer && typeof officer === "object" ? (officer as Record<string, unknown>) : null;
  return {
    id: String(value._id ?? value.id),
    projectName: value.projectName,
    projectIdentifier: value.projectIdentifier,
    projectType: value.projectType,
    description: value.description,
    state: value.state,
    district: value.district,
    village: value.village,
    implementingAgency: value.implementingAgency,
    projectBudget: value.projectBudget,
    requiredLandAreaAcres: value.requiredLandAreaAcres,
    projectStartDate: formatDate(value.projectStartDate),
    expectedCompletionDate: formatDate(value.expectedCompletionDate),
    boundary: value.boundary ?? null,
    currentAcquisitionStage: value.currentAcquisitionStage,
    projectStatus: value.projectStatus,
    responsibleOfficer: populatedOfficer
      ? {
          id: String(populatedOfficer._id ?? populatedOfficer.id),
          displayName: String(populatedOfficer.displayName ?? ""),
        }
      : null,
    archivedAt: value.archivedAt ?? null,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

async function populatedProject(projectId: string) {
  const project = await Project.findById(projectId).populate("responsibleOfficer", "displayName");
  if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
  return projectDto(project as unknown as ProjectDocument);
}

function conflictOnDuplicate(error: unknown): never {
  if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
    throw new ApiError(409, "PROJECT_IDENTIFIER_IN_USE", "That project identifier is already in use.");
  }
  throw error;
}

export const projectService = {
  async list(input: ProjectQuery) {
    const filter: Record<string, unknown> = {};
    if (input.includeArchived !== "true") filter.archivedAt = null;
    if (input.state) filter.state = new RegExp(`^${safePattern(input.state).source}$`, "i");
    if (input.district) filter.district = new RegExp(`^${safePattern(input.district).source}$`, "i");
    if (input.projectType) filter.projectType = input.projectType;
    if (input.projectStatus) filter.projectStatus = input.projectStatus;
    if (input.currentAcquisitionStage) filter.currentAcquisitionStage = input.currentAcquisitionStage;
    if (input.q) {
      const pattern = safePattern(input.q);
      filter.$or = [
        { projectName: pattern },
        { projectIdentifier: pattern },
        { village: pattern },
        { district: pattern },
        { implementingAgency: pattern },
      ];
    }
    const direction = input.sortOrder === "asc" ? 1 : -1;
    const [items, total] = await Promise.all([
      Project.find(filter)
        .sort({ [input.sortBy]: direction, _id: 1 })
        .skip((input.page - 1) * input.pageSize)
        .limit(input.pageSize)
        .populate("responsibleOfficer", "displayName")
        .lean(),
      Project.countDocuments(filter),
    ]);
    return {
      items: items.map((item) => projectDto(item as unknown as Record<string, unknown>)),
      page: input.page,
      pageSize: input.pageSize,
      total,
      totalPages: Math.ceil(total / input.pageSize),
    };
  },

  async get(projectId: string) {
    if (!mongoose.isValidObjectId(projectId))
      throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
    return populatedProject(projectId);
  },

  async create(input: ProjectInput, actor: PublicUser, requestId?: string) {
    const officerId = input.responsibleOfficer ?? actor.id;
    const officer = await User.findOne({ _id: officerId, status: "active" }).select("_id");
    if (!officer) throw new ApiError(400, "OFFICER_INVALID", "Select an active responsible officer.");
    try {
      const project = await Project.create({
        ...input,
        projectStartDate: new Date(input.projectStartDate),
        expectedCompletionDate: new Date(input.expectedCompletionDate),
        responsibleOfficer: officer._id,
        createdBy: actor.id,
      });
      await workflowService.initialize(project.id, actor, requestId);
      return populatedProject(project.id);
    } catch (error) {
      return conflictOnDuplicate(error);
    }
  },

  async update(projectId: string, input: ProjectInput, actor: PublicUser) {
    if (!mongoose.isValidObjectId(projectId))
      throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
    const officerId = input.responsibleOfficer;
    const current = await Project.findOne({ _id: projectId, archivedAt: null });
    if (!current) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const wasOverdue = current.expectedCompletionDate < today && current.projectStatus !== "completed";
    if (officerId) {
      const officer = await User.exists({ _id: officerId, status: "active" });
      if (!officer) throw new ApiError(400, "OFFICER_INVALID", "Select an active responsible officer.");
    }
    try {
      await Project.updateOne(
        { _id: projectId, archivedAt: null },
        {
          $set: {
            ...input,
            projectStartDate: new Date(input.projectStartDate),
            expectedCompletionDate: new Date(input.expectedCompletionDate),
            ...(officerId ? { responsibleOfficer: officerId } : {}),
          },
        },
        { runValidators: true },
      );
      const isOverdue = new Date(input.expectedCompletionDate) < today && input.projectStatus !== "completed";
      if (isOverdue && !wasOverdue) {
        await createNotifications([String(current.responsibleOfficer), String(current.createdBy)], {
          projectId,
          category: "project_delay",
          kind: "project_delay",
          title: "Project completion date passed",
          message: "The expected completion date has passed. Review the project schedule and status.",
          excludeUserId: actor.id,
        });
      }
      return populatedProject(projectId);
    } catch (error) {
      return conflictOnDuplicate(error);
    }
  },

  async archive(projectId: string) {
    if (!mongoose.isValidObjectId(projectId))
      throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
    const project = await Project.findOneAndUpdate(
      { _id: projectId, archivedAt: null },
      { $set: { archivedAt: new Date() } },
      { new: true },
    ).populate("responsibleOfficer", "displayName");
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
    return projectDto(project as unknown as ProjectDocument);
  },

  async listProjectParcels(projectId: string, input: Omit<ParcelListInput, "projectId">) {
    if (!mongoose.isValidObjectId(projectId))
      throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
    const projectExists = await Project.exists({ _id: projectId });
    if (!projectExists) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
    return parcelServiceList({ ...input, projectId });
  },
};

type ParcelListInput = {
  q?: string;
  projectId?: string;
  district?: string;
  village?: string;
  acquisitionStatus?: string;
  page: number;
  pageSize: number;
  sortOrder: "asc" | "desc";
};

function parcelDto(parcel: Record<string, unknown>, ownerCount: number) {
  const project = parcel.projectId;
  const populatedProject =
    project && typeof project === "object" ? (project as Record<string, unknown>) : null;
  return {
    id: String(parcel._id ?? parcel.id),
    parcelIdentifier: parcel.parcelIdentifier,
    project: populatedProject
      ? {
          id: String(populatedProject._id),
          projectName: populatedProject.projectName,
          projectIdentifier: populatedProject.projectIdentifier,
        }
      : null,
    projectId: String(populatedProject?._id ?? project),
    surveyNumber: parcel.surveyNumber,
    village: parcel.village,
    district: parcel.district,
    landAreaAcres: parcel.landAreaAcres,
    landClassification: parcel.landClassification,
    ownerCount,
    acquisitionStatus: parcel.acquisitionStatus,
    compensationStatus: parcel.compensationStatus,
    geometry: parcel.geometry ?? null,
    createdAt: parcel.createdAt,
    updatedAt: parcel.updatedAt,
  };
}

async function parcelServiceList(input: ParcelListInput) {
  const filter: Record<string, unknown> = {};
  if (input.projectId) filter.projectId = input.projectId;
  if (input.district) filter.district = new RegExp(`^${safePattern(input.district).source}$`, "i");
  if (input.village) filter.village = new RegExp(`^${safePattern(input.village).source}$`, "i");
  if (input.acquisitionStatus) filter.acquisitionStatus = input.acquisitionStatus;
  if (input.q) {
    const pattern = safePattern(input.q);
    filter.$or = [{ parcelIdentifier: pattern }, { surveyNumber: pattern }, { village: pattern }];
  }
  const [items, total] = await Promise.all([
    Parcel.find(filter)
      .sort({ parcelIdentifier: input.sortOrder === "asc" ? 1 : -1 })
      .skip((input.page - 1) * input.pageSize)
      .limit(input.pageSize)
      .populate("projectId", "projectName projectIdentifier")
      .lean(),
    Parcel.countDocuments(filter),
  ]);
  const counts = items.length
    ? await Landowner.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
        { $match: { relatedParcelIds: { $in: items.map((item) => item._id) } } },
        { $unwind: "$relatedParcelIds" },
        { $match: { relatedParcelIds: { $in: items.map((item) => item._id) } } },
        { $group: { _id: "$relatedParcelIds", count: { $sum: 1 } } },
      ])
    : [];
  const countMap = new Map(counts.map((item) => [String(item._id), item.count]));
  return {
    items: items.map((item) =>
      parcelDto(item as unknown as Record<string, unknown>, countMap.get(String(item._id)) ?? 0),
    ),
    page: input.page,
    pageSize: input.pageSize,
    total,
    totalPages: Math.ceil(total / input.pageSize),
  };
}

export const parcelService = {
  list: parcelServiceList,

  async create(projectId: string, input: ParcelInput, actorId: string) {
    if (!mongoose.isValidObjectId(projectId))
      throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
    const project = await Project.findOne({ _id: projectId, archivedAt: null });
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "An active project is required.");
    try {
      const parcel = await Parcel.create({ ...input, projectId, createdBy: actorId });
      return this.get(parcel.id);
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
        throw new ApiError(
          409,
          "PARCEL_IDENTIFIER_IN_USE",
          "That parcel identifier already exists in this project.",
        );
      }
      throw error;
    }
  },

  async update(parcelId: string, input: ParcelInput) {
    if (!mongoose.isValidObjectId(parcelId))
      throw new ApiError(404, "PARCEL_NOT_FOUND", "Parcel was not found.");
    const parcel = await Parcel.findByIdAndUpdate(
      parcelId,
      { $set: input },
      { new: true, runValidators: true },
    )
      .populate("projectId", "projectName projectIdentifier")
      .lean();
    if (!parcel) throw new ApiError(404, "PARCEL_NOT_FOUND", "Parcel was not found.");
    const ownerCount = await Landowner.countDocuments({ relatedParcelIds: parcel._id });
    return parcelDto(parcel as unknown as Record<string, unknown>, ownerCount);
  },

  async get(parcelId: string) {
    if (!mongoose.isValidObjectId(parcelId))
      throw new ApiError(404, "PARCEL_NOT_FOUND", "Parcel was not found.");
    const parcel = await Parcel.findById(parcelId)
      .populate("projectId", "projectName projectIdentifier")
      .lean();
    if (!parcel) throw new ApiError(404, "PARCEL_NOT_FOUND", "Parcel was not found.");
    const ownerCount = await Landowner.countDocuments({ relatedParcelIds: parcel._id });
    return parcelDto(parcel as unknown as Record<string, unknown>, ownerCount);
  },
};
