import { Router } from "express";
import { asyncHandler } from "../errors.js";
import * as controller from "../controllers/authController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.post("/register", asyncHandler(controller.register));
router.post("/login", asyncHandler(controller.login));
router.post("/logout", asyncHandler(controller.logout));
router.get("/me", authenticate, (req, res) => res.json({ user: {
  id: req.user.id,
  displayName: req.user.display_name,
  email: req.user.email,
  role: req.user.role,
} }));

export default router;
