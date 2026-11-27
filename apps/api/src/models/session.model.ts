import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    csrfToken: { type: String, required: true, select: false },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    revokedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, versionKey: false },
);

sessionSchema.index({ userId: 1, revokedAt: 1, expiresAt: 1 });

export type SessionRecord = InferSchemaType<typeof sessionSchema>;
export const Session =
  (mongoose.models.Session as Model<SessionRecord> | undefined) ??
  mongoose.model<SessionRecord>("Session", sessionSchema);
