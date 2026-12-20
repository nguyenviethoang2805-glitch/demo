import pg from "pg";
import { config } from "../config.js";

const { Pool } = pg;

export function sanitizePgError(error) {
  const code =
    typeof error?.code === "string" && error.code.trim() ? error.code.trim() : "UNKNOWN";
  const rawMessage =
    typeof error?.message === "string" && error.message.trim()
      ? error.message.trim()
      : "Database error";

  let message = rawMessage;
  if (config.databaseUrl) {
    message = message.split(config.databaseUrl).join("[REDACTED_URL]");
    try {
      const parsed = new URL(config.databaseUrl);
      if (parsed.password) {
        message = message.split(parsed.password).join("[REDACTED]");
        const decodedPassword = decodeURIComponent(parsed.password);
        if (decodedPassword && decodedPassword !== parsed.password) {
          message = message.split(decodedPassword).join("[REDACTED]");
        }
      }
    } catch {
      // Ignore unparseable URL while still applying regex redaction below.
    }
  }

  message = message
    .replace(/\b(?:postgres(?:ql)?|https?):\/\/[^\s"'`]+/gi, "[REDACTED_URL]")
    .replace(
      /\b(password|passwd|pwd|secret|token|cookie|authorization|api[_-]?key)\s*[:=]\s*[^\s,;'"`]+/gi,
      "$1=[REDACTED]",
    );

  return { code, message };
}

export const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: config.dbSsl ? { rejectUnauthorized: true } : undefined,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on("error", (error) => {
  const { code, message } = sanitizePgError(error);
  console.error(`[db:pool] Unexpected PostgreSQL pool error (code=${code}): ${message}`);
});

export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
