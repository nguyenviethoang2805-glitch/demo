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
  if (status >= 500) console.error("Request failed:", error);
  return res.status(status).json({
    error: status >= 500 ? "Internal server error." : error.message,
  });
}
