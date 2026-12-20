import test from "node:test";
import assert from "node:assert/strict";
import "../../apiClient.js";

const UniGoApiClient = globalThis.UniGoApiClient;

function createMockStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    storage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
  };
}

function withLocation(locationValue, fn) {
  const originalLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  if (locationValue === undefined) {
    delete globalThis.location;
  } else {
    Object.defineProperty(globalThis, "location", {
      configurable: true,
      value: locationValue,
    });
  }
  try {
    return fn();
  } finally {
    if (originalLocation) Object.defineProperty(globalThis, "location", originalLocation);
    else delete globalThis.location;
  }
}

test("places prefer backend, read photoUrl, and preserve null fields without coercing to 0 or true", async () => {
  let requestUrl;
  let requestOptions;
  const client = new UniGoApiClient({
    baseUrl: "https://unigo.example.com/api///",
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return new Response(
        JSON.stringify({
          data: [
            {
              id: "25",
              campusId: "10",
              name: "Quán cà phê có đủ dữ liệu",
              category: "cafe",
              avgPrice: "38000",
              distanceKm: "0.5",
              rating: "4.6",
              reviews: 12,
              open: false,
              openingHours: "08:00 - 22:00",
              address: "54 Triều Khúc",
              photoUrl: "https://cdn.example.com/cafe.jpg",
              tags: ["Matcha"],
              latitude: "21.03",
              longitude: "105.78",
              sourceType: "verified",
            },
            {
              id: "26",
              campusId: "10",
              name: "Quán thiếu dữ liệu",
              category: "food",
              avgPrice: null,
              distanceKm: null,
              rating: null,
              reviews: null,
              open: null,
              openingHours: null,
              address: null,
              photoUrl: null,
              tags: [],
              latitude: null,
              longitude: null,
              sourceType: "seed",
            },
            {
              id: "27",
              campusId: "10",
              name: "Ứng viên chờ duyệt",
              category: "food",
              avgPrice: "25000",
              moderationStatus: "pending",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    },
  });

  const result = await client.loadPlaces({ campusId: 10, category: "cafe" });
  assert.equal(result.source, "api");
  assert.equal(typeof result.savedAt, "number");
  assert.equal(result.places.length, 2); // pending place filtered out
  assert.equal(requestUrl, "https://unigo.example.com/api/places?campusId=10&category=cafe");
  assert.equal(requestOptions.credentials, "include");

  const full = result.places[0];
  assert.equal(full.id, "25");
  assert.equal(full.category, "Cà phê");
  assert.equal(full.price, 38000);
  assert.equal(full.avgPrice, 38000);
  assert.equal(full.distance, 0.5);
  assert.equal(full.rating, 4.6);
  assert.equal(full.reviewsCount, 12);
  assert.equal(full.open, false);
  assert.equal(full.isOpen, false);
  assert.equal(full.hours, "08:00 - 22:00");
  assert.equal(full.address, "54 Triều Khúc");
  assert.equal(full.photoUrl, "https://cdn.example.com/cafe.jpg");
  assert.equal(full.photo, "https://cdn.example.com/cafe.jpg");
  assert.equal(full.lat, 21.03);
  assert.equal(full.lng, 105.78);
  assert.equal(full.sourceType, "verified");

  const partial = result.places[1];
  assert.equal(partial.id, "26");
  assert.equal(partial.price, null);
  assert.equal(partial.avgPrice, null);
  assert.equal(partial.distance, null);
  assert.equal(partial.distanceKm, null);
  assert.equal(partial.rating, null);
  assert.equal(partial.reviews, null);
  assert.equal(partial.reviewsCount, null);
  assert.equal(partial.open, null);
  assert.equal(partial.isOpen, null);
  assert.equal(partial.hours, null);
  assert.equal(partial.openingHours, null);
  assert.equal(partial.address, null);
  assert.equal(partial.photoUrl, null);
  assert.equal(partial.photo, null);
  assert.equal(partial.lat, null);
  assert.equal(partial.lng, null);
  assert.equal(partial.sourceType, "seed");
});

test("defaultBaseUrl uses same-origin /api on HTTPS and Express ports (3000, 3457, 10000), and port 3000 only for split-port dev (5500, 5173) or file:", () => {
  const noopFetch = async () => new Response(null, { status: 204 });

  // Production HTTPS -> same-origin /api (never loopback!)
  withLocation({ protocol: "https:", hostname: "unigo.onrender.com", port: "" }, () => {
    const client = new UniGoApiClient({ fetchImpl: noopFetch });
    assert.equal(client.baseUrl, "/api");
  });

  // Same-origin local Express on port 3000 -> /api
  withLocation({ protocol: "http:", hostname: "localhost", port: "3000" }, () => {
    const client = new UniGoApiClient({ fetchImpl: noopFetch });
    assert.equal(client.baseUrl, "/api");
  });

  // Same-origin local Express on custom PORT=3457 -> /api
  withLocation({ protocol: "http:", hostname: "127.0.0.1", port: "3457" }, () => {
    const client = new UniGoApiClient({ fetchImpl: noopFetch });
    assert.equal(client.baseUrl, "/api");
  });

  // Same-origin local Express on custom PORT=10000 -> /api
  withLocation({ protocol: "http:", hostname: "localhost", port: "10000" }, () => {
    const client = new UniGoApiClient({ fetchImpl: noopFetch });
    assert.equal(client.baseUrl, "/api");
  });

  // Split-port local static dev on 127.0.0.1:5500 -> http://127.0.0.1:3000/api
  withLocation({ protocol: "http:", hostname: "127.0.0.1", port: "5500" }, () => {
    const client = new UniGoApiClient({ fetchImpl: noopFetch });
    assert.equal(client.baseUrl, "http://127.0.0.1:3000/api");
  });

  // Split-port local static dev on localhost:5173 -> http://localhost:3000/api
  withLocation({ protocol: "http:", hostname: "localhost", port: "5173" }, () => {
    const client = new UniGoApiClient({ fetchImpl: noopFetch });
    assert.equal(client.baseUrl, "http://localhost:3000/api");
  });

  // Opening index.html directly via file: -> http://localhost:3000/api
  withLocation({ protocol: "file:", hostname: "", port: "" }, () => {
    const client = new UniGoApiClient({ fetchImpl: noopFetch });
    assert.equal(client.baseUrl, "http://localhost:3000/api");
  });

  // Explicit UNIGO_API_BASE overrides default and trims trailing slashes
  const originalBase = globalThis.UNIGO_API_BASE;
  globalThis.UNIGO_API_BASE = "https://api.unigo.edu.vn/v1///";
  try {
    withLocation({ protocol: "https:", hostname: "unigo.onrender.com", port: "" }, () => {
      const client = new UniGoApiClient({ fetchImpl: noopFetch });
      assert.equal(client.baseUrl, "https://api.unigo.edu.vn/v1");
    });
  } finally {
    if (originalBase === undefined) delete globalThis.UNIGO_API_BASE;
    else globalThis.UNIGO_API_BASE = originalBase;
  }
});

test("logout() clears user and planId via setUser(null) without throwing dispatchEvent error", async () => {
  const seenAuthStates = [];
  const client = new UniGoApiClient({
    baseUrl: "/api",
    fetchImpl: async (url) => {
      if (url.endsWith("/auth/login")) {
        return new Response(JSON.stringify({ user: { id: "7", displayName: "Sinh viên" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.endsWith("/auth/logout")) {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    },
  });

  client.onAuthChange((user) => seenAuthStates.push(user));
  await client.login({ email: "sv@example.com", password: "Password123!" });
  client.planId = "99";
  assert.equal(client.isAuthenticated, true);

  await client.logout();
  assert.equal(client.isAuthenticated, false);
  assert.equal(client.user, null);
  assert.equal(client.planId, null);
  assert.equal(seenAuthStates.length, 2);
  assert.equal(seenAuthStates[0].id, "7");
  assert.equal(seenAuthStates[1], null);
});

test("offline mode never calls Nominatim or fallbackPlaces, clears legacy v1 cache, and only serves approved API cache v2 with timestamp", async () => {
  const { store, storage } = createMockStorage({
    unigo_nominatim_cache_v1: JSON.stringify({
      "0:Tất cả:": {
        expiresAt: Date.now() + 60_000,
        places: [{ id: "nom-fake", name: "Fake OSM", price: 42000 }],
      },
    }),
  });
  const originalStorage = globalThis.localStorage;
  globalThis.localStorage = storage;

  let nominatimCalled = 0;
  let online = false;
  const fetchImpl = async () => {
    if (!online) throw new TypeError("Failed to fetch");
    return new Response(
      JSON.stringify({
        data: [
          {
            id: "101",
            campusId: "10",
            name: "Bún chả UTT",
            category: "food",
            avgPrice: "35000",
            sourceType: "seed",
            moderationStatus: "approved",
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  try {
    const client = new UniGoApiClient({ baseUrl: "/api", fetchImpl });
    // Legacy v1 cache must be cleared on init
    assert.equal(store.has("unigo_nominatim_cache_v1"), false);

    // Offline without v2 cache must throw, never call loadNominatim or return fallbackPlaces
    await assert.rejects(
      client.loadPlaces(
        { campusId: "10", category: "food" },
        {
          fallbackPlaces: [{ id: "fake-1", name: "Fake static" }],
          loadNominatim: async () => {
            nominatimCalled += 1;
            return [{ id: "nom-1", name: "Fake OSM" }];
          },
        },
      ),
      (error) => {
        assert.equal(error.name, "ApiConnectionError");
        assert.equal(error.backendUnavailable, true);
        return true;
      },
    );
    assert.equal(nominatimCalled, 0);

    // Go online -> approved API data saved to cache v2
    online = true;
    const liveResult = await client.loadPlaces({ campusId: "10", category: "food" });
    assert.equal(liveResult.source, "api");
    assert.equal(liveResult.places.length, 1);
    assert.equal(store.has(UniGoApiClient.APPROVED_PLACES_CACHE_KEY), true);

    // Go offline on a fresh client instance -> serves cached approved API data with savedAt timestamp
    online = false;
    const offlineClient = new UniGoApiClient({ baseUrl: "/api", fetchImpl });
    const cachedResult = await offlineClient.loadPlaces({ campusId: "10", category: "food" });
    assert.equal(cachedResult.source, "cache");
    assert.equal(typeof cachedResult.savedAt, "number");
    assert.deepEqual(cachedResult.places.map((p) => p.id), ["101"]);
    assert.equal(cachedResult.places[0].sourceType, "seed");
  } finally {
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
  }
});

test("API connection errors show student-facing Vietnamese message without npm or PostgreSQL dev instructions", async () => {
  await withLocation({ protocol: "https:", hostname: "unigo.onrender.com", port: "" }, async () => {
    const client = new UniGoApiClient({
      fetchImpl: async () => {
        throw new TypeError("Failed to fetch");
      },
    });

    await assert.rejects(
      client.login({ email: "sv@example.com", password: "pass1234" }),
      (error) => {
        assert.equal(error.name, "ApiConnectionError");
        assert.equal(error.backendUnavailable, true);
        assert.match(error.message, /Thử lại/i);
        assert.doesNotMatch(error.message, /npm\.cmd|PostgreSQL|run dev/i);
        return true;
      },
    );
  });
});

test("non-JSON 404 and empty 200 responses return actionable Vietnamese errors instead of Unexpected end of JSON input", async () => {
  const static404Client = new UniGoApiClient({
    baseUrl: "/api",
    fetchImpl: async () => new Response("Not Found", { status: 404, headers: { "content-type": "text/plain" } }),
  });

  await assert.rejects(
    static404Client.listCampuses(),
    (error) => {
      assert.equal(error.status, 404);
      assert.equal(error.backendUnavailable, true);
      assert.match(error.message, /Static Site|Web API|UNIGO_API_BASE/i);
      return true;
    },
  );

  // initializeAuth should treat static 404 as backendUnavailable and return null cleanly
  const authResult = await static404Client.initializeAuth();
  assert.equal(authResult, null);

  const empty200Client = new UniGoApiClient({
    baseUrl: "/api",
    fetchImpl: async () => new Response("", { status: 200, headers: { "content-type": "text/plain" } }),
  });

  await assert.rejects(
    empty200Client.register({ displayName: "SV", email: "sv@example.com", password: "password123" }),
    (error) => {
      assert.equal(error.name, "ApiInvalidResponseError");
      assert.equal(error.backendUnavailable, true);
      assert.doesNotMatch(error.message, /Unexpected end of JSON/i);
      return true;
    },
  );
});

test("searchGoogleNearby keeps UniGo user signed in on 503 Google auth failure, logs out only on 401, and never writes to localStorage", async () => {
  const { store, storage } = createMockStorage();
  const originalStorage = globalThis.localStorage;
  globalThis.localStorage = storage;

  try {
    let calls = 0;
    const client = new UniGoApiClient({
      baseUrl: "/api",
      fetchImpl: async (url, init) => {
        calls += 1;
        assert.equal(url, "/api/google-places/nearby");
        assert.equal(init.method, "POST");
        assert.equal(init.credentials, "include");
        if (calls === 1) {
          return new Response(
            JSON.stringify({ error: "Google auth rejected", code: "GOOGLE_PLACES_AUTH_FAILED" }),
            { status: 503, headers: { "content-type": "application/json" } },
          );
        }
        if (calls === 2) {
          return new Response(
            JSON.stringify({
              source: "google_places",
              fetchedAt: "2026-12-20T07:00:00.000Z",
              data: [{ googlePlaceId: "gp-1", name: "Quán A", businessStatus: "OPERATIONAL", openNow: true }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ error: "Authentication is required." }), {
          status: 401,
          headers: { "content-type": "application/json" },
        });
      },
    });

    client.setUser({ id: "10", displayName: "Sinh viên" });

    // 503 Google auth failure must NOT log out the UniGo user
    await assert.rejects(
      client.searchGoogleNearby({ campusSlug: "utt-demo", category: "food", radiusM: 1500 }),
      (err) => err.status === 503 && err.code === "GOOGLE_PLACES_AUTH_FAILED",
    );
    assert.equal(client.isAuthenticated, true);

    // 200 success returns data without writing to localStorage or approved places cache
    const okResult = await client.searchGoogleNearby({ campusSlug: "utt-demo", category: "food", radiusM: 1500 });
    assert.equal(okResult.source, "google_places");
    assert.equal(okResult.data.length, 1);
    assert.equal(store.size, 0);

    // 401 UniGo session error clears user
    await assert.rejects(
      client.searchGoogleNearby({ campusSlug: "utt-demo", category: "food", radiusM: 1500 }),
      (err) => err.status === 401 && err.code === "UNIGO_AUTH_REQUIRED",
    );
    assert.equal(client.isAuthenticated, false);
  } finally {
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
  }
});

test("authenticated client sends login and combo requests with cookies and preserves guest isolation", async () => {
  const calls = [];
  const { store, storage } = createMockStorage();
  const originalStorage = globalThis.localStorage;
  globalThis.localStorage = storage;

  const client = new UniGoApiClient({
    baseUrl: "/api",
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/auth/login")) {
        return new Response(JSON.stringify({ user: { id: "7", displayName: "Sinh viên" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      const data = url.includes("/combo")
        ? [
            {
              title: "Kèo vừa ví",
              estimatedTotalPerPerson: 57000,
              places: [
                { id: "1", name: "Quán ăn", category: "food", avgPrice: "45000", moderationStatus: "approved" },
                { id: "2", name: "Quán chờ duyệt", category: "cafe", avgPrice: "20000", moderationStatus: "pending" },
              ],
            },
          ]
        : [];
      return new Response(JSON.stringify({ data }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });

  try {
    await client.login({ email: "sv@example.com", password: "pass1234" });
    const response = await client.getCombos({ campusId: 10, people: 3, budgetPerPerson: 150000 });
    assert.equal(client.isAuthenticated, true);
    assert.equal(response.data[0].places.length, 1);
    assert.equal(response.data[0].places[0]._source, "api");
    assert.equal(response.data[0].places[0].category, "Ăn uống");
    assert.equal(calls[0].options.credentials, "include");
    assert.equal(calls[1].url, "/api/combo?campusId=10&people=3&budgetPerPerson=150000");
    assert.equal(client.saveGuestState("guest", { favorites: ["1"] }), false);
    assert.equal(store.has("guest"), false);
  } finally {
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
  }
});
