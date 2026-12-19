import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { HttpError } from "../errors.js";
import * as usersDb from "../db/users.js";

export async function register({ displayName, email, password }) {
  const existing = await usersDb.findUserByEmail(email);
  if (existing) throw new HttpError(409, "An account with this email already exists.");
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await usersDb.createUser({ displayName, email, passwordHash });
  return { user: publicUser(user), token: createToken(user) };
}

export async function login({ email, password }) {
  const user = await usersDb.findUserByEmail(email);
  const validPassword = user?.password_hash
    ? await bcrypt.compare(password, user.password_hash)
    : false;
  if (!validPassword) throw new HttpError(401, "Email or password is incorrect.");
  return {
    user: publicUser(user),
    token: createToken(user),
  };
}

function publicUser(user) {
  return {
    id: user.id,
    displayName: user.display_name,
    email: user.email,
    role: user.role,
  };
}

function createToken(user) {
  return jwt.sign({}, config.jwtSecret, {
    subject: String(user.id),
    expiresIn: config.jwtExpiresIn,
    issuer: "unigo-api",
    audience: "unigo-web",
  });
}
