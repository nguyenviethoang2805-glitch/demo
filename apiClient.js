(function attachUniGoApiClient(root) {
  const NOMINATIM_CACHE_KEY = "unigo_nominatim_cache_v1";
  const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const memoryCache = new Map();
  const defaultBaseUrl = () => `http://${root.location?.hostname === "127.0.0.1" ? "127.0.0.1" : "localhost"}:3000/api`;
  const categoryNames = {
    food: "Ăn uống",
    cafe: "Cà phê",
    snack: "Ăn vặt",
    recreation: "Vui chơi",
    entertainment: "Giải trí",
  };

  class UniGoApiClient {
    constructor({ baseUrl = root.UNIGO_API_BASE || defaultBaseUrl(), fetchImpl = root.fetch?.bind(root) } = {}) {
      this.baseUrl = baseUrl.replace(/\/+$/, "");
      this.fetchImpl = fetchImpl;
      this.user = null;
      this.planId = null;
      this.lastPlaceLoadSource = "fallback";
      this.authListeners = new Set();
    }

    get isAuthenticated() {
      return this.user !== null;
    }

    async request(path, { method = "GET", body, signal } = {}) {
      if (!this.fetchImpl) throw new Error("Fetch is not available in this browser.");
      let response;
      try {
        response = await this.fetchImpl(`${this.baseUrl}${path}`, {
          method,
          credentials: "include",
          headers: body === undefined ? { Accept: "application/json" } : {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal,
        });
      } catch (error) {
        const connectionError = new Error(
          `Không kết nối được UniGo API tại ${this.baseUrl}. ` +
          "Hãy khởi động PostgreSQL và backend (npm.cmd run dev), rồi thử lại.",
          { cause: error },
        );
        connectionError.name = "ApiConnectionError";
        connectionError.backendUnavailable = true;
        throw connectionError;
      }

      if (response.status === 401 && this.user) {
        this.setUser(null);
      }
      if (!response.ok) {
        let message = `UniGo API request failed (${response.status}).`;
        try {
          const payload = await response.json();
          if (typeof payload.error === "string") message = payload.error;
        } catch {
          // Keep the HTTP status as an actionable error when the response is not JSON.
        }
        const error = new Error(message);
        error.status = response.status;
        error.backendUnavailable = response.status === 404 || response.status >= 500;
        throw error;
      }
      if (response.status === 204) return null;
      return response.json();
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
      this.user = null;
      this.planId = null;
      this.dispatchEvent(new CustomEvent("authchange", { detail: { user: null } }));
    }

    async loadPlaces(filters = {}, { fallbackPlaces = [], loadNominatim } = {}) {
      try {
        const response = await this.request(`/places${this.toQuery(filters)}`);
        this.lastPlaceLoadSource = "api";
        return {
          places: (response.data || []).map((place) => ({ ...this.normalizePlace(place), _source: "api" })),
          source: "api",
        };
      } catch (error) {
        if (!error.backendUnavailable) throw error;
        this.lastPlaceLoadSource = "fallback";
        const cacheKey = this.nominatimCacheKey(filters);
        const cached = this.getNominatimCache(cacheKey);
        if (cached) return { places: [...fallbackPlaces, ...cached], source: "cache" };
        if (loadNominatim) {
          const nominatimPlaces = await loadNominatim();
          if (nominatimPlaces.length) {
            this.setNominatimCache(cacheKey, nominatimPlaces);
            return { places: [...fallbackPlaces, ...nominatimPlaces], source: "nominatim" };
          }
        }
        return { places: fallbackPlaces, source: "fallback" };
      }
    }

    async getCombos({ campusId, people, budgetPerPerson }) {
      const query = this.toQuery({ campusId, people, budgetPerPerson });
      const response = await this.request(`/combo${query}`);
      return {
        ...response,
        data: (response.data || []).map((combo) => ({
          ...combo,
          places: combo.places.map((place) => ({ ...this.normalizePlace(place), _source: "api" })),
        })),
      };
    }

    async getPlace(placeId) {
      const response = await this.request(`/places/${encodeURIComponent(placeId)}`);
      const place = response.data;
      const menu = (place.menuItems || []).map((item) => [
        item.name,
        `${new Intl.NumberFormat("vi-VN").format(Number(item.price) || 0)}đ`,
      ]);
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
      const price = Number(place.avgPrice ?? place.price ?? 0);
      const rawDistance = place.distanceKm ?? place.distance;
      const distance = rawDistance === null || rawDistance === undefined ? null : Number(rawDistance);
      const photoMap = root.UNIGO_CATEGORY_PHOTOS || {};
      const photos = photoMap[category] || [];
      const numericId = Number(place.id);
      const id = Number.isSafeInteger(numericId) && numericId > 0 ? String(numericId) : String(place.id);
      return {
        ...place,
        id,
        category,
        tags,
        subcategories: Array.isArray(place.subcategories) ? place.subcategories : tags,
        price,
        distance: Number.isFinite(distance) ? distance : null,
        rating: Number(place.rating) || 0,
        reviews: Number(place.reviews) || 0,
        open: typeof place.open === "boolean" ? place.open : true,
        hours: place.openingHours || place.hours || "Giờ mở cửa chưa cập nhật",
        photo: place.photo || photos[0] || "",
        menu: place.menu || [],
        lat: Number(place.latitude ?? place.lat) || 0,
        lng: Number(place.longitude ?? place.lng) || 0,
      };
    }

    nominatimCacheKey(filters) {
      return [
        filters.campusIndex ?? filters.campusId ?? 0,
        filters.category || "Tất cả",
        (filters.q || "").trim().toLocaleLowerCase("vi"),
      ].join(":");
    }

    getNominatimCache(key) {
      const memory = memoryCache.get(key);
      if (memory && memory.expiresAt > Date.now()) return memory.places;
      try {
        const stored = JSON.parse(root.localStorage?.getItem(NOMINATIM_CACHE_KEY) || "{}");
        const entry = stored[key];
        if (entry?.expiresAt > Date.now() && Array.isArray(entry.places)) {
          memoryCache.set(key, entry);
          return entry.places;
        }
      } catch {
        // Continue with the in-memory cache when local storage is unavailable or malformed.
      }
      return null;
    }

    setNominatimCache(key, places) {
      const entry = { expiresAt: Date.now() + CACHE_TTL_MS, places };
      memoryCache.set(key, entry);
      try {
        const stored = JSON.parse(root.localStorage?.getItem(NOMINATIM_CACHE_KEY) || "{}");
        stored[key] = entry;
        const entries = Object.entries(stored)
          .filter(([, value]) => value?.expiresAt > Date.now())
          .slice(-12);
        root.localStorage?.setItem(NOMINATIM_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
      } catch {
        // The memory cache remains available for the current page session.
      }
    }
  }

  root.UniGoApiClient = UniGoApiClient;
})(globalThis);
