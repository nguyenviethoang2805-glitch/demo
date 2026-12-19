import { pool } from "./pool.js";

export async function findUserByEmail(email) {
  const result = await pool.query(
    `SELECT id, display_name, email, password_hash, role
     FROM users
     WHERE lower(email) = lower($1)`,
    [email],
  );
  return result.rows[0] ?? null;
}

export async function createUser({ displayName, email, passwordHash }) {
  const result = await pool.query(
    `INSERT INTO users (display_name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, display_name, email, role`,
    [displayName, email, passwordHash],
  );
  return result.rows[0];
}

export async function findPublicUserById(id) {
  const result = await pool.query(
    "SELECT id, display_name, email, role FROM users WHERE id = $1",
    [id],
  );
  return result.rows[0] ?? null;
}
