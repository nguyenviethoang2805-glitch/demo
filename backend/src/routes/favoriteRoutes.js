import { Router } from "express";
import { asyncHandler } from "../errors.js";
import * as controller from "../controllers/favoriteController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);
router.get("/", asyncHandler(controller.list));
router.get("/:placeId", asyncHandler(controller.get));
router.put("/:placeId", asyncHandler(controller.set));

export default router;
