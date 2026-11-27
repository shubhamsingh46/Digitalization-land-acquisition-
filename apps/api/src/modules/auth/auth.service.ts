import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import type { HydratedDocument } from "mongoose";
import { env } from "../../config/env.js";
import { Session } from "../../models/session.model.js";
import { User, type UserRecord } from "../../models/user.model.js";
import { ApiError } from "../../shared/api-error.js";
import type { AccountStatus, PublicUser, Role } from "./auth.types.js";
import type {
  CreateUserInput,
  LoginInput,
  PasswordChangeInput,
  ProfileInput,
  RegisterInput,
} from "./auth.schemas.js";
import { createJwtTools } from "./jwt.service.js";
import { hashPassword, verifyPassword } from "./password.service.js";

const jwt = createJwtTools(env.AUTH_JWT_SECRET, "land-acquisition-api", "land-acquisition-web");
let dummyPasswordHash: Promise<string> | undefined;

function getDummyPasswordHash() {
  dummyPasswordHash ??= hashPassword(randomBytes(32).toString("base64url"));
  return dummyPasswordHash;
}

function toPublicUser(user: HydratedDocument<UserRecord>): PublicUser {
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    role: user.role as Role,
    status: user.status as AccountStatus,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt ?? null,
  };
}

function throwConflictOnDuplicate(error: unknown): never {
  if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
    throw new ApiError(409, "EMAIL_IN_USE", "An account with that email already exists.");
  }
  throw error;
}

export const authService = {
  async registerLandowner(input: RegisterInput): Promise<PublicUser> {
    const passwordHash = await hashPassword(input.password);
    try {
      const user = await User.create({
        displayName: input.displayName,
        email: input.email,
        passwordHash,
        role: "landowner",
        status: "pending",
      });
      return toPublicUser(user);
    } catch (error) {
      return throwConflictOnDuplicate(error);
    }
  },

  async login(input: LoginInput) {
    const user = await User.findOne({ email: input.email }).select("+passwordHash");
    const passwordHash = user?.passwordHash ?? (await getDummyPasswordHash());
    const passwordMatches = await verifyPassword(passwordHash, input.password);
    if (!user || !passwordMatches) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
    }
    if (user.status !== "active") {
      throw new ApiError(
        403,
        "ACCOUNT_NOT_ACTIVE",
        "This account is awaiting administrator approval or is currently unavailable.",
      );
    }

    const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);
    const csrfToken = randomBytes(32).toString("base64url");
    const session = await Session.create({ userId: user._id, csrfToken, expiresAt });
    const accessToken = await jwt.sign({ userId: user.id, sessionId: session.id, expiresAt });
    user.lastLoginAt = new Date();
    await user.save();

    return { accessToken, csrfToken, expiresAt, user: toPublicUser(user) };
  },

  async verifyToken(token: string) {
    return jwt.verify(token);
  },

  async findSession(sessionId: string, userId: string) {
    if (!mongoose.isValidObjectId(sessionId) || !mongoose.isValidObjectId(userId)) return null;
    return Session.findOne({
      _id: sessionId,
      userId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).select("+csrfToken");
  },

  async findActiveUser(userId: string) {
    if (!mongoose.isValidObjectId(userId)) return null;
    return User.findOne({ _id: userId, status: "active" });
  },

  async getCurrentUser(userId: string): Promise<PublicUser> {
    const user = await User.findById(userId);
    if (!user || user.status !== "active") throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
    return toPublicUser(user);
  },

  async updateProfile(userId: string, input: ProfileInput): Promise<PublicUser> {
    const user = await User.findByIdAndUpdate(
      userId,
      { displayName: input.displayName },
      { new: true, runValidators: true },
    );
    if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
    return toPublicUser(user);
  },

  async changePassword(userId: string, input: PasswordChangeInput): Promise<void> {
    const user = await User.findById(userId).select("+passwordHash");
    if (!user || !(await verifyPassword(user.passwordHash, input.currentPassword))) {
      throw new ApiError(400, "CURRENT_PASSWORD_INVALID", "Current password is incorrect.");
    }
    if (await verifyPassword(user.passwordHash, input.newPassword)) {
      throw new ApiError(
        400,
        "PASSWORD_UNCHANGED",
        "Choose a new password that differs from the current password.",
      );
    }
    user.passwordHash = await hashPassword(input.newPassword);
    user.passwordChangedAt = new Date();
    await user.save();
    await Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  },

  async logout(sessionId: string): Promise<void> {
    await Session.updateOne({ _id: sessionId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  },

  async createAccount(input: CreateUserInput): Promise<PublicUser> {
    const passwordHash = await hashPassword(input.password);
    try {
      const user = await User.create({
        displayName: input.displayName,
        email: input.email,
        passwordHash,
        role: input.role,
        status: "pending",
      });
      return toPublicUser(user);
    } catch (error) {
      return throwConflictOnDuplicate(error);
    }
  },

  async listAccounts(limit = 100): Promise<PublicUser[]> {
    const users = await User.find()
      .sort({ createdAt: -1 })
      .limit(Math.min(Math.max(limit, 1), 100));
    return users.map(toPublicUser);
  },

  async updateAccountStatus(id: string, status: AccountStatus, currentUserId: string): Promise<PublicUser> {
    if (!mongoose.isValidObjectId(id)) throw new ApiError(404, "USER_NOT_FOUND", "User was not found.");
    if (id === currentUserId && status !== "active") {
      throw new ApiError(409, "CANNOT_DISABLE_SELF", "You cannot deactivate your own account.");
    }

    const current = await User.findById(id);
    if (!current) throw new ApiError(404, "USER_NOT_FOUND", "User was not found.");
    if (current.role === "super_admin" && status !== "active") {
      const activeSuperAdmins = await User.countDocuments({ role: "super_admin", status: "active" });
      if (activeSuperAdmins <= 1) {
        throw new ApiError(409, "LAST_SUPER_ADMIN", "The last active Super Admin cannot be deactivated.");
      }
    }

    current.status = status;
    await current.save();
    if (status !== "active") {
      await Session.updateMany({ userId: id, revokedAt: null }, { $set: { revokedAt: new Date() } });
    }
    return toPublicUser(current);
  },
};
