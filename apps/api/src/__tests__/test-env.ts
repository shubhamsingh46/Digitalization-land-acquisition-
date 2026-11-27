// Supply isolated non-production configuration for tests that import API modules.
// Existing values (including explicitly configured integration-test credentials) win.
process.env.NODE_ENV ??= "test";
process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/land_acquisition_test";
process.env.AUTH_JWT_SECRET ??= "test-only-auth-jwt-secret-at-least-32-characters";
process.env.PII_ENCRYPTION_KEY ??= "a5".repeat(32);
