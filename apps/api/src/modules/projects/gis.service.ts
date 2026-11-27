import mongoose from "mongoose";
import { Landowner } from "../../models/landowner.model.js";
import { Parcel } from "../../models/parcel.model.js";
import { Project } from "../../models/project.model.js";
import { ApiError } from "../../shared/api-error.js";
import type { ParcelMapQueryInput } from "./project.schemas.js";

function exactPattern(value: string) {
  return new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
}

export function buildParcelMapFilter(input: ParcelMapQueryInput): Record<string, unknown> {
  const filter: Record<string, unknown> = { geometry: { $exists: true, $ne: null } };
  if (input.projectId) filter.projectId = new mongoose.Types.ObjectId(input.projectId);
  if (input.district) filter.district = exactPattern(input.district);
  if (input.village) filter.village = exactPattern(input.village);
  if (input.acquisitionStatus) filter.acquisitionStatus = input.acquisitionStatus;
  if (
    input.west !== undefined &&
    input.south !== undefined &&
    input.east !== undefined &&
    input.north !== undefined
  ) {
    filter.geometry = {
      $geoIntersects: {
        $geometry: {
          type: "Polygon",
          coordinates: [
            [
              [input.west, input.south],
              [input.east, input.south],
              [input.east, input.north],
              [input.west, input.north],
              [input.west, input.south],
            ],
          ],
        },
      },
    };
  }
  return filter;
}

export const gisService = {
  async getParcelFeatureCollection(input: ParcelMapQueryInput) {
    const filter = buildParcelMapFilter(input);
    const [records, project] = await Promise.all([
      Parcel.find(filter)
        .sort({ parcelIdentifier: 1, _id: 1 })
        .limit(input.limit + 1)
        .populate("projectId", "projectName projectIdentifier")
        .lean(),
      input.projectId
        ? Project.findById(input.projectId).select("boundary projectName projectIdentifier").lean()
        : Promise.resolve(null),
    ]);
    if (input.projectId && !project) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");

    const truncated = records.length > input.limit;
    const visibleRecords = records.slice(0, input.limit);
    const counts = visibleRecords.length
      ? await Landowner.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
          { $match: { relatedParcelIds: { $in: visibleRecords.map((item) => item._id) } } },
          { $unwind: "$relatedParcelIds" },
          { $match: { relatedParcelIds: { $in: visibleRecords.map((item) => item._id) } } },
          { $group: { _id: "$relatedParcelIds", count: { $sum: 1 } } },
        ])
      : [];
    const ownerCounts = new Map(counts.map((count) => [String(count._id), count.count]));

    return {
      type: "FeatureCollection" as const,
      features: visibleRecords.map((record) => {
        const projectRef = record.projectId as unknown as Record<string, unknown>;
        return {
          type: "Feature" as const,
          id: String(record._id),
          geometry: record.geometry as Record<string, unknown>,
          properties: {
            parcelId: String(record._id),
            parcelIdentifier: record.parcelIdentifier,
            surveyNumber: record.surveyNumber,
            projectId: String(projectRef?._id ?? record.projectId),
            projectName: String(projectRef?.projectName ?? ""),
            projectIdentifier: String(projectRef?.projectIdentifier ?? ""),
            district: record.district,
            village: record.village,
            landAreaAcres: record.landAreaAcres,
            landClassification: record.landClassification,
            acquisitionStatus: record.acquisitionStatus,
            compensationStatus: record.compensationStatus,
            ownerCount: ownerCounts.get(String(record._id)) ?? 0,
          },
        };
      }),
      projectBoundary: project?.boundary ?? null,
      project: project
        ? { id: String(project._id), name: project.projectName, identifier: project.projectIdentifier }
        : null,
      limit: input.limit,
      truncated,
      coordinateReference: "WGS84 / CRS84 (longitude, latitude)",
    };
  },
};
