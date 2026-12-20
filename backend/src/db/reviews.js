import { pool, withTransaction } from "./pool.js";

export async function createReview({ placeId, userId, rating, body }) {
  const result = await pool.query(
    `INSERT INTO reviews (place_id, user_id, rating, body, source_type, moderation_status)
     SELECT id, $2, $3, $4, 'user_submitted', 'pending'
     FROM places
     WHERE id = $1 AND moderation_status = 'approved'
     RETURNING id, place_id AS "placeId", user_id AS "userId", rating, body,
               source_type AS "sourceType", moderation_status AS "moderationStatus",
               created_at AS "createdAt"`,
    [placeId, userId, rating, body],
  );
  return result.rows[0] ?? null;
}

export async function listApprovedReviews(placeId, limit = 50, offset = 0) {
  const result = await pool.query(
    `SELECT r.id, r.place_id AS "placeId",
            r.user_id AS "userId", u.display_name AS "displayName",
            r.rating, r.body, r.source_type AS "sourceType",
            r.created_at AS "createdAt"
     FROM reviews AS r
     LEFT JOIN users AS u ON u.id = r.user_id
     WHERE r.place_id = $1 AND r.moderation_status = 'approved'
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT $2 OFFSET $3`,
    [placeId, limit, offset],
  );
  return result.rows;
}

export async function listReviewsForModeration(status, limit, offset) {
  const result = await pool.query(
    `SELECT r.id, r.place_id AS "placeId", p.name AS "placeName",
            r.user_id AS "userId", u.display_name AS "displayName",
            r.rating, r.body, r.source_type AS "sourceType",
            r.moderation_status AS "moderationStatus",
            r.created_at AS "createdAt"
     FROM reviews AS r
     JOIN places AS p ON p.id = r.place_id
     LEFT JOIN users AS u ON u.id = r.user_id
     WHERE r.moderation_status = $1
     ORDER BY r.created_at ASC, r.id ASC
     LIMIT $2 OFFSET $3`,
    [status, limit, offset],
  );
  return result.rows;
}

export async function moderateReview(reviewId, status, adminId) {
  return withTransaction(async (client) => {
    const result = await client.query(
      `UPDATE reviews
       SET moderation_status = $2, reviewed_by = $3, reviewed_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING id, place_id AS "placeId", rating, body,
                 moderation_status AS "moderationStatus", reviewed_by AS "reviewedBy",
                 reviewed_at AS "reviewedAt"`,
      [reviewId, status, adminId],
    );
    const review = result.rows[0];
    if (!review) return null;
    await client.query(
      `UPDATE places
       SET rating = (
         SELECT ROUND(AVG(rating)::numeric, 1)
         FROM reviews
         WHERE place_id = $1 AND moderation_status = 'approved'
       ),
       reviews_count = (
         SELECT COUNT(*)::integer
         FROM reviews
         WHERE place_id = $1 AND moderation_status = 'approved'
       ),
       updated_at = NOW()
       WHERE id = $1`,
      [review.placeId],
    );
    return review;
  });
}
