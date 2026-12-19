import * as reviewsDb from "../db/reviews.js";
import { HttpError } from "../errors.js";
import { optionalText, parseId, parseInteger, requiredText } from "../validation.js";

const moderationStatuses = new Set(["pending", "approved", "rejected"]);

export async function submitReview(placeId, userId, body) {
  const rating = parseInteger(body.rating, "rating", { min: 1, max: 5 });
  const review = await reviewsDb.createReview({
    placeId: parseId(placeId, "placeId"),
    userId,
    rating,
    body: optionalText(body.body, "body", 2000),
  });
  if (!review) throw new HttpError(404, "Approved place was not found.");
  return review;
}

export async function listForModeration(query) {
  const status = query.status ?? "pending";
  if (!moderationStatuses.has(status)) {
    throw new HttpError(400, "status must be pending, approved, or rejected.");
  }
  const limit = parseInteger(query.limit ?? 50, "limit", { min: 1, max: 100 });
  const offset = parseInteger(query.offset ?? 0, "offset", { min: 0, max: 1_000_000 });
  const data = await reviewsDb.listReviewsForModeration(status, limit, offset);
  return { data, pagination: { limit, offset } };
}

export async function moderate(reviewId, body, adminId) {
  const status = requiredText(body.status, "status", 16);
  if (!["approved", "rejected"].includes(status)) {
    throw new HttpError(400, "Moderation status must be approved or rejected.");
  }
  const review = await reviewsDb.moderateReview(parseId(reviewId, "reviewId"), status, adminId);
  if (!review) throw new HttpError(404, "Review was not found.");
  return review;
}
