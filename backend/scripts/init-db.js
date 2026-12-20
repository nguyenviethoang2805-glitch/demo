import "dotenv/config";
import { initializeDatabase } from "../src/db/initialize.js";

function parseOptionalPositiveInt(value) {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

try {
  await initializeDatabase({
    databaseUrl: process.env.DATABASE_URL,
    dbSsl: process.env.DB_SSL === "true",
    seedDemo: process.env.SEED_DEMO === "true",
    lockTimeoutMs: parseOptionalPositiveInt(process.env.DB_INIT_LOCK_TIMEOUT_MS),
  });
} catch {
  // initializeDatabase already emitted a sanitized failure log and closed its pool.
  process.exitCode = 1;
}
