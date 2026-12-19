import { pool } from "./pool.js";

export async function listCampuses() {
  const result = await pool.query(
    `SELECT id, name, slug, address, latitude, longitude
     FROM campuses
     ORDER BY name, id`,
  );
  return result.rows;
}
