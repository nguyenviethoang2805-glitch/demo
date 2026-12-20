import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

process.env.DATABASE_URL ||= "postgresql://unigo:test@localhost:5432/unigo_test";
process.env.JWT_SECRET ||= "0123456789abcdef0123456789abcdef";
process.env.GOOGLE_PLACES_ENABLED = "false";
process.env.GOOGLE_PLACES_API_KEY = "";

const { buildConfig } = await import("../src/config.js");
const { createApp } = await import("../src/app.js");
const {
  createGooglePlacesService,
  GOOGLE_PLACES_NEARBY_ENDPOINT,
  GOOGLE_PLACES_FIELD_MASK,
  normalizeGooglePlacesPayload,
  validateGoogleMapsUri,
} = await import("../src/services/googlePlacesService.js");
const { redactSensitiveText } = await import("../src/errors.js");

const SAMPLE_CAMPUSES = new Map([
  [
    "utt-demo",
    {
      id: "1",
      slug: "utt-demo",
      name: "Đại học Công nghệ Giao thông Vận tải (UTT)",
      latitude: "20.984105",
      longitude: "105.798244",
    },
  ],
  [
    "null-coords",
    {
      id: "2",
      slug: "null-coords",
      name: "Campus thiếu tọa độ",
      latitude: null,
      longitude: null,
    },
  ],
  [
    "zero-coords",
    {
      id: "3",
      slug: "zero-coords",
      name: "Campus 0,0",
      latitude: 0,
      longitude: 0,
    },
  ],
]);

const findCampusStub = async (slug) => SAMPLE_CAMPUSES.get(slug) || null;

function buildTestConfig(overrides = {}) {
  return buildConfig({
    NODE_ENV: "test",
    PORT: "3000",
    DATABASE_URL: "postgresql://unigo:test@localhost:5432/unigo_test",
    JWT_SECRET: "0123456789abcdef0123456789abcdef",
    GOOGLE_PLACES_ENABLED: "false",
    GOOGLE_PLACES_API_KEY: "",
    ...overrides,
  });
}

async function withTestServer(app, callback) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await callback(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("config parses GOOGLE_PLACES_ENABLED strictly as 'true', trims key, and allows startup/readiness without key", async () => {
  const defaultCfg = buildTestConfig({});
  assert.equal(defaultCfg.googlePlacesEnabled, false);
  assert.equal(defaultCfg.googlePlacesApiKey, "");

  const nonExactCfg = buildTestConfig({ GOOGLE_PLACES_ENABLED: "TRUE", GOOGLE_PLACES_API_KEY: "  AIzaFakeTestKey123456789012345  " });
  assert.equal(nonExactCfg.googlePlacesEnabled, false);
  assert.equal(nonExactCfg.googlePlacesApiKey, "AIzaFakeTestKey123456789012345");

  const enabledCfg = buildTestConfig({ GOOGLE_PLACES_ENABLED: " true ", GOOGLE_PLACES_API_KEY: "  AIzaFakeTestKey123456789012345  " });
  assert.equal(enabledCfg.googlePlacesEnabled, true);
  assert.equal(enabledCfg.googlePlacesApiKey, "AIzaFakeTestKey123456789012345");

  // App health & readiness stay independent of Google Places being disabled or missing key
  const fakeReadyPool = {
    async query() {
      return {
        rows: [
          { table_name: "users", column_name: "id" },
          { table_name: "users", column_name: "email" },
          { table_name: "users", column_name: "password_hash" },
          { table_name: "users", column_name: "role" },
          { table_name: "campuses", column_name: "id" },
          { table_name: "campuses", column_name: "slug" },
          { table_name: "places", column_name: "id" },
          { table_name: "places", column_name: "photo_url" },
          { table_name: "places", column_name: "source_url" },
          { table_name: "favorites", column_name: "user_id" },
          { table_name: "favorites", column_name: "place_id" },
          { table_name: "trip_plans", column_name: "id" },
          { table_name: "trip_plans", column_name: "user_id" },
          { table_name: "trip_plans", column_name: "campus_id" },
          { table_name: "trip_plan_items", column_name: "id" },
          { table_name: "trip_plan_items", column_name: "trip_plan_id" },
          { table_name: "trip_plan_items", column_name: "place_id" },
          { table_name: "reviews", column_name: "id" },
          { table_name: "reviews", column_name: "place_id" },
          { table_name: "reviews", column_name: "moderation_status" },
        ],
      };
    },
  };

  let fetchCalled = 0;
  const testApp = createApp({
    appConfig: defaultCfg,
    queryPool: fakeReadyPool,
    googlePlacesService: createGooglePlacesService({
      appConfig: defaultCfg,
      findCampusBySlug: findCampusStub,
      fetchImpl: async () => {
        fetchCalled += 1;
        throw new Error("Should never call Google on health/ready");
      },
      logger: { info() {} },
    }),
  });

  await withTestServer(testApp, async (baseUrl) => {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    const ready = await fetch(`${baseUrl}/api/ready`);
    assert.equal(ready.status, 200);
    assert.equal(fetchCalled, 0);
  });
});

test("POST /api/google-places/nearby requires UniGo auth (401) and never calls Google when unauthenticated, disabled, or missing key", async () => {
  let fetchCalls = 0;
  const mockFetch = async () => {
    fetchCalls += 1;
    return new Response(JSON.stringify({ places: [] }), { status: 200 });
  };

  // 1. Unauthenticated -> 401
  const authProtectedApp = createApp({
    appConfig: buildTestConfig({ GOOGLE_PLACES_ENABLED: "true", GOOGLE_PLACES_API_KEY: "AIzaMockKey000000000000000000001" }),
    googlePlacesService: createGooglePlacesService({
      appConfig: buildTestConfig({ GOOGLE_PLACES_ENABLED: "true", GOOGLE_PLACES_API_KEY: "AIzaMockKey000000000000000000001" }),
      findCampusBySlug: findCampusStub,
      fetchImpl: mockFetch,
      logger: { info() {} },
    }),
  });

  await withTestServer(authProtectedApp, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/google-places/nearby`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campusSlug: "utt-demo", category: "food", radiusM: 1500 }),
    });
    assert.equal(res.status, 401);
    assert.equal(fetchCalls, 0);
  });

  // 2. Disabled -> 503 GOOGLE_PLACES_DISABLED
  const fakeAuth = (req, _res, next) => {
    req.user = { id: "42", email: "sv@example.com", role: "student" };
    next();
  };
  const disabledApp = createApp({
    googlePlacesAuthMiddleware: fakeAuth,
    googlePlacesService: createGooglePlacesService({
      appConfig: buildTestConfig({ GOOGLE_PLACES_ENABLED: "false", GOOGLE_PLACES_API_KEY: "AIzaMockKey000000000000000000001" }),
      findCampusBySlug: findCampusStub,
      fetchImpl: mockFetch,
      logger: { info() {} },
    }),
  });

  await withTestServer(disabledApp, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/google-places/nearby`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campusSlug: "utt-demo", category: "food" }),
    });
    assert.equal(res.status, 503);
    assert.equal(res.headers.get("cache-control"), "private, no-store");
    const body = await res.json();
    assert.equal(body.code, "GOOGLE_PLACES_DISABLED");
    assert.equal(fetchCalls, 0);
  });

  // 3. Enabled but missing key -> 503 GOOGLE_PLACES_MISSING_KEY
  const missingKeyApp = createApp({
    googlePlacesAuthMiddleware: fakeAuth,
    googlePlacesService: createGooglePlacesService({
      appConfig: buildTestConfig({ GOOGLE_PLACES_ENABLED: "true", GOOGLE_PLACES_API_KEY: "" }),
      findCampusBySlug: findCampusStub,
      fetchImpl: mockFetch,
      logger: { info() {} },
    }),
  });

  await withTestServer(missingKeyApp, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/google-places/nearby`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campusSlug: "utt-demo", category: "food" }),
    });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.code, "GOOGLE_PLACES_MISSING_KEY");
    assert.equal(fetchCalls, 0);
  });
});

test("invalid campus, null/zero coordinates, invalid radius, and invalid category return 400/422 with zero Google calls", async () => {
  let fetchCalls = 0;
  const fakeAuth = (req, _res, next) => {
    req.user = { id: "7", email: "sv@example.com", role: "student" };
    next();
  };
  const testApp = createApp({
    googlePlacesAuthMiddleware: fakeAuth,
    googlePlacesService: createGooglePlacesService({
      appConfig: buildTestConfig({ GOOGLE_PLACES_ENABLED: "true", GOOGLE_PLACES_API_KEY: "AIzaMockKey000000000000000000002" }),
      findCampusBySlug: findCampusStub,
      fetchImpl: async () => {
        fetchCalls += 1;
        return new Response("{}", { status: 200 });
      },
      logger: { info() {} },
    }),
  });

  await withTestServer(testApp, async (baseUrl) => {
    const cases = [
      { body: { campusSlug: "unknown-school", category: "food" }, status: 422, code: "GOOGLE_PLACES_CAMPUS_NOT_FOUND" },
      { body: { campusSlug: "null-coords", category: "food" }, status: 422, code: "GOOGLE_PLACES_INVALID_COORDINATES" },
      { body: { campusSlug: "zero-coords", category: "food" }, status: 422, code: "GOOGLE_PLACES_INVALID_COORDINATES" },
      { body: { campusSlug: "utt-demo", category: "food", radiusM: 299 }, status: 400, code: "GOOGLE_PLACES_INVALID_RADIUS" },
      { body: { campusSlug: "utt-demo", category: "food", radiusM: 3001 }, status: 400, code: "GOOGLE_PLACES_INVALID_RADIUS" },
      { body: { campusSlug: "utt-demo", category: "food", radiusM: 1500.5 }, status: 400, code: "GOOGLE_PLACES_INVALID_RADIUS" },
      { body: { campusSlug: "utt-demo", category: "food", radiusM: "1500" }, status: 400, code: "GOOGLE_PLACES_INVALID_RADIUS" },
      { body: { campusSlug: "utt-demo", category: "entertainment", radiusM: 1500 }, status: 400, code: "GOOGLE_PLACES_INVALID_CATEGORY" },
      { body: { campusSlug: "", category: "food" }, status: 400, code: "GOOGLE_PLACES_INVALID_CAMPUS" },
    ];

    for (const tc of cases) {
      const res = await fetch(`${baseUrl}/api/google-places/nearby`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(tc.body),
      });
      assert.equal(res.status, tc.status, `Failed for ${JSON.stringify(tc.body)}`);
      const payload = await res.json();
      assert.equal(payload.code, tc.code);
    }
    assert.equal(fetchCalls, 0);
  });
});

test("valid nearby search sends exact single POST with field mask and header key, filters operational items, and hides secrets", async () => {
  const mockKey = "AIzaMockSecretKeyDoNotLeak9999999";
  const upstreamCalls = [];
  const logs = [];

  const mockUpstreamResponse = {
    places: [
      {
        id: "ChIJ-open-1",
        displayName: { text: "Phở Gia Truyền" },
        formattedAddress: "12 Triều Khúc, Hà Nội",
        businessStatus: "OPERATIONAL",
        currentOpeningHours: { openNow: true },
        rating: 4.6,
        userRatingCount: 120,
        googleMapsUri: "https://maps.google.com/?cid=12345",
        attributions: [
          { provider: "Foody", providerUri: "https://foody.vn/ha-noi/pho" },
          { provider: "Unsafe", providerUri: "javascript:alert(1)" },
        ],
      },
      {
        id: "ChIJ-closed-now",
        displayName: { text: "Quán Cơm Trưa" },
        formattedAddress: "30 Triều Khúc, Hà Nội",
        businessStatus: "OPERATIONAL",
        currentOpeningHours: { openNow: false },
        rating: null,
        googleMapsUri: "https://evil.example.com/phish",
      },
      {
        id: "ChIJ-no-hours",
        displayName: { text: "Bún Đậu Ngõ Nhỏ" },
        businessStatus: "OPERATIONAL",
        googleMapsUri: "https://maps.app.goo.gl/abc123",
      },
      {
        id: "ChIJ-temp-closed",
        displayName: { text: "Quán Đóng Tạm" },
        businessStatus: "CLOSED_TEMPORARILY",
        currentOpeningHours: { openNow: false },
      },
      {
        id: "ChIJ-perm-closed",
        displayName: { text: "Quán Đóng Vĩnh Viễn" },
        businessStatus: "CLOSED_PERMANENTLY",
      },
      {
        id: "ChIJ-future",
        displayName: { text: "Quán Sắp Mở" },
        businessStatus: "FUTURE_OPENING",
      },
      {
        id: "ChIJ-missing-status",
        displayName: { text: "Quán Thiếu Trạng Thái" },
      },
    ],
  };

  const fakeAuth = (req, _res, next) => {
    req.user = { id: "99", email: "sv@example.com", role: "student" };
    next();
  };

  const testApp = createApp({
    googlePlacesAuthMiddleware: fakeAuth,
    googlePlacesService: createGooglePlacesService({
      appConfig: buildTestConfig({ GOOGLE_PLACES_ENABLED: "true", GOOGLE_PLACES_API_KEY: mockKey }),
      findCampusBySlug: findCampusStub,
      fetchImpl: async (url, init) => {
        upstreamCalls.push({ url, init });
        return new Response(JSON.stringify(mockUpstreamResponse), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
      logger: { info: (line) => logs.push(line) },
    }),
  });

  await withTestServer(testApp, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/google-places/nearby`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campusSlug: "utt-demo", category: "cafe" }),
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "private, no-store");

    const rawText = await res.text();
    assert.equal(rawText.includes(mockKey), false, "API key must never appear in response body");

    const payload = JSON.parse(rawText);
    assert.equal(payload.source, "google_places");
    assert.match(payload.fetchedAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(payload.radiusM, 1500);
    assert.equal(payload.data.length, 3);

    // Check exact single upstream POST request
    assert.equal(upstreamCalls.length, 1);
    assert.equal(upstreamCalls[0].url, GOOGLE_PLACES_NEARBY_ENDPOINT);
    assert.equal(upstreamCalls[0].url.includes(mockKey), false);
    assert.equal(upstreamCalls[0].init.method, "POST");
    assert.equal(upstreamCalls[0].init.headers["X-Goog-Api-Key"], mockKey);
    assert.equal(upstreamCalls[0].init.headers["X-Goog-FieldMask"], GOOGLE_PLACES_FIELD_MASK);
    assert.equal(GOOGLE_PLACES_FIELD_MASK.includes("*"), false);
    assert.equal(GOOGLE_PLACES_FIELD_MASK.includes("photos"), false);
    assert.equal(GOOGLE_PLACES_FIELD_MASK.includes("reviews"), false);

    const sentBody = JSON.parse(upstreamCalls[0].init.body);
    assert.deepEqual(sentBody, {
      includedTypes: ["cafe", "coffee_shop"],
      maxResultCount: 15,
      languageCode: "vi",
      regionCode: "VN",
      rankPreference: "DISTANCE",
      locationRestriction: {
        circle: {
          center: { latitude: 20.984105, longitude: 105.798244 },
          radius: 1500,
        },
      },
    });

    // Check normalized items
    assert.deepEqual(payload.data[0], {
      googlePlaceId: "ChIJ-open-1",
      name: "Phở Gia Truyền",
      address: "12 Triều Khúc, Hà Nội",
      businessStatus: "OPERATIONAL",
      openNow: true,
      rating: 4.6,
      userRatingCount: 120,
      googleMapsUri: "https://maps.google.com/?cid=12345",
      attributions: [
        { provider: "Foody", providerUri: "https://foody.vn/ha-noi/pho" },
        { provider: "Unsafe", providerUri: null },
      ],
    });
    assert.equal(payload.data[1].openNow, false);
    assert.equal(payload.data[1].rating, null);
    assert.equal(payload.data[1].userRatingCount, null);
    assert.equal(payload.data[1].googleMapsUri, null);
    assert.equal(payload.data[2].openNow, null);
    assert.equal(payload.data[2].googleMapsUri, "https://maps.app.goo.gl/abc123");

    // Logs must never leak API key
    assert.equal(logs.length, 1);
    assert.equal(logs[0].includes(mockKey), false);
    assert.match(logs[0], /results=3/);
  });
});

test("empty {} 200 response yields [], malformed places throws 502, and URI validator enforces HTTPS Google hosts", () => {
  assert.deepEqual(normalizeGooglePlacesPayload({}), []);
  assert.throws(
    () => normalizeGooglePlacesPayload({ places: "not-an-array" }),
    (err) => err.status === 502 && err.code === "GOOGLE_PLACES_INVALID_RESPONSE",
  );
  assert.equal(validateGoogleMapsUri("https://www.google.com/maps/place/test"), "https://www.google.com/maps/place/test");
  assert.equal(validateGoogleMapsUri("http://maps.google.com/?cid=1"), null);
  assert.equal(validateGoogleMapsUri("https://attacker.example/maps"), null);
  assert.equal(redactSensitiveText("Error with AIzaSyDummyKey12345678901234567890"), "Error with [REDACTED_GOOGLE_KEY]");
});

test("upstream 401/403 maps to 503 (never 401), 429/5xx/400/timeout do not retry, deduplication coalesces double-clicks, and quotas enforce 5/min & 80/day", async () => {
  const cfg = buildTestConfig({ GOOGLE_PLACES_ENABLED: "true", GOOGLE_PLACES_API_KEY: "AIzaMockKey000000000000000000009" });

  // 1. Upstream 403 -> 503 GOOGLE_PLACES_AUTH_FAILED
  {
    let calls = 0;
    const svc = createGooglePlacesService({
      appConfig: cfg,
      findCampusBySlug: findCampusStub,
      fetchImpl: async () => {
        calls += 1;
        return new Response("Forbidden", { status: 403 });
      },
      logger: { info() {} },
    });
    await assert.rejects(
      svc.searchNearby({ userId: "1", body: { campusSlug: "utt-demo", category: "food" } }),
      (err) => err.status === 503 && err.code === "GOOGLE_PLACES_AUTH_FAILED",
    );
    assert.equal(calls, 1);
  }

  // 2. Upstream 429 -> 429 without retry
  {
    let calls = 0;
    const svc = createGooglePlacesService({
      appConfig: cfg,
      findCampusBySlug: findCampusStub,
      fetchImpl: async () => {
        calls += 1;
        return new Response("Quota exceeded", { status: 429 });
      },
      logger: { info() {} },
    });
    await assert.rejects(
      svc.searchNearby({ userId: "1", body: { campusSlug: "utt-demo", category: "food" } }),
      (err) => err.status === 429 && err.code === "GOOGLE_PLACES_UPSTREAM_QUOTA_EXCEEDED",
    );
    assert.equal(calls, 1);
  }

  // 3. Upstream 500 & 400 -> 502 without retry
  for (const upstreamStatus of [400, 500]) {
    let calls = 0;
    const svc = createGooglePlacesService({
      appConfig: cfg,
      findCampusBySlug: findCampusStub,
      fetchImpl: async () => {
        calls += 1;
        return new Response("Error", { status: upstreamStatus });
      },
      logger: { info() {} },
    });
    await assert.rejects(
      svc.searchNearby({ userId: "1", body: { campusSlug: "utt-demo", category: "food" } }),
      (err) => err.status === 502 && err.code === "GOOGLE_PLACES_UPSTREAM_ERROR",
    );
    assert.equal(calls, 1);
  }

  // 4. Timeout -> 504 GOOGLE_PLACES_TIMEOUT without retry
  {
    let calls = 0;
    const svc = createGooglePlacesService({
      appConfig: cfg,
      findCampusBySlug: findCampusStub,
      timeoutMs: 40,
      fetchImpl: (_url, init) => {
        calls += 1;
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () => {
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        });
      },
      logger: { info() {} },
    });
    await assert.rejects(
      svc.searchNearby({ userId: "1", body: { campusSlug: "utt-demo", category: "food" } }),
      (err) => err.status === 504 && err.code === "GOOGLE_PLACES_TIMEOUT",
    );
    assert.equal(calls, 1);
  }

  // 5. Concurrent double-click coalesced into 1 upstream call
  {
    let calls = 0;
    let releaseFetch;
    const gate = new Promise((resolve) => {
      releaseFetch = resolve;
    });
    const svc = createGooglePlacesService({
      appConfig: cfg,
      findCampusBySlug: findCampusStub,
      fetchImpl: async () => {
        calls += 1;
        await gate;
        return new Response(JSON.stringify({ places: [] }), { status: 200 });
      },
      logger: { info() {} },
    });

    const p1 = svc.searchNearby({ userId: "5", body: { campusSlug: "utt-demo", category: "snack", radiusM: 1000 } });
    const p2 = svc.searchNearby({ userId: "5", body: { campusSlug: "utt-demo", category: "snack", radiusM: 1000 } });
    releaseFetch();
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(calls, 1);
    assert.equal(r1.fetchedAt, r2.fetchedAt);
  }

  // 6. Per-user 5/min and per-process daily cap
  {
    let calls = 0;
    let clock = Date.UTC(2026, 11, 20, 10, 0, 0);
    const svc = createGooglePlacesService({
      appConfig: cfg,
      findCampusBySlug: findCampusStub,
      userLimitPerMinute: 5,
      dailyProcessLimit: 6,
      now: () => clock,
      fetchImpl: async () => {
        calls += 1;
        return new Response(JSON.stringify({ places: [] }), { status: 200 });
      },
      logger: { info() {} },
    });

    for (let i = 0; i < 5; i += 1) {
      await svc.searchNearby({ userId: "u1", body: { campusSlug: "utt-demo", category: "food" } });
    }
    await assert.rejects(
      svc.searchNearby({ userId: "u1", body: { campusSlug: "utt-demo", category: "food" } }),
      (err) => err.status === 429 && err.code === "GOOGLE_PLACES_USER_RATE_LIMITED",
    );
    assert.equal(calls, 5);

    // Different user consumes 6th (daily cap = 6), 7th hits daily cap
    await svc.searchNearby({ userId: "u2", body: { campusSlug: "utt-demo", category: "food" } });
    await assert.rejects(
      svc.searchNearby({ userId: "u2", body: { campusSlug: "utt-demo", category: "food" } }),
      (err) => err.status === 429 && err.code === "GOOGLE_PLACES_DAILY_QUOTA_REACHED",
    );
    assert.equal(calls, 6);
  }
});
