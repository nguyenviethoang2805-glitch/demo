import * as reviewService from "../services/reviewService.js";

export async function submit(req, res) {
  const review = await reviewService.submitReview(req.params.id, req.user.id, req.body ?? {});
  return res.status(201).json({ data: review });
}

export async function listForModeration(req, res) {
  return res.json(await reviewService.listForModeration(req.query));
}

export async function moderate(req, res) {
  const review = await reviewService.moderate(req.params.id, req.body ?? {}, req.user.id);
  return res.json({ data: review });
}
