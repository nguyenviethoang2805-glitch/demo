export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

export function redactSensitiveText(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "postgresql://[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[REDACTED_JWT]")
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[REDACTED_GOOGLE_KEY]")
    .replace(/(unigo_token|password|jwt_secret|database_url|authorization|cookie|x-goog-api-key|google_places_api_key)\s*[:=]\s*[^\s;,&"']+/gi, "$1=[REDACTED]")
    .slice(0, 300);
}

export function sanitizeErrorForLog(error) {
  if (!error || typeof error !== "object") {
    return { message: redactSensitiveText(String(error ?? "Unknown error")) };
  }
  const summary = {
    name: typeof error.name === "string" ? error.name : "Error",
  };
  if (typeof error.code === "string" || typeof error.code === "number") {
    summary.code = String(error.code);
  }
  if (Number.isInteger(error.status)) {
    summary.status = error.status;
  }
  if (typeof error.message === "string" && error.message.trim()) {
    summary.message = redactSensitiveText(error.message);
  }
  return summary;
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({ error: "Request body contains invalid JSON." });
  }
  if (error.code === "23505") {
    return res.status(409).json({ error: "A record with the same unique value already exists." });
  }
  if (error.code === "23503" || error.code === "23514") {
    return res.status(400).json({ error: "The submitted data does not satisfy database constraints." });
  }

  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) {
    console.error("Request failed:", sanitizeErrorForLog(error));
  }
  return res.status(status).json({
    error: status >= 500 ? "Internal server error." : error.message,
  });
}
