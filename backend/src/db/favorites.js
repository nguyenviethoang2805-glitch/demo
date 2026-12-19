import { pool } from "./pool.js";

export async function getFavorite(userId, placeId) {
  const result = await pool.query(
    `SELECT EXISTS (
       SELECT 1 FROM favorites WHERE user_id = $1 AND place_id = $2
     ) AS "isFavorite"`,
    [userId, placeId],
  );
  return result.rows[0].isFavorite;
}

export async function listUserFavorites(userId) {
  const result = await pool.query(
    `SELECT f.place_id AS "placeId", f.created_at AS "createdAt"
     FROM favorites AS f
     JOIN places AS p ON p.id = f.place_id AND p.moderation_status = 'approved'
     WHERE f.user_id = $1
     ORDER BY f.created_at DESC, f.place_id`,
    [userId],
  );
  return result.rows;
}

export async function setFavorite(userId, placeId, isFavorite) {
  if (isFavorite) {
    await pool.query(
      `INSERT INTO favorites (user_id, place_id)
       SELECT $1, id FROM places
       WHERE id = $2 AND moderation_status = 'approved'
       ON CONFLICT (user_id, place_id) DO NOTHING`,
      [userId, placeId],
    );
    return getFavorite(userId, placeId);
  }
  await pool.query("DELETE FROM favorites WHERE user_id = $1 AND place_id = $2", [userId, placeId]);
  return false;
}

export async function findApprovedPlaceId(placeId) {
  const result = await pool.query(
    "SELECT id FROM places WHERE id = $1 AND moderation_status = 'approved'",
    [placeId],
  );
  return result.rows[0]?.id ?? null;
}
