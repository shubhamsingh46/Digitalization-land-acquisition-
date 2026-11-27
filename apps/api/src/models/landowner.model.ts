import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { VERIFICATION_STATUSES } from "../modules/projects/project.types.js";

function hideEncryptedPii(_document: unknown, record: Record<string, unknown>) {
  Reflect.deleteProperty(record, "nameEncrypted");
  Reflect.deleteProperty(record, "emailEncrypted");
  Reflect.deleteProperty(record, "phoneEncrypted");
  Reflect.deleteProperty(record, "addressEncrypted");
  return record;
}

const documentSchema = new Schema(
  {
    documentType: {
      type: String,
      enum: ["identity_proof", "title_deed", "consent", "other"],
      required: true,
    },
    status: { type: String, enum: ["not_received", "received", "verified"], default: "not_received" },
    receivedAt: { type: Date, default: null },
  },
  { _id: false },
);

const landownerSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", unique: true, sparse: true },
    nameEncrypted: { type: String, required: true, select: false },
    emailEncrypted: { type: String, default: null, select: false },
    phoneEncrypted: { type: String, required: true, select: false },
    addressEncrypted: { type: String, default: null, select: false },
    verificationStatus: { type: String, enum: VERIFICATION_STATUSES, default: "unverified", required: true },
    relatedParcelIds: [{ type: Schema.Types.ObjectId, ref: "Parcel" }],
    documents: { type: [documentSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: { transform: hideEncryptedPii },
    toObject: { transform: hideEncryptedPii },
  },
);
landownerSchema.index({ relatedParcelIds: 1 });

export type LandownerRecord = InferSchemaType<typeof landownerSchema>;
export const Landowner =
  (mongoose.models.Landowner as Model<LandownerRecord> | undefined) ??
  mongoose.model<LandownerRecord>("Landowner", landownerSchema);
