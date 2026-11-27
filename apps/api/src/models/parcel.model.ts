import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import {
  ACQUISITION_STATUSES,
  COMPENSATION_STATUSES,
  LAND_CLASSIFICATIONS,
} from "../modules/projects/project.types.js";

const parcelSchema = new Schema(
  {
    parcelIdentifier: { type: String, required: true, trim: true, uppercase: true, maxlength: 60 },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    surveyNumber: { type: String, required: true, trim: true, maxlength: 80 },
    village: { type: String, required: true, trim: true, maxlength: 120 },
    district: { type: String, required: true, trim: true, maxlength: 100 },
    landAreaAcres: { type: Number, required: true, min: 0.001 },
    landClassification: { type: String, enum: LAND_CLASSIFICATIONS, required: true },
    acquisitionStatus: { type: String, enum: ACQUISITION_STATUSES, default: "identified", required: true },
    compensationStatus: {
      type: String,
      enum: COMPENSATION_STATUSES,
      default: "not_assessed",
      required: true,
    },
    geometry: { type: Schema.Types.Mixed, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, versionKey: false },
);

parcelSchema.index({ projectId: 1, parcelIdentifier: 1 }, { unique: true });
parcelSchema.index({ projectId: 1, acquisitionStatus: 1 });
parcelSchema.index({ geometry: "2dsphere" });

export type ParcelRecord = InferSchemaType<typeof parcelSchema>;
export const Parcel =
  (mongoose.models.Parcel as Model<ParcelRecord> | undefined) ??
  mongoose.model<ParcelRecord>("Parcel", parcelSchema);
