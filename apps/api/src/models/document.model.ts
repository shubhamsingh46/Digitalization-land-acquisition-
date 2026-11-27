import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const documentSchema = new Schema(
  {
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    parcelId: { type: Schema.Types.ObjectId, ref: "Parcel", default: null, index: true },
    landownerId: { type: Schema.Types.ObjectId, ref: "Landowner", default: null, index: true },
    compensationId: { type: Schema.Types.ObjectId, ref: "Compensation", default: null, index: true },
    category: {
      type: String,
      enum: ["identity_proof", "title_deed", "survey", "assessment", "notification", "agreement", "other"],
      required: true,
    },
    title: { type: String, trim: true, minlength: 2, maxlength: 160, required: true },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    status: {
      type: String,
      enum: ["uploaded", "under_review", "verified", "rejected"],
      default: "uploaded",
      required: true,
    },
    reviewNote: { type: String, maxlength: 500, default: "" },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    documentGroupId: { type: String, required: true, index: true },
    version: { type: Number, min: 1, required: true },
    originalName: { type: String, required: true, maxlength: 180 },
    storageKey: { type: String, required: true, unique: true, select: false },
    mimeType: { type: String, enum: ["application/pdf", "image/png", "image/jpeg"], required: true },
    sizeBytes: { type: Number, min: 1, max: 10 * 1024 * 1024, required: true },
    sha256: { type: String, match: /^[a-f0-9]{64}$/, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: { transform: hideStorageKey },
    toObject: { transform: hideStorageKey },
  },
);

function hideStorageKey(_document: unknown, record: Record<string, unknown>) {
  delete record.storageKey;
  return record;
}
documentSchema.index({ documentGroupId: 1, version: 1 }, { unique: true });
documentSchema.index({ projectId: 1, createdAt: -1 });

export type DocumentRecord = InferSchemaType<typeof documentSchema>;
export const DocumentRecordModel =
  (mongoose.models.ManagedDocument as Model<DocumentRecord> | undefined) ??
  mongoose.model<DocumentRecord>("ManagedDocument", documentSchema);
