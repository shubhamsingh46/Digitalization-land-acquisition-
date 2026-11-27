import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const compensationSchema = new Schema(
  {
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    parcelId: { type: Schema.Types.ObjectId, ref: "Parcel", required: true, index: true },
    landownerId: { type: Schema.Types.ObjectId, ref: "Landowner", required: true, index: true },
    assessedAmount: { type: Number, required: true, min: 0 },
    approvedAmount: { type: Number, default: null, min: 0 },
    currency: { type: String, enum: ["INR"], default: "INR", required: true },
    assessmentNotes: { type: String, trim: true, maxlength: 1000, default: "" },
    approvalStatus: {
      type: String,
      enum: ["draft", "submitted", "approved", "rejected"],
      default: "draft",
      required: true,
    },
    rejectionReason: { type: String, trim: true, maxlength: 1000, default: "" },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    paymentStatus: { type: String, enum: ["pending", "demo_recorded"], default: "pending", required: true },
    paymentDate: { type: Date, default: null },
    paymentReference: { type: String, trim: true, maxlength: 60, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, versionKey: false },
);
compensationSchema.index({ projectId: 1, parcelId: 1, landownerId: 1 }, { unique: true });
compensationSchema.index({ projectId: 1, approvalStatus: 1, paymentStatus: 1, updatedAt: -1 });
compensationSchema.index({ projectId: 1, createdAt: 1 });
compensationSchema.index({ projectId: 1, paymentStatus: 1, paymentDate: 1 });

export type CompensationRecord = InferSchemaType<typeof compensationSchema>;
export const Compensation =
  (mongoose.models.Compensation as Model<CompensationRecord> | undefined) ??
  mongoose.model<CompensationRecord>("Compensation", compensationSchema);

const compensationAuditSchema = new Schema(
  {
    compensationId: { type: Schema.Types.ObjectId, ref: "Compensation", required: true, index: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    action: {
      type: String,
      enum: ["created", "submitted", "approved", "rejected", "demo_payment_recorded"],
      required: true,
    },
    note: { type: String, maxlength: 1000, default: "" },
    occurredAt: { type: Date, default: Date.now, required: true },
  },
  { versionKey: false },
);
export const CompensationAudit =
  (mongoose.models.CompensationAudit as Model<InferSchemaType<typeof compensationAuditSchema>> | undefined) ??
  mongoose.model("CompensationAudit", compensationAuditSchema);
