import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { createGooglePlacesService, GooglePlacesError } from "../services/googlePlacesService.js";

export function createGooglePlacesRouter({
  service,
  authMiddleware = authenticate,
} = {}) {
  const router = Router();
  const activeService = service ?? createGooglePlacesService();

  router.post("/nearby", authMiddleware, async (req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const result = await activeService.searchNearby({
        userId: req.user?.id,
        body: req.body,
      });
      return res.status(200).json(result);
    } catch (error) {
      if (error instanceof GooglePlacesError) {
        return res.status(error.status).json({
          error: error.message,
          code: error.code,
        });
      }
      return next(error);
    }
  });

  return router;
}

export default createGooglePlacesRouter();
