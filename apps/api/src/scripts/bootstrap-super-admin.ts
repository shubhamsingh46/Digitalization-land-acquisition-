import mongoose from "mongoose";
import { env } from "../config/env.js";
import { User } from "../models/user.model.js";
import { hashPassword } from "../modules/auth/password.service.js";
import { logger } from "../shared/logger.js";

async function bootstrap() {
  if (env.NODE_ENV !== "development") {
    throw new Error("Super Admin bootstrap is available only when NODE_ENV=development.");
  }
  if (!env.BOOTSTRAP_ADMIN_EMAIL || !env.BOOTSTRAP_ADMIN_PASSWORD) {
    throw new Error("Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD for this one-time command.");
  }

  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const existingAdmin = await User.findOne({ role: "super_admin" }).select("_id").lean();
  if (existingAdmin) {
    throw new Error(
      "Bootstrap refused: a Super Admin already exists. Use the existing administrator account.",
    );
  }
  const email = env.BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
  if (await User.exists({ email })) {
    throw new Error("Bootstrap refused: the configured email already belongs to another account.");
  }

  const passwordHash = await hashPassword(env.BOOTSTRAP_ADMIN_PASSWORD);
  const account = await User.create({
    displayName: env.BOOTSTRAP_ADMIN_NAME,
    email,
    passwordHash,
    role: "super_admin",
    status: "active",
  });
  logger.info({ userId: account.id }, "Initial Super Admin account created");
}

bootstrap()
  .catch((error: unknown) => {
    logger.error(
      { errorType: error instanceof Error ? error.name : "unknown" },
      "Super Admin bootstrap failed",
    );
    process.exitCode = 1;
  })
  .finally(async () => mongoose.disconnect());
