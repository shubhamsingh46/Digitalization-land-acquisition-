import mongoose from "mongoose";
import { createServer } from "node:http";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./shared/logger.js";
import { initializeRealtime } from "./realtime/socket.js";

const server = createServer(app);
const io = initializeRealtime(server);
server.listen(env.API_PORT, "0.0.0.0", () => {
  logger.info({ port: env.API_PORT }, "API listening");
});

let shuttingDown = false;
let reconnectTimer: NodeJS.Timeout | undefined;

async function connectDatabase(attempt = 1): Promise<void> {
  if (shuttingDown) return;
  try {
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    logger.info("MongoDB connected");
  } catch (error) {
    if (shuttingDown) return;
    const delayMs = Math.min(1000 * 2 ** Math.min(attempt - 1, 5), 30_000);
    logger.error(
      { errorType: error instanceof Error ? error.name : "unknown", attempt, retryInMs: delayMs },
      "MongoDB connection failed; retry scheduled",
    );
    reconnectTimer = setTimeout(() => void connectDatabase(attempt + 1), delayMs);
    reconnectTimer.unref();
  }
}

void connectDatabase();

function shutdown(signal: string) {
  logger.info({ signal }, "Shutting down API");
  shuttingDown = true;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  io.close(() => {
    void mongoose.disconnect().finally(() => process.exit(0));
  });
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
