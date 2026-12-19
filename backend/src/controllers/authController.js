import { config } from "../config.js";
import * as authService from "../services/authService.js";
import { HttpError } from "../errors.js";
import { requiredText } from "../validation.js";

const cookieOptions = {
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: config.cookieSameSite,
  path: "/",
};

function setAuthCookie(res, token) {
  res.cookie("unigo_token", token, cookieOptions);
}

export async function register(req, res) {
  const displayName = requiredText(req.body?.displayName, "displayName", 80);
  const email = requiredText(req.body?.email, "email", 254).toLowerCase();
  const password = req.body?.password;
  if (typeof password !== "string" || !password.length || password.length > 72) {
    throw new HttpError(400, "password is required and must be at most 72 characters.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, "email must be a valid email address.");
  }
  const passwordBytes = Buffer.byteLength(password, "utf8");
  if (passwordBytes < 8 || passwordBytes > 72) {
    throw new HttpError(400, "password must contain between 8 and 72 UTF-8 bytes.");
  }

  const result = await authService.register({ displayName, email, password });
  setAuthCookie(res, result.token);
  return res.status(201).json({ user: result.user });
}

export async function login(req, res) {
  const email = requiredText(req.body?.email, "email", 254).toLowerCase();
  const password = req.body?.password;
  if (typeof password !== "string" || !password.length || password.length > 72) {
    throw new HttpError(400, "password is required and must be at most 72 characters.");
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new HttpError(400, "password must contain no more than 72 UTF-8 bytes.");
  }
  const result = await authService.login({ email, password });
  setAuthCookie(res, result.token);
  return res.json({ user: result.user });
}

export function logout(req, res) {
  res.clearCookie("unigo_token", cookieOptions);
  return res.status(204).end();
}
