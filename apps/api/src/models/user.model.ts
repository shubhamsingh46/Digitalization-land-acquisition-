import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ACCOUNT_STATUSES, ROLES } from "../modules/auth/auth.types.js";

const userSchema = new Schema(
  {
    displayName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, immutable: true },
    status: { type: String, enum: ACCOUNT_STATUSES, default: "pending", required: true },
    lastLoginAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: { transform: hideCredentials },
    toObject: { transform: hideCredentials },
  },
);

function hideCredentials(_document: unknown, record: Record<string, unknown>) {
  delete record.passwordHash;
  return record;
}

export type UserRecord = InferSchemaType<typeof userSchema>;
export const User =
  (mongoose.models.User as Model<UserRecord> | undefined) ?? mongoose.model<UserRecord>("User", userSchema);
