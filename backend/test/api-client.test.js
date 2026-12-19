import test from "node:test";
import assert from "node:assert/strict";
import "../../apiClient.js";

const UniGoApiClient = globalThis.UniGoApiClient;

test("places prefer backend and normalize PostgreSQL API objects for the current UI", async () => {
  let requestUrl;
  let requestOptions;
  const client = new UniGoApiClient({
    baseUrl: "http://localhost:3000/api/",
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return new Response(JSON.stringify({
        data: [{
          id: "25",
          name: "Quán cà phê",
          category: "cafe",
          avgPrice: "38000",
          distanceKm: "0.5",
          tags: ["Matcha"],
          latitude: "21.03",
          longitude: "105.78",
        }],
      }), { status: 200, headers: { "content-type": "application/json" } });
    },
  });

  const result = await client.loadPlaces({ campusId: 1, category: "cafe" });
  assert.equal(result.source, "api");
  assert.equal(result.places[0].id, "25");
  assert.equal(result.places[0].category, "Cà phê");
  assert.equal(result.places[0].price, 38000);
  assert.equal(result.places[0].distance, 0.5);
  assert.equal(requestUrl, "http://localhost:3000/api/places?campusId=1&category=cafe");
  assert.equal(requestOptions.credentials, "include");
});

test("API client uses the same loopback hostname as the frontend for auth cookies", () => {
  const originalLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { hostname: "127.0.0.1" },
  });

  try {
    const client = new UniGoApiClient({ fetchImpl: async () => new Response(null, { status: 204 }) });
    assert.equal(client.baseUrl, "http://127.0.0.1:3000/api");
  } finally {
    if (originalLocation) Object.defineProperty(globalThis, "location", originalLocation);
    else delete globalThis.location;
  }
});

test("offline mode falls back to static places and caches Nominatim results", async () => {
  const store = new Map();
  const originalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  const filters = { campusIndex: 9001, category: "Cà phê", q: "api-client-cache-test" };
  const staticPlace = { id: "static-1", name: "Quán mẫu" };
  const nominatimPlace = { id: "nom-1", name: "Quán OSM" };
  let loaderCalls = 0;
  const fetchImpl = async () => {
    throw new TypeError("Backend is unavailable.");
  };

  try {
    const firstClient = new UniGoApiClient({ fetchImpl });
    const first = await firstClient.loadPlaces(filters, {
      fallbackPlaces: [staticPlace],
      loadNominatim: async () => {
        loaderCalls += 1;
        return [nominatimPlace];
      },
    });
    const secondClient = new UniGoApiClient({ fetchImpl });
    const second = await secondClient.loadPlaces(filters, {
      fallbackPlaces: [staticPlace],
      loadNominatim: async () => {
        loaderCalls += 1;
        return [];
      },
    });

    assert.equal(first.source, "nominatim");
    assert.equal(second.source, "cache");
    assert.equal(loaderCalls, 1);
    assert.deepEqual(second.places.map((place) => place.id), ["static-1", "nom-1"]);
  } finally {
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
  }
});

test("API connection errors explain how to start the backend", async () => {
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
      assert.match(error.message, /khởi động PostgreSQL và backend/);
      return true;
    },
  );
});

test("authenticated client sends login and combo requests with cookies", async () => {
  const calls = [];
  const store = new Map();
  const originalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  const client = new UniGoApiClient({
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/auth/login")) {
        return new Response(JSON.stringify({ user: { id: "7", displayName: "Sinh viên" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      const data = url.includes("/combo")
        ? [{
          title: "Kèo vừa ví",
          estimatedTotalPerPerson: 57000,
          places: [{ id: "1", name: "Quán ăn", category: "food", avgPrice: "45000" }],
        }]
        : [];
      return new Response(JSON.stringify({ data }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });

  try {
    await client.login({ email: "sv@example.com", password: "pass1234" });
    const response = await client.getCombos({ campusId: 1, people: 3, budgetPerPerson: 150000 });
    assert.equal(client.isAuthenticated, true);
    assert.equal(response.data[0].places[0]._source, "api");
    assert.equal(response.data[0].places[0].category, "Ăn uống");
    assert.equal(calls[0].options.credentials, "include");
    assert.equal(calls[1].url, "http://localhost:3000/api/combo?campusId=1&people=3&budgetPerPerson=150000");
    assert.equal(client.saveGuestState("guest", { favorites: ["1"] }), false);
    assert.equal(store.has("guest"), false);
  } finally {
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
  }
});
