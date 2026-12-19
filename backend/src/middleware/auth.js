import jwt from "jsonwebtoken";
import { config } from "../config.js";
import * as usersDb from "../db/users.js";
import { HttpError, asyncHandler } from "../errors.js";

export const authenticate = asyncHandler(async (req, res, next) => {
  const authorization = req.get("authorization");
  const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const token = req.cookies.unigo_token || bearer;
  if (!token) throw new HttpError(401, "Authentication is required.");

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, {
      issuer: "unigo-api",
      audience: "unigo-web",
    });
  } catch {
    throw new HttpError(401, "Authentication token is invalid or expired.");
  }
  if (typeof payload !== "object" || typeof payload.sub !== "string") {
    throw new HttpError(401, "Authentication token is invalid.");
  }
  const user = await usersDb.findPublicUserById(payload.sub);
  if (!user) throw new HttpError(401, "The account for this token no longer exists.");
  req.user = user;
  next();
});

export function requireAdmin(req, res, next) {
  if (req.user.role !== "admin") {
    return next(new HttpError(403, "Administrator access is required."));
  }
  return next();
}
