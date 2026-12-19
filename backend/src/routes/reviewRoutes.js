import { Router } from "express";
import { asyncHandler } from "../errors.js";
import * as controller from "../controllers/reviewController.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";

export const placeReviewRouter = Router();
placeReviewRouter.post("/:id/reviews", authenticate, asyncHandler(controller.submit));

const adminReviewRouter = Router();
adminReviewRouter.use(authenticate, requireAdmin);
adminReviewRouter.get("/reviews", asyncHandler(controller.listForModeration));
adminReviewRouter.patch("/reviews/:id/moderate", asyncHandler(controller.moderate));

export { adminReviewRouter };
