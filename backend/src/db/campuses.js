import { pool } from "./pool.js";

export async function listCampuses() {
  const result = await pool.query(
    `SELECT id, name, slug, address, latitude, longitude
     FROM campuses
     ORDER BY name, id`,
  );
  return result.rows;
}

export async function findCampusBySlug(slug) {
  const result = await pool.query(
    `SELECT id, name, slug, address, latitude, longitude
     FROM campuses
     WHERE slug = $1
     LIMIT 1`,
    [slug],
  );
  return result.rows[0] || null;
}
