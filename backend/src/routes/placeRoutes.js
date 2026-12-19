import { Router } from "express";
import { asyncHandler } from "../errors.js";
import * as controller from "../controllers/placeController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.get("/", asyncHandler(controller.list));
router.post("/submissions", authenticate, asyncHandler(controller.submit));
router.get("/:id", asyncHandler(controller.getById));

export default router;
