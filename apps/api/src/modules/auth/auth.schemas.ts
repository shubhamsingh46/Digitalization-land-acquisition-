import { z } from "zod";
import { ACCOUNT_STATUSES, ROLES } from "./auth.types.js";

const password = z
  .string()
  .min(12, "Password must be at least 12 characters")
  .max(128, "Password is too long");
const email = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());

export const registerSchema = z
  .object({
    displayName: z.string().trim().min(2).max(120),
    email,
    password,
  })
  .strict();

export const loginSchema = z.object({ email, password: z.string().min(1).max(128) }).strict();

export const profileSchema = z.object({ displayName: z.string().trim().min(2).max(120) }).strict();

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: password,
  })
  .strict();

export const createUserSchema = z
  .object({
    displayName: z.string().trim().min(2).max(120),
    email,
    role: z
      .enum(ROLES)
      .refine((role) => role !== "super_admin", "Super Admin accounts can only be bootstrapped directly"),
    password,
  })
  .strict();

export const accountStatusSchema = z
  .object({
    status: z
      .enum(ACCOUNT_STATUSES)
      .refine((status) => status !== "pending", "Use active, suspended, or disabled"),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
