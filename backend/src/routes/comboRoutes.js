import { Router } from "express";
import { asyncHandler } from "../errors.js";
import * as controller from "../controllers/comboController.js";

const router = Router();

router.get("/", asyncHandler(controller.suggest));

export default router;
