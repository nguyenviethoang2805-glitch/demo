import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { config } from "./config.js";
import { pool } from "./db/pool.js";
import { errorHandler, HttpError, sanitizeErrorForLog } from "./errors.js";
import authRoutes from "./routes/authRoutes.js";
import placeRoutes from "./routes/placeRoutes.js";
import favoriteRoutes from "./routes/favoriteRoutes.js";
import planRoutes from "./routes/planRoutes.js";
import comboRoutes from "./routes/comboRoutes.js";
import { adminReviewRouter, placeReviewRouter } from "./routes/reviewRoutes.js";
import campusRoutes from "./routes/campusRoutes.js";
import { createGooglePlacesRouter } from "./routes/googlePlacesRoutes.js";
import { createGooglePlacesService } from "./services/googlePlacesService.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const STATIC_ALLOWLIST = new Map([
  ["/", { file: path.join(REPO_ROOT, "index.html"), contentType: "text/html; charset=utf-8" }],
  ["/index.html", { file: path.join(REPO_ROOT, "index.html"), contentType: "text/html; charset=utf-8" }],
  ["/styles.css", { file: path.join(REPO_ROOT, "styles.css"), contentType: "text/css; charset=utf-8" }],
  ["/apiClient.js", { file: path.join(REPO_ROOT, "apiClient.js"), contentType: "text/javascript; charset=utf-8" }],
  ["/app.js", { file: path.join(REPO_ROOT, "app.js"), contentType: "text/javascript; charset=utf-8" }],
]);

export const REQUIRED_READINESS_SCHEMA = Object.freeze({
  users: ["id", "email", "password_hash", "role"],
  campuses: ["id", "slug"],
  places: ["id", "photo_url", "source_url"],
  favorites: ["user_id", "place_id"],
  trip_plans: ["id", "user_id", "campus_id"],
  trip_plan_items: ["id", "trip_plan_id", "place_id"],
  reviews: ["id", "place_id", "moderation_status"],
});

const REQUIRED_READINESS_TABLES = Object.keys(REQUIRED_READINESS_SCHEMA);

export async function checkReadiness({ queryPool = pool, timeoutMs = 3000 } = {}) {
  let timerId;
  const queryPromise = queryPool.query(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = ANY($1::text[])`,
    [REQUIRED_READINESS_TABLES],
  );
  queryPromise.catch(() => {});

  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      const timeoutError = new Error("Readiness check timed out.");
      timeoutError.code = "READINESS_TIMEOUT";
      reject(timeoutError);
    }, timeoutMs);
    timerId.unref?.();
  });

  try {
    const result = await Promise.race([queryPromise, timeoutPromise]);
    const columnsByTable = new Map();
    for (const row of result.rows) {
      if (!columnsByTable.has(row.table_name)) {
        columnsByTable.set(row.table_name, new Set());
      }
      columnsByTable.get(row.table_name).add(row.column_name);
    }

    for (const [tableName, requiredColumns] of Object.entries(REQUIRED_READINESS_SCHEMA)) {
      const existingColumns = columnsByTable.get(tableName);
      if (!existingColumns) {
        return { ready: false, reason: `Missing required table: ${tableName}` };
      }
      for (const columnName of requiredColumns) {
        if (!existingColumns.has(columnName)) {
          return { ready: false, reason: `Missing required column: ${tableName}.${columnName}` };
        }
      }
    }

    return { ready: true };
  } catch (error) {
    return { ready: false, error: sanitizeErrorForLog(error) };
  } finally {
    clearTimeout(timerId);
  }
}

export function createApp({
  appConfig = config,
  queryPool = pool,
  readinessTimeoutMs = 3000,
  googlePlacesService,
  googlePlacesAuthMiddleware,
} = {}) {
  const instance = express();

  instance.disable("x-powered-by");
  instance.set("trust proxy", 1);
  instance.locals.config = appConfig;

  instance.use(cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (origin !== "*" && appConfig.corsOrigins.has(origin)) return callback(null, true);
      return callback(new HttpError(403, "Origin is not allowed by UniGo CORS policy."));
    },
  }));
  instance.use(express.json({ limit: "1mb" }));
  instance.use(cookieParser());

  instance.get("/api/health", (req, res) => res.json({ status: "ok" }));
  instance.get("/api/ready", async (req, res) => {
    const status = await checkReadiness({ queryPool, timeoutMs: readinessTimeoutMs });
    if (status.ready) {
      return res.status(200).json({ status: "ready" });
    }
    console.error("Readiness check failed:", status.error ?? { reason: status.reason });
    return res.status(503).json({
      status: "not_ready",
      error: "Service is not ready.",
    });
  });

  instance.use("/api/campuses", campusRoutes);
  instance.use("/api/auth", authRoutes);
  instance.use("/api/places", placeReviewRouter);
  instance.use("/api/places", placeRoutes);
  instance.use("/api/combo", comboRoutes);
  instance.use("/api/favorites", favoriteRoutes);
  instance.use("/api/plans", planRoutes);
  instance.use("/api/admin", adminReviewRouter);
  instance.use(
    "/api/google-places",
    createGooglePlacesRouter({
      service: googlePlacesService ?? createGooglePlacesService({ appConfig }),
      authMiddleware: googlePlacesAuthMiddleware,
    }),
  );

  instance.use("/api", (req, res) => res.status(404).json({ error: "Endpoint was not found." }));

  for (const [routePath, asset] of STATIC_ALLOWLIST.entries()) {
    instance.get(routePath, (req, res, next) => {
      res.setHeader("Content-Type", asset.contentType);
      res.sendFile(asset.file, { dotfiles: "deny" }, (error) => {
        if (error) next(error);
      });
    });
  }

  instance.use((req, res) => res.status(404).type("text/plain; charset=utf-8").send("Not found."));
  instance.use(errorHandler);

  return instance;
}

export const app = createApp();
