import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { config } from "./config.js";
import { errorHandler, HttpError } from "./errors.js";
import authRoutes from "./routes/authRoutes.js";
import placeRoutes from "./routes/placeRoutes.js";
import favoriteRoutes from "./routes/favoriteRoutes.js";
import planRoutes from "./routes/planRoutes.js";
import comboRoutes from "./routes/comboRoutes.js";
import { adminReviewRouter, placeReviewRouter } from "./routes/reviewRoutes.js";
import campusRoutes from "./routes/campusRoutes.js";

export const app = express();

app.disable("x-powered-by");
app.use(cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin || config.corsOrigins.has(origin)) return callback(null, true);
    return callback(new HttpError(403, "Origin is not allowed by UniGo CORS policy."));
  },
}));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/campuses", campusRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/places", placeReviewRouter);
app.use("/api/places", placeRoutes);
app.use("/api/combo", comboRoutes);
app.use("/api/favorites", favoriteRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/admin", adminReviewRouter);

app.use((req, res) => res.status(404).json({ error: "Endpoint was not found." }));
app.use(errorHandler);
