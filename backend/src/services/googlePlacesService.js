import crypto from "node:crypto";
import { config as defaultConfig } from "../config.js";
import * as campusesDb from "../db/campuses.js";

export const GOOGLE_PLACES_NEARBY_ENDPOINT = "https://places.googleapis.com/v1/places:searchNearby";
export const GOOGLE_PLACES_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.businessStatus",
  "places.currentOpeningHours.openNow",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri",
  "places.attributions",
].join(",");

export const GOOGLE_PLACES_CATEGORY_TYPES = Object.freeze({
  food: Object.freeze(["restaurant"]),
  cafe: Object.freeze(["cafe", "coffee_shop"]),
  snack: Object.freeze(["bakery", "ice_cream_shop"]),
});

export const DEFAULT_RADIUS_M = 1500;
export const MIN_RADIUS_M = 300;
export const MAX_RADIUS_M = 3000;
export const MAX_RESULT_COUNT = 15;
export const DEFAULT_TIMEOUT_MS = 5000;
export const DEFAULT_USER_LIMIT_PER_MINUTE = 5;
export const DEFAULT_DAILY_PROCESS_LIMIT = 80;

const ALLOWED_GOOGLE_MAPS_HOSTS = new Set([
  "maps.google.com",
  "www.google.com",
  "google.com",
  "maps.app.goo.gl",
  "goo.gl",
]);

export class GooglePlacesError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "GooglePlacesError";
    this.status = status;
    this.code = code;
  }
}

export function validateGoogleMapsUri(rawUri) {
  if (typeof rawUri !== "string") return null;
  const trimmed = rawUri.trim();
  if (!trimmed) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const host = parsed.hostname.toLowerCase();
  if (ALLOWED_GOOGLE_MAPS_HOSTS.has(host)) return parsed.toString();
  if (/^maps\.google\.[a-z.]{2,}$/i.test(host)) return parsed.toString();
  if (/^(?:www\.)?google\.[a-z.]{2,}$/i.test(host) && parsed.pathname.startsWith("/maps")) {
    return parsed.toString();
  }
  return null;
}

export function validateExternalHttpsUri(rawUri) {
  if (typeof rawUri !== "string") return null;
  const trimmed = rawUri.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function parseValidatedCoordinates(campus) {
  const rawLat = campus?.latitude;
  const rawLng = campus?.longitude;
  if (
    rawLat === null ||
    rawLat === undefined ||
    rawLng === null ||
    rawLng === undefined ||
    (typeof rawLat === "string" && rawLat.trim() === "") ||
    (typeof rawLng === "string" && rawLng.trim() === "")
  ) {
    return null;
  }
  const latitude = Number(rawLat);
  const longitude = Number(rawLng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

export function validateNearbyInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new GooglePlacesError(400, "GOOGLE_PLACES_INVALID_INPUT", "Yêu cầu tìm kiếm không hợp lệ.");
  }

  const campusSlug = typeof body.campusSlug === "string" ? body.campusSlug.trim() : "";
  if (!campusSlug || campusSlug.length > 100 || !/^[a-z0-9-]+$/i.test(campusSlug)) {
    throw new GooglePlacesError(400, "GOOGLE_PLACES_INVALID_CAMPUS", "Mã trường (campusSlug) không hợp lệ.");
  }

  const category = typeof body.category === "string" ? body.category.trim().toLowerCase() : "";
  const includedTypes = GOOGLE_PLACES_CATEGORY_TYPES[category];
  if (!includedTypes) {
    throw new GooglePlacesError(
      400,
      "GOOGLE_PLACES_INVALID_CATEGORY",
      "Danh mục tìm kiếm Google Maps chỉ hỗ trợ food, cafe hoặc snack.",
    );
  }

  let radiusM = DEFAULT_RADIUS_M;
  if (body.radiusM !== undefined) {
    if (typeof body.radiusM !== "number" || !Number.isInteger(body.radiusM)) {
      throw new GooglePlacesError(
        400,
        "GOOGLE_PLACES_INVALID_RADIUS",
        `Bán kính phải là số nguyên từ ${MIN_RADIUS_M} đến ${MAX_RADIUS_M} mét.`,
      );
    }
    if (body.radiusM < MIN_RADIUS_M || body.radiusM > MAX_RADIUS_M) {
      throw new GooglePlacesError(
        400,
        "GOOGLE_PLACES_INVALID_RADIUS",
        `Bán kính phải nằm trong khoảng ${MIN_RADIUS_M} đến ${MAX_RADIUS_M} mét.`,
      );
    }
    radiusM = body.radiusM;
  }

  return { campusSlug, category, includedTypes: [...includedTypes], radiusM };
}

export function normalizeGooglePlacesPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new GooglePlacesError(
      502,
      "GOOGLE_PLACES_INVALID_RESPONSE",
      "Dữ liệu trả về từ Google Places không đúng định dạng.",
    );
  }

  if (payload.places === undefined) {
    return [];
  }
  if (!Array.isArray(payload.places)) {
    throw new GooglePlacesError(
      502,
      "GOOGLE_PLACES_INVALID_RESPONSE",
      "Danh sách địa điểm từ Google Places không hợp lệ.",
    );
  }

  const normalized = [];
  for (const item of payload.places) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const googlePlaceId = typeof item.id === "string" ? item.id.trim() : "";
    const name = typeof item.displayName?.text === "string" ? item.displayName.text.trim() : "";
    const businessStatus = typeof item.businessStatus === "string" ? item.businessStatus.trim() : "";

    if (!googlePlaceId || !name || businessStatus !== "OPERATIONAL") {
      continue;
    }

    const address =
      typeof item.formattedAddress === "string" && item.formattedAddress.trim()
        ? item.formattedAddress.trim()
        : null;
    const openNow =
      typeof item.currentOpeningHours?.openNow === "boolean"
        ? item.currentOpeningHours.openNow
        : null;
    const rating =
      typeof item.rating === "number" && Number.isFinite(item.rating) && item.rating >= 0 && item.rating <= 5
        ? Number(item.rating.toFixed(1))
        : null;
    const userRatingCount =
      typeof item.userRatingCount === "number" &&
      Number.isInteger(item.userRatingCount) &&
      item.userRatingCount >= 0
        ? item.userRatingCount
        : null;
    const googleMapsUri = validateGoogleMapsUri(item.googleMapsUri);

    const attributions = Array.isArray(item.attributions)
      ? item.attributions
          .filter((entry) => entry && typeof entry === "object" && typeof entry.provider === "string" && entry.provider.trim())
          .map((entry) => ({
            provider: entry.provider.trim(),
            providerUri: validateExternalHttpsUri(entry.providerUri),
          }))
      : [];

    normalized.push({
      googlePlaceId,
      name,
      address,
      businessStatus: "OPERATIONAL",
      openNow,
      rating,
      userRatingCount,
      googleMapsUri,
      attributions,
    });
  }

  return normalized;
}

export function createGooglePlacesService({
  appConfig = defaultConfig,
  fetchImpl = globalThis.fetch,
  findCampusBySlug = campusesDb.findCampusBySlug,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  userLimitPerMinute = DEFAULT_USER_LIMIT_PER_MINUTE,
  dailyProcessLimit = DEFAULT_DAILY_PROCESS_LIMIT,
  now = () => Date.now(),
  logger = console,
} = {}) {
  const userRequestTimestamps = new Map();
  const inFlightRequests = new Map();
  let dailyCounter = { dayKey: "", count: 0 };

  function utcDayKey(ms) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  function checkAndConsumeQuotas(userId) {
    const currentMs = now();
    const minuteCutoff = currentMs - 60_000;
    const userKey = String(userId);
    const recent = (userRequestTimestamps.get(userKey) || []).filter((ts) => ts > minuteCutoff);
    if (recent.length >= userLimitPerMinute) {
      userRequestTimestamps.set(userKey, recent);
      throw new GooglePlacesError(
        429,
        "GOOGLE_PLACES_USER_RATE_LIMITED",
        "Bạn đang tìm kiếm quá nhanh. Vui lòng chờ một phút rồi thử lại.",
      );
    }

    const today = utcDayKey(currentMs);
    if (dailyCounter.dayKey !== today) {
      dailyCounter = { dayKey: today, count: 0 };
    }
    if (dailyCounter.count >= dailyProcessLimit) {
      throw new GooglePlacesError(
        429,
        "GOOGLE_PLACES_DAILY_QUOTA_REACHED",
        "Hạn mức tìm kiếm Google Maps trong ngày của bản demo đã đạt giới hạn.",
      );
    }

    recent.push(currentMs);
    userRequestTimestamps.set(userKey, recent);
    dailyCounter.count += 1;
  }

  function logSafeEvent({ requestId, code, status, durationMs, resultCount }) {
    logger.info?.(
      `[google-places] requestId=${requestId} code=${code} status=${status} durationMs=${durationMs} results=${resultCount}`,
    );
  }

  async function searchNearby({ userId, body }) {
    const requestId = crypto.randomUUID().slice(0, 8);
    const startedAt = now();

    const enabled = appConfig.googlePlacesEnabled === true;
    const apiKey = typeof appConfig.googlePlacesApiKey === "string" ? appConfig.googlePlacesApiKey.trim() : "";

    if (!enabled) {
      logSafeEvent({ requestId, code: "GOOGLE_PLACES_DISABLED", status: 503, durationMs: now() - startedAt, resultCount: 0 });
      throw new GooglePlacesError(
        503,
        "GOOGLE_PLACES_DISABLED",
        "Tính năng tìm kiếm Google Maps hiện đang tắt trên máy chủ.",
      );
    }
    if (!apiKey) {
      logSafeEvent({ requestId, code: "GOOGLE_PLACES_MISSING_KEY", status: 503, durationMs: now() - startedAt, resultCount: 0 });
      throw new GooglePlacesError(
        503,
        "GOOGLE_PLACES_MISSING_KEY",
        "Máy chủ chưa cấu hình khóa Google Maps Demo Key.",
      );
    }

    const validated = validateNearbyInput(body);
    const campus = await findCampusBySlug(validated.campusSlug);
    if (!campus) {
      logSafeEvent({ requestId, code: "GOOGLE_PLACES_CAMPUS_NOT_FOUND", status: 422, durationMs: now() - startedAt, resultCount: 0 });
      throw new GooglePlacesError(
        422,
        "GOOGLE_PLACES_CAMPUS_NOT_FOUND",
        "Không tìm thấy trường đại học được chọn trong hệ thống.",
      );
    }

    const coords = parseValidatedCoordinates(campus);
    if (!coords) {
      logSafeEvent({ requestId, code: "GOOGLE_PLACES_INVALID_COORDINATES", status: 422, durationMs: now() - startedAt, resultCount: 0 });
      throw new GooglePlacesError(
        422,
        "GOOGLE_PLACES_INVALID_COORDINATES",
        "Trường đại học này chưa có tọa độ hợp lệ để tìm kiếm trên Google Maps.",
      );
    }

    const inFlightKey = `${String(userId)}:${validated.campusSlug}:${validated.category}:${validated.radiusM}`;
    const existingPromise = inFlightRequests.get(inFlightKey);
    if (existingPromise) {
      return existingPromise;
    }

    try {
      checkAndConsumeQuotas(userId);
    } catch (quotaError) {
      logSafeEvent({
        requestId,
        code: quotaError.code || "GOOGLE_PLACES_RATE_LIMITED",
        status: quotaError.status || 429,
        durationMs: now() - startedAt,
        resultCount: 0,
      });
      throw quotaError;
    }

    const runPromise = (async () => {
      if (typeof fetchImpl !== "function") {
        throw new GooglePlacesError(
          502,
          "GOOGLE_PLACES_NETWORK_ERROR",
          "Máy chủ không hỗ trợ kết nối mạng tới Google Places.",
        );
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const requestPayload = {
        includedTypes: validated.includedTypes,
        maxResultCount: MAX_RESULT_COUNT,
        languageCode: "vi",
        regionCode: "VN",
        rankPreference: "DISTANCE",
        locationRestriction: {
          circle: {
            center: {
              latitude: coords.latitude,
              longitude: coords.longitude,
            },
            radius: validated.radiusM,
          },
        },
      };

      let response;
      try {
        response = await fetchImpl(GOOGLE_PLACES_NEARBY_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": GOOGLE_PLACES_FIELD_MASK,
          },
          body: JSON.stringify(requestPayload),
          signal: controller.signal,
        });
      } catch (error) {
        const isTimeout = error?.name === "AbortError";
        const status = isTimeout ? 504 : 502;
        const code = isTimeout ? "GOOGLE_PLACES_TIMEOUT" : "GOOGLE_PLACES_NETWORK_ERROR";
        const message = isTimeout
          ? "Yêu cầu tới Google Maps quá thời gian chờ. Vui lòng thử lại sau."
          : "Không thể kết nối tới dịch vụ Google Maps lúc này.";
        logSafeEvent({ requestId, code, status, durationMs: now() - startedAt, resultCount: 0 });
        throw new GooglePlacesError(status, code, message);
      } finally {
        clearTimeout(timer);
      }

      if (response.status === 401 || response.status === 403) {
        logSafeEvent({ requestId, code: "GOOGLE_PLACES_AUTH_FAILED", status: 503, durationMs: now() - startedAt, resultCount: 0 });
        throw new GooglePlacesError(
          503,
          "GOOGLE_PLACES_AUTH_FAILED",
          "Google Maps tạm thời từ chối khóa demo hiện tại. Phiên đăng nhập UniGo của bạn vẫn được giữ nguyên.",
        );
      }
      if (response.status === 429) {
        logSafeEvent({ requestId, code: "GOOGLE_PLACES_UPSTREAM_QUOTA_EXCEEDED", status: 429, durationMs: now() - startedAt, resultCount: 0 });
        throw new GooglePlacesError(
          429,
          "GOOGLE_PLACES_UPSTREAM_QUOTA_EXCEEDED",
          "Hạn mức Google Maps Demo Key hôm nay đã hết. Vui lòng thử lại vào ngày mai.",
        );
      }
      if (!response.ok) {
        logSafeEvent({ requestId, code: "GOOGLE_PLACES_UPSTREAM_ERROR", status: 502, durationMs: now() - startedAt, resultCount: 0 });
        throw new GooglePlacesError(
          502,
          "GOOGLE_PLACES_UPSTREAM_ERROR",
          "Dịch vụ Google Maps trả về lỗi tạm thời. Danh sách UniGo vẫn hoạt động bình thường.",
        );
      }

      let rawPayload;
      try {
        rawPayload = await response.json();
      } catch {
        logSafeEvent({ requestId, code: "GOOGLE_PLACES_INVALID_RESPONSE", status: 502, durationMs: now() - startedAt, resultCount: 0 });
        throw new GooglePlacesError(
          502,
          "GOOGLE_PLACES_INVALID_RESPONSE",
          "Phản hồi từ Google Maps không đúng định dạng JSON.",
        );
      }

      const data = normalizeGooglePlacesPayload(rawPayload);
      const fetchedAt = new Date(now()).toISOString();
      logSafeEvent({ requestId, code: "OK", status: 200, durationMs: now() - startedAt, resultCount: data.length });

      return {
        source: "google_places",
        fetchedAt,
        campus: {
          slug: campus.slug,
          name: campus.name,
        },
        category: validated.category,
        radiusM: validated.radiusM,
        data,
      };
    })();

    inFlightRequests.set(inFlightKey, runPromise);
    try {
      return await runPromise;
    } finally {
      inFlightRequests.delete(inFlightKey);
    }
  }

  return {
    searchNearby,
  };
}
