import "dotenv/config";

function required(env, name) {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function parseOrigin(raw, sourceName) {
  const trimmed = String(raw).trim();
  if (!trimmed) {
    throw new Error(`${sourceName} must contain a valid http(s) origin.`);
  }
  if (trimmed === "*") {
    throw new Error(`${sourceName} cannot contain wildcard '*' when credentials are enabled.`);
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${sourceName} must contain valid http(s) URLs.`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`${sourceName} must use http or https protocol.`);
  }
  return parsed.origin;
}

export function parseCorsOrigins(env = process.env, nodeEnv = env.NODE_ENV?.trim() || "development", port = 3000) {
  const origins = new Set();
  const configured = (env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (configured.length > 0) {
    for (const origin of configured) {
      origins.add(parseOrigin(origin, "CORS_ORIGINS"));
    }
  } else if (nodeEnv !== "production") {
    for (const devOrigin of [
      "http://localhost:5500",
      "http://127.0.0.1:5500",
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      `http://localhost:${port}`,
      `http://127.0.0.1:${port}`,
    ]) {
      origins.add(devOrigin);
    }
  }

  const renderExternalUrl = env.RENDER_EXTERNAL_URL?.trim();
  if (renderExternalUrl) {
    origins.add(parseOrigin(renderExternalUrl, "RENDER_EXTERNAL_URL"));
  }

  return origins;
}

export function buildConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV?.trim() || "development";
  const jwtSecret = required(env, "JWT_SECRET");
  if (Buffer.byteLength(jwtSecret, "utf8") < 32) {
    throw new Error("JWT_SECRET must be at least 32 bytes long.");
  }

  const sameSite = (env.COOKIE_SAME_SITE || "lax").trim().toLowerCase();
  if (!["strict", "lax", "none"].includes(sameSite)) {
    throw new Error("COOKIE_SAME_SITE must be strict, lax, or none.");
  }

  const cookieSecure = env.COOKIE_SECURE === "true" || nodeEnv === "production";
  if (sameSite === "none" && !cookieSecure) {
    throw new Error("COOKIE_SECURE must be true when COOKIE_SAME_SITE is none.");
  }

  const port = Number.parseInt(env.PORT || "3000", 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  return {
    nodeEnv,
    port,
    databaseUrl: required(env, "DATABASE_URL"),
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN?.trim() || "7d",
    cookieSameSite: sameSite,
    cookieSecure,
    corsOrigins: parseCorsOrigins(env, nodeEnv, port),
    dbSsl: env.DB_SSL === "true",
    googlePlacesEnabled: env.GOOGLE_PLACES_ENABLED?.trim() === "true",
    googlePlacesApiKey: env.GOOGLE_PLACES_API_KEY?.trim() || "",
  };
}

export const config = buildConfig(process.env);
