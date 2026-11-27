import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.env") });

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
    WEB_ORIGIN: z.string().url().default("http://localhost:5173"),
    AUTH_JWT_SECRET: z.string().min(32, "AUTH_JWT_SECRET must contain at least 32 characters"),
    PII_ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/, "PII_ENCRYPTION_KEY must be 64 hex characters"),
    PRIVATE_DOCUMENTS_DIR: z.string().trim().min(1).default("data/private-documents"),
    AI_SERVICE_URL: z.string().url().default("http://127.0.0.1:8000"),
    AI_SERVICE_TOKEN: z.string().min(32).optional(),
    AI_SERVICE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(12000),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(24).default(8),
    BOOTSTRAP_ADMIN_EMAIL: z.string().trim().email().optional(),
    BOOTSTRAP_ADMIN_PASSWORD: z.string().min(12).max(128).optional(),
    BOOTSTRAP_ADMIN_NAME: z.string().trim().min(2).max(120).default("Initial Super Administrator"),
  })
  .superRefine((configuration, context) => {
    if (configuration.NODE_ENV !== "production") return;

    if (new URL(configuration.WEB_ORIGIN).protocol !== "https:") {
      context.addIssue({
        code: "custom",
        path: ["WEB_ORIGIN"],
        message: "Production WEB_ORIGIN must use HTTPS.",
      });
    }
    if (
      new URL(configuration.WEB_ORIGIN).pathname !== "/" ||
      new URL(configuration.WEB_ORIGIN).username ||
      new URL(configuration.WEB_ORIGIN).password
    ) {
      context.addIssue({
        code: "custom",
        path: ["WEB_ORIGIN"],
        message: "Production WEB_ORIGIN must be a bare origin without a path or credentials.",
      });
    }
    if (/replace-with|change-me|changeme|example/i.test(configuration.AUTH_JWT_SECRET)) {
      context.addIssue({
        code: "custom",
        path: ["AUTH_JWT_SECRET"],
        message: "Use a unique random production JWT secret.",
      });
    }
    if (
      !configuration.AI_SERVICE_TOKEN ||
      /replace-with|change-me|changeme|example/i.test(configuration.AI_SERVICE_TOKEN)
    ) {
      context.addIssue({
        code: "custom",
        path: ["AI_SERVICE_TOKEN"],
        message: "Configure a unique internal AI service token in production.",
      });
    }
    const hasMongoTls =
      configuration.MONGODB_URI.startsWith("mongodb+srv://") ||
      /[?&](tls|ssl)=true(?:&|$)/i.test(configuration.MONGODB_URI);
    if (!hasMongoTls) {
      context.addIssue({
        code: "custom",
        path: ["MONGODB_URI"],
        message: "Production MONGODB_URI must enable TLS (or use mongodb+srv).",
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Invalid environment configuration: ${z.prettifyError(parsed.error)}`);
}

export const env = parsed.data;
