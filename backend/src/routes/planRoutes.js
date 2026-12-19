import { Router } from "express";
import { asyncHandler } from "../errors.js";
import * as controller from "../controllers/planController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);
router.get("/", asyncHandler(controller.list));
router.post("/", asyncHandler(controller.create));
router.get("/:id", asyncHandler(controller.getById));
router.patch("/:id", asyncHandler(controller.update));

export default router;
