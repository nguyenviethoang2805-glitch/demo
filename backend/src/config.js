import "dotenv/config";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const jwtSecret = required("JWT_SECRET");
if (Buffer.byteLength(jwtSecret, "utf8") < 32) {
  throw new Error("JWT_SECRET must be at least 32 bytes long.");
}

const sameSite = process.env.COOKIE_SAME_SITE || "lax";
if (!["strict", "lax", "none"].includes(sameSite)) {
  throw new Error("COOKIE_SAME_SITE must be strict, lax, or none.");
}

const cookieSecure = process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production";
if (sameSite === "none" && !cookieSecure) {
  throw new Error("COOKIE_SECURE must be true when COOKIE_SAME_SITE is none.");
}

const port = Number.parseInt(process.env.PORT || "3000", 10);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

export const config = {
  nodeEnv: process.env.NODE_ENV || "development",
  port,
  databaseUrl: required("DATABASE_URL"),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  cookieSameSite: sameSite,
  cookieSecure,
  corsOrigins: new Set(
    (process.env.CORS_ORIGINS ||
      "http://localhost:5500,http://127.0.0.1:5500,http://localhost:5173,http://127.0.0.1:5173")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  ),
  dbSsl: process.env.DB_SSL === "true",
};
