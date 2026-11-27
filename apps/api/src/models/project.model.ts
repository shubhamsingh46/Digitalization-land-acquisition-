import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ACQUISITION_STAGES, PROJECT_STATUSES, PROJECT_TYPES } from "../modules/projects/project.types.js";

const projectSchema = new Schema(
  {
    projectName: { type: String, required: true, trim: true, minlength: 3, maxlength: 160 },
    projectIdentifier: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    projectType: { type: String, enum: PROJECT_TYPES, required: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    state: { type: String, required: true, trim: true, maxlength: 80 },
    district: { type: String, required: true, trim: true, maxlength: 100 },
    village: { type: String, required: true, trim: true, maxlength: 120 },
    implementingAgency: { type: String, required: true, trim: true, maxlength: 160 },
    projectBudget: { type: Number, required: true, min: 0 },
    requiredLandAreaAcres: { type: Number, required: true, min: 0.01 },
    projectStartDate: { type: Date, required: true },
    expectedCompletionDate: { type: Date, required: true },
    boundary: { type: Schema.Types.Mixed, default: null },
    currentAcquisitionStage: { type: String, enum: ACQUISITION_STAGES, default: "planning", required: true },
    projectStatus: { type: String, enum: PROJECT_STATUSES, default: "planned", required: true },
    responsibleOfficer: { type: Schema.Types.ObjectId, ref: "User", required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

projectSchema.index({ projectIdentifier: 1 }, { unique: true });
projectSchema.index({ archivedAt: 1, projectStatus: 1, state: 1, district: 1 });
projectSchema.index({ archivedAt: 1, projectStartDate: 1 });
projectSchema.index({ archivedAt: 1, state: 1, district: 1, projectType: 1, projectStatus: 1 });
projectSchema.index({ projectName: "text", projectIdentifier: "text", village: "text", district: "text" });

export type ProjectRecord = InferSchemaType<typeof projectSchema>;
export const Project =
  (mongoose.models.Project as Model<ProjectRecord> | undefined) ??
  mongoose.model<ProjectRecord>("Project", projectSchema);
