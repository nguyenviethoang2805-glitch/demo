(function attachUniGoApiClient(root) {
  const APPROVED_PLACES_CACHE_KEY = "unigo_approved_places_cache_v2";
  const LEGACY_CACHE_KEYS = ["unigo_nominatim_cache_v1"];
  const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const categoryNames = {
    food: "Ăn uống",
    cafe: "Cà phê",
    snack: "Ăn vặt",
    recreation: "Vui chơi",
    entertainment: "Giải trí",
  };

  const SPLIT_PORT_LOCAL_DEV_PORTS = new Set(["5500", "5173"]);

  function isLocalDevHostname(hostname) {
    return hostname === "localhost" || hostname === "127.0.0.1";
  }

  function isSplitPortLocalDev(loc) {
    if (!loc) return false;
    if (loc.protocol === "file:") return true;
    if (loc.protocol === "https:") return false;
    const hostname = typeof loc.hostname === "string" ? loc.hostname : "";
    if (!isLocalDevHostname(hostname)) return false;
    const port = loc.port === undefined || loc.port === null ? "" : String(loc.port);
    return SPLIT_PORT_LOCAL_DEV_PORTS.has(port);
  }

  function defaultBaseUrl() {
    const loc = root.location;
    if (isSplitPortLocalDev(loc)) {
      const host = loc.hostname === "127.0.0.1" ? "127.0.0.1" : "localhost";
      return `http://${host}:3000/api`;
    }
    return "/api";
  }

  function normalizeBaseUrl(rawUrl) {
    const trimmed = String(rawUrl || "").trim();
    const normalized = trimmed.replace(/\/+$/, "");
    return normalized || "/api";
  }

  function parseNullableNumber(value) {
    if (value === null || value === undefined || value === "") return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  function parseNullableInteger(value) {
    const num = parseNullableNumber(value);
    return num === null ? null : Math.trunc(num);
  }

  function parseNullableText(value) {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : null;
  }

  function isApprovedPlace(place) {
    if (!place || typeof place !== "object") return false;
    const status = parseNullableText(place.moderationStatus ?? place.moderation_status);
    return status === null || status === "approved";
  }

  function clearLegacyCaches() {
    try {
      const storage = root.localStorage;
      if (!storage || typeof storage.removeItem !== "function") return;
      for (const legacyKey of LEGACY_CACHE_KEYS) {
        storage.removeItem(legacyKey);
      }
    } catch {
      // Ignore storage access errors (e.g. private browsing restrictions).
    }
  }

  class UniGoApiClient {
    constructor({ baseUrl, fetchImpl = root.fetch?.bind(root) } = {}) {
      const configuredBase =
        typeof root.UNIGO_API_BASE === "string" && root.UNIGO_API_BASE.trim()
          ? root.UNIGO_API_BASE.trim()
          : undefined;
      this.baseUrl = normalizeBaseUrl(baseUrl ?? configuredBase ?? defaultBaseUrl());
      this.fetchImpl = fetchImpl;
      this.user = null;
      this.planId = null;
      this.lastPlaceLoadSource = "idle";
      this.lastPlaceLoadSavedAt = null;
      this.authListeners = new Set();
      this.memoryCache = new Map();
      clearLegacyCaches();
    }

    get isAuthenticated() {
      return this.user !== null;
    }

    async request(path, { method = "GET", body, signal } = {}) {
      if (!this.fetchImpl) throw new Error("Trình duyệt không hỗ trợ kết nối mạng (Fetch API).");
      let response;
      try {
        response = await this.fetchImpl(`${this.baseUrl}${path}`, {
          method,
          credentials: "include",
          headers: body === undefined
            ? { Accept: "application/json" }
            : {
                Accept: "application/json",
                "Content-Type": "application/json",
              },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal,
        });
      } catch (error) {
        const connectionError = new Error(
          "Không thể kết nối đến máy chủ UniGo lúc này. Vui lòng kiểm tra kết nối mạng và bấm Thử lại.",
          { cause: error },
        );
        connectionError.name = "ApiConnectionError";
        connectionError.backendUnavailable = true;
        throw connectionError;
      }

      if (response.status === 401 && this.user) {
        this.setUser(null);
      }

      const readBodyAsJson = async () => {
        if (typeof response.text === "function") {
          const raw = await response.text();
          if (!raw || !raw.trim()) return { parsed: null, isJson: false };
          try {
            return { parsed: JSON.parse(raw), isJson: true };
          } catch {
            return { parsed: null, isJson: false };
          }
        }
        try {
          return { parsed: await response.json(), isJson: true };
        } catch {
          return { parsed: null, isJson: false };
        }
      };

      if (!response.ok) {
        const { parsed, isJson } = await readBodyAsJson();
        let message = `Yêu cầu tới UniGo thất bại (${response.status}).`;
        if (isJson && parsed && typeof parsed.error === "string" && parsed.error.trim()) {
          message = parsed.error;
        } else if (!isJson && (response.status === 404 || response.status === 405)) {
          message =
            `Không tìm thấy máy chủ API tại địa chỉ này (${response.status}). ` +
            "Nếu đang mở bản Static Site, hãy truy cập trực tiếp dịch vụ Web API hoặc cấu hình UNIGO_API_BASE.";
        }
        const error = new Error(message);
        error.status = response.status;
        error.backendUnavailable =
          response.status >= 500 || (!isJson && (response.status === 404 || response.status === 405));
        throw error;
      }
      if (response.status === 204) return null;
      const { parsed, isJson } = await readBodyAsJson();
      if (!isJson || parsed === null) {
        const error = new Error(
          "Máy chủ API không phản hồi dữ liệu hợp lệ. Vui lòng truy cập đúng địa chỉ dịch vụ Web API hoặc bấm Thử lại.",
        );
        error.name = "ApiInvalidResponseError";
        error.status = response.status;
        error.backendUnavailable = true;
        throw error;
      }
      return parsed;
    }

    setUser(user) {
      this.user = user;
      for (const listener of this.authListeners) listener(user);
    }

    onAuthChange(listener) {
      this.authListeners.add(listener);
      return () => this.authListeners.delete(listener);
    }

    async initializeAuth() {
      try {
        const response = await this.request("/auth/me");
        this.setUser(response.user);
        return this.user;
      } catch (error) {
        this.setUser(null);
        if (!error.backendUnavailable && error.status !== 401) throw error;
        return null;
      }
    }

    async register({ displayName, email, password }) {
      const response = await this.request("/auth/register", {
        method: "POST",
        body: { displayName, email, password },
      });
      this.setUser(response.user);
      return response.user;
    }

    async login({ email, password }) {
      const response = await this.request("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      this.setUser(response.user);
      return response.user;
    }

    async logout() {
      await this.request("/auth/logout", { method: "POST" });
      this.planId = null;
      this.setUser(null);
    }

    async loadPlaces(filters = {}) {
      const cacheKey = this.approvedPlacesCacheKey(filters);
      try {
        const response = await this.request(`/places${this.toQuery(filters)}`);
        const places = (response.data || [])
          .filter(isApprovedPlace)
          .map((place) => ({ ...this.normalizePlace(place), _source: "api" }));
        const savedAt = Date.now();
        this.setApprovedPlacesCache(cacheKey, places, savedAt);
        this.lastPlaceLoadSource = "api";
        this.lastPlaceLoadSavedAt = savedAt;
        return {
          places,
          source: "api",
          savedAt,
          error: null,
        };
      } catch (error) {
        if (!error.backendUnavailable) throw error;
        const cached = this.getApprovedPlacesCache(cacheKey);
        if (cached) {
          this.lastPlaceLoadSource = "cache";
          this.lastPlaceLoadSavedAt = cached.savedAt;
          return {
            places: cached.places
              .filter(isApprovedPlace)
              .map((place) => ({ ...this.normalizePlace(place), _source: "api" })),
            source: "cache",
            savedAt: cached.savedAt,
            error,
          };
        }
        this.lastPlaceLoadSource = "error";
        this.lastPlaceLoadSavedAt = null;
        throw error;
      }
    }

    async getCombos({ campusId, people, budgetPerPerson }) {
      const query = this.toQuery({ campusId, people, budgetPerPerson });
      const response = await this.request(`/combo${query}`);
      return {
        ...response,
        data: (response.data || []).map((combo) => ({
          ...combo,
          places: (combo.places || [])
            .filter(isApprovedPlace)
            .map((place) => ({ ...this.normalizePlace(place), _source: "api" })),
        })),
      };
    }

    async getPlace(placeId) {
      const response = await this.request(`/places/${encodeURIComponent(placeId)}`);
      const place = response.data;
      const menu = (place.menuItems || []).map((item) => {
        const itemPrice = parseNullableNumber(item.price);
        return [
          item.name,
          itemPrice === null
            ? "Chưa cập nhật"
            : `${new Intl.NumberFormat("vi-VN").format(itemPrice)}đ`,
        ];
      });
      return { ...this.normalizePlace({ ...place, menu }), _source: "api" };
    }

    async listCampuses() {
      const response = await this.request("/campuses");
      return response.data || [];
    }

    async listFavorites() {
      const response = await this.request("/favorites");
      return response.data || [];
    }

    async getFavorite(placeId) {
      return this.request(`/favorites/${encodeURIComponent(placeId)}`);
    }

    async setFavorite(placeId, isFavorite) {
      return this.request(`/favorites/${encodeURIComponent(placeId)}`, {
        method: "PUT",
        body: { isFavorite },
      });
    }

    async listPlans() {
      return this.request("/plans");
    }

    async createPlan(plan) {
      return this.request("/plans", { method: "POST", body: plan });
    }

    async updatePlan(planId, changes) {
      return this.request(`/plans/${encodeURIComponent(planId)}`, {
        method: "PATCH",
        body: changes,
      });
    }

    getGuestState(storageKey) {
      try {
        const serialized = root.localStorage?.getItem(storageKey);
        const value = serialized ? JSON.parse(serialized) : {};
        return value && typeof value === "object" && !Array.isArray(value) ? value : {};
      } catch {
        return {};
      }
    }

    saveGuestState(storageKey, state) {
      if (this.isAuthenticated) return false;
      try {
        root.localStorage?.setItem(storageKey, JSON.stringify(state));
        return true;
      } catch {
        return false;
      }
    }

    toQuery(values) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(values)) {
        if (value !== undefined && value !== null && value !== "" && value !== "all") {
          params.set(key, String(value));
        }
      }
      const query = params.toString();
      return query ? `?${query}` : "";
    }

    normalizePlace(place) {
      const category = categoryNames[place.category] || place.category || "Ăn uống";
      const tags = Array.isArray(place.tags) ? place.tags : [];
      const price = parseNullableNumber(place.avgPrice ?? place.price);
      const distance = parseNullableNumber(place.distanceKm ?? place.distance);
      const rating = parseNullableNumber(place.rating);
      const reviewsCount = parseNullableInteger(place.reviewsCount ?? place.reviews);
      const rawOpen = place.isOpen !== undefined ? place.isOpen : place.open;
      const open = typeof rawOpen === "boolean" ? rawOpen : null;
      const hours = parseNullableText(place.openingHours ?? place.hours);
      const address = parseNullableText(place.address);
      const photoUrl = parseNullableText(place.photoUrl ?? place.photo);
      const lat = parseNullableNumber(place.latitude ?? place.lat);
      const lng = parseNullableNumber(place.longitude ?? place.lng);
      const sourceType = parseNullableText(place.sourceType ?? place.source_type);
      const moderationStatus = parseNullableText(place.moderationStatus ?? place.moderation_status);
      const numericId = Number(place.id);
      const id = Number.isSafeInteger(numericId) && numericId > 0 ? String(numericId) : String(place.id);
      const campusId = place.campusId !== undefined && place.campusId !== null ? String(place.campusId) : null;

      return {
        ...place,
        id,
        campusId,
        category,
        tags,
        subcategories: Array.isArray(place.subcategories) ? place.subcategories : tags,
        price,
        avgPrice: price,
        distance,
        distanceKm: distance,
        rating,
        reviews: reviewsCount,
        reviewsCount,
        open,
        isOpen: open,
        hours,
        openingHours: hours,
        address,
        photoUrl,
        photo: photoUrl,
        menu: Array.isArray(place.menu) ? place.menu : [],
        lat,
        lng,
        latitude: lat,
        longitude: lng,
        sourceType,
        moderationStatus,
      };
    }

    approvedPlacesCacheKey(filters) {
      return [
        filters.campusId ?? "none",
        filters.category || "all",
        filters.subcategory || "",
        filters.maxDistance ?? "all",
        filters.budgetRange || "",
        (filters.q || "").trim().toLocaleLowerCase("vi"),
        filters.sort || "nearest",
      ].join(":");
    }

    getApprovedPlacesCache(key) {
      const now = Date.now();
      const memory = this.memoryCache.get(key);
      if (memory && memory.expiresAt > now && Array.isArray(memory.places)) {
        return { places: memory.places, savedAt: memory.savedAt };
      }
      try {
        clearLegacyCaches();
        const stored = JSON.parse(root.localStorage?.getItem(APPROVED_PLACES_CACHE_KEY) || "{}");
        const entry = stored[key];
        if (
          entry &&
          entry.version === 2 &&
          entry.source === "api" &&
          entry.expiresAt > now &&
          typeof entry.savedAt === "number" &&
          Array.isArray(entry.places)
        ) {
          this.memoryCache.set(key, entry);
          return { places: entry.places, savedAt: entry.savedAt };
        }
      } catch {
        // Ignore malformed or restricted localStorage.
      }
      return null;
    }

    setApprovedPlacesCache(key, places, savedAt = Date.now()) {
      const entry = {
        version: 2,
        source: "api",
        savedAt,
        expiresAt: savedAt + CACHE_TTL_MS,
        places,
      };
      this.memoryCache.set(key, entry);
      try {
        clearLegacyCaches();
        const stored = JSON.parse(root.localStorage?.getItem(APPROVED_PLACES_CACHE_KEY) || "{}");
        stored[key] = entry;
        const now = Date.now();
        const entries = Object.entries(stored)
          .filter(([, value]) => value?.version === 2 && value?.expiresAt > now)
          .slice(-16);
        root.localStorage?.setItem(APPROVED_PLACES_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
      } catch {
        // The in-memory cache remains available for the current page session.
      }
    }

    async searchGoogleNearby({ campusSlug, category, radiusM } = {}, { signal, timeoutMs = 12_000 } = {}) {
      if (!this.fetchImpl) throw new Error("Trình duyệt không hỗ trợ kết nối mạng (Fetch API).");

      const payload = { campusSlug, category };
      if (radiusM !== undefined) payload.radiusM = radiusM;

      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);
      const onCallerAbort = () => controller.abort();
      if (signal) {
        if (signal.aborted) {
          clearTimeout(timer);
          const abortError = new Error("Yêu cầu tìm kiếm Google Maps đã bị hủy.");
          abortError.name = "AbortError";
          throw abortError;
        }
        signal.addEventListener("abort", onCallerAbort, { once: true });
      }

      let response;
      try {
        response = await this.fetchImpl(`${this.baseUrl}/google-places/nearby`, {
          method: "POST",
          credentials: "include",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } catch (error) {
        if (error?.name === "AbortError" && !timedOut) {
          throw error;
        }
        const netError = new Error(
          timedOut
            ? "Yêu cầu tìm kiếm Google Maps quá thời gian chờ. Vui lòng thử lại."
            : "Không thể kết nối tới máy chủ UniGo để tìm trên Google Maps.",
          { cause: error },
        );
        netError.name = timedOut ? "GooglePlacesTimeoutError" : "ApiConnectionError";
        netError.status = timedOut ? 504 : 0;
        netError.code = timedOut ? "GOOGLE_PLACES_CLIENT_TIMEOUT" : "GOOGLE_PLACES_NETWORK_ERROR";
        throw netError;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener?.("abort", onCallerAbort);
      }

      const readJsonSafely = async () => {
        if (typeof response.text === "function") {
          const raw = await response.text();
          if (!raw || !raw.trim()) return { parsed: null, isJson: false };
          try {
            return { parsed: JSON.parse(raw), isJson: true };
          } catch {
            return { parsed: null, isJson: false };
          }
        }
        try {
          return { parsed: await response.json(), isJson: true };
        } catch {
          return { parsed: null, isJson: false };
        }
      };

      const { parsed, isJson } = await readJsonSafely();

      // 401 is strictly a UniGo session authentication error (upstream Google 401/403 is mapped to 503).
      if (response.status === 401) {
        if (this.user) this.setUser(null);
        const authError = new Error(
          (isJson && typeof parsed?.error === "string" && parsed.error.trim()) ||
            "Vui lòng đăng nhập tài khoản UniGo để tìm quán trên Google Maps.",
        );
        authError.status = 401;
        authError.code = "UNIGO_AUTH_REQUIRED";
        authError.sessionExpired = true;
        throw authError;
      }

      if (!response.ok) {
        const message =
          (isJson && typeof parsed?.error === "string" && parsed.error.trim()) ||
          `Tìm kiếm Google Maps thất bại (${response.status}).`;
        const err = new Error(message);
        err.status = response.status;
        err.code = (isJson && typeof parsed?.code === "string" && parsed.code) || "GOOGLE_PLACES_ERROR";
        throw err;
      }

      if (!isJson || !parsed || parsed.source !== "google_places" || !Array.isArray(parsed.data)) {
        const invalidError = new Error("Phản hồi Google Maps không đúng định dạng hợp lệ.");
        invalidError.status = 502;
        invalidError.code = "GOOGLE_PLACES_INVALID_RESPONSE";
        throw invalidError;
      }

      return parsed;
    }

    clearApprovedPlacesCache() {
      this.memoryCache.clear();
      try {
        root.localStorage?.removeItem?.(APPROVED_PLACES_CACHE_KEY);
        clearLegacyCaches();
      } catch {
        // Ignore storage errors.
      }
    }
  }

  UniGoApiClient.APPROVED_PLACES_CACHE_KEY = APPROVED_PLACES_CACHE_KEY;
  UniGoApiClient.LEGACY_CACHE_KEYS = LEGACY_CACHE_KEYS;
  root.UniGoApiClient = UniGoApiClient;
})(globalThis);
