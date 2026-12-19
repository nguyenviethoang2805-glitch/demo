import { Router } from "express";
import { asyncHandler } from "../errors.js";
import * as controller from "../controllers/campusController.js";

const router = Router();

router.get("/", asyncHandler(controller.list));

export default router;
