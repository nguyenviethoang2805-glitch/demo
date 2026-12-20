import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../../apiClient.js";
import "../../app.js";

const {
  budgetMatches,
  distanceMatches,
  filterAndSortPlaces,
  formatPrice,
  formatDistance,
  formatRating,
  formatReviews,
  formatOpenStatus,
  formatHours,
  formatAddress,
  hasValidCoords,
  buildMapsUrl,
  CampusDirectory,
  PlannerStore,
  PlanSyncCoordinator,
} = globalThis.UNIGO_APP_INTERNALS;

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- P1.07: Null preservation, boundary filtering, sorting, coordinates ---
test("P1.07 budget boundary checks (34.999 / 35.000 / 70.000 / 70.001 / 150.000 / 150.001) and null exclusion", () => {
  assert.equal(budgetMatches(34999, "under35"), true);
  assert.equal(budgetMatches(35000, "under35"), false);

  assert.equal(budgetMatches(34999, "35to70"), false);
  assert.equal(budgetMatches(35000, "35to70"), true);
  assert.equal(budgetMatches(70000, "35to70"), true);
  assert.equal(budgetMatches(70001, "35to70"), false);

  assert.equal(budgetMatches(70000, "70to150"), false);
  assert.equal(budgetMatches(70001, "70to150"), true);
  assert.equal(budgetMatches(150000, "70to150"), true);
  assert.equal(budgetMatches(150001, "70to150"), false);

  assert.equal(budgetMatches(150000, "over150"), false);
  assert.equal(budgetMatches(150001, "over150"), true);

  // Unknown price (null) must NOT match any numeric budget filter
  for (const filter of ["under35", "35to70", "70to150", "over150"]) {
    assert.equal(budgetMatches(null, filter), false);
    assert.equal(budgetMatches(undefined, filter), false);
  }
  assert.equal(budgetMatches(null, ""), true);
});

test("P1.07 null values sort NULLS LAST, are excluded from open/distance filters, and never produce (0,0) coords", () => {
  const samplePlaces = [
    {
      id: "1",
      name: "Quán chưa cập nhật",
      category: "Ăn uống",
      price: null,
      distance: null,
      rating: null,
      reviewsCount: null,
      open: null,
      hours: null,
      address: null,
      lat: null,
      lng: null,
      tags: [],
    },
    {
      id: "2",
      name: "Quán đóng cửa gần nhất",
      category: "Ăn uống",
      price: 30000,
      distance: 0.4,
      rating: 4.1,
      reviewsCount: 15,
      open: false,
      hours: "08:00 - 20:00",
      address: "Triều Khúc",
      lat: 20.985,
      lng: 105.799,
      tags: [],
    },
    {
      id: "3",
      name: "Quán đang mở giá cao",
      category: "Ăn uống",
      price: 85000,
      distance: 1.2,
      rating: 4.9,
      reviewsCount: 40,
      open: true,
      hours: "07:00 - 22:00",
      address: "Nguyễn Trãi",
      lat: 20.99,
      lng: 105.8,
      tags: [],
    },
    {
      id: "4",
      name: "Quán chờ duyệt",
      category: "Ăn uống",
      price: 20000,
      distance: 0.1,
      rating: 5.0,
      open: true,
      moderationStatus: "pending",
      tags: [],
    },
  ];

  // Pending place excluded everywhere
  const nearest = filterAndSortPlaces(samplePlaces, { sort: "near" });
  assert.deepEqual(nearest.map((p) => p.id), ["2", "3", "1"]); // null distance last

  const cheapest = filterAndSortPlaces(samplePlaces, { sort: "cheap" });
  assert.deepEqual(cheapest.map((p) => p.id), ["2", "3", "1"]); // null price last

  const topRated = filterAndSortPlaces(samplePlaces, { sort: "rating" });
  assert.deepEqual(topRated.map((p) => p.id), ["3", "2", "1"]); // null rating last

  // "Đang mở cửa" must only include open === true (not null, not false)
  const openOnly = filterAndSortPlaces(samplePlaces, { sort: "open" });
  assert.deepEqual(openOnly.map((p) => p.id), ["3"]);

  // Unknown distance excluded from <= 1 km filter
  assert.equal(distanceMatches(null, "1"), false);
  const within1km = filterAndSortPlaces(samplePlaces, { distance: "1", sort: "near" });
  assert.deepEqual(within1km.map((p) => p.id), ["2"]);

  // Null-safe display labels
  assert.equal(formatPrice(null), "Chưa cập nhật");
  assert.equal(formatDistance(null), "Chưa cập nhật");
  assert.equal(formatRating(null), "Chưa cập nhật");
  assert.equal(formatReviews(null), "Chưa cập nhật");
  assert.equal(formatOpenStatus(null).label, "Chưa cập nhật");
  assert.equal(formatHours(null), "Chưa cập nhật");
  assert.equal(formatAddress(null), "Chưa cập nhật");

  // Coordinates & Google Maps URL safety
  assert.equal(hasValidCoords(samplePlaces[0]), false);
  assert.equal(hasValidCoords(samplePlaces[1]), true);
  const fallbackMapsUrl = buildMapsUrl(samplePlaces[0]);
  assert.doesNotMatch(fallbackMapsUrl, /null|0,0/i);
});

// --- P1.08: Planner preservation across filters ---
test("P1.08 selecting A, filtering so A disappears, adding B, and reloading preserves BOTH A and B with accurate total", () => {
  const store = new PlannerStore();
  const directory = new CampusDirectory();
  directory.applyApiCampuses([
    { id: 10, slug: "utt-demo", name: "Đại học Công nghệ Giao thông Vận tải (UTT)" },
  ]);

  const placeA = {
    id: "101",
    campusId: "10",
    name: "Cơm tấm A",
    category: "Ăn uống",
    price: 45000,
    address: "54 Triều Khúc",
    photoUrl: null,
  };
  const placeB = {
    id: "102",
    campusId: "10",
    name: "Trà sữa B",
    category: "Cà phê",
    price: 35000,
    address: "60 Triều Khúc",
    photoUrl: null,
  };

  // Step 1: User selects A while viewing Food
  store.addPlace("utt-demo", placeA);

  // Step 2: Filter switches to Cafe -> livePlaces only has B (A is hidden!)
  const filteredLivePlaces = [placeB];
  store.addPlace("utt-demo", placeB);

  // Step 3: Planner summary & sync payload MUST keep BOTH A and B!
  const summary = store.calculateSummary("utt-demo", filteredLivePlaces);
  assert.deepEqual(summary.chosen.map((p) => p.id), ["101", "102"]);
  // (45000 + 35000) * 2 people = 160000 meal; 12000 * 2 = 24000 travel; total = 184000; perPerson = 92000
  assert.equal(summary.meal, 160000);
  assert.equal(summary.travel, 24000);
  assert.equal(summary.total, 184000);
  assert.equal(summary.perPerson, 92000);

  const built = store.buildSyncPayload("utt-demo", "10");
  assert.equal(built.ok, true);
  assert.deepEqual(built.payload.items, [
    { placeId: "101", estimatedPricePerPerson: 45000 },
    { placeId: "102", estimatedPricePerPerson: 35000 },
  ]);

  // Step 4: Simulate reload restoring from backend plan response
  const reloadedStore = new PlannerStore();
  reloadedStore.hydrateFromServerPlans(
    [
      {
        id: "700",
        campusId: "10",
        title: "Kèo đi chơi",
        peopleCount: 2,
        targetBudgetPerPerson: 150000,
        transportCostPerPerson: 12000,
        items: [
          { placeId: "101", placeName: "Cơm tấm A", category: "food", estimatedPricePerPerson: "45000", avgPrice: "45000" },
          { placeId: "102", placeName: "Trà sữa B", category: "cafe", estimatedPricePerPerson: "35000", avgPrice: "35000" },
        ],
      },
    ],
    directory,
  );
  const reloadedSummary = reloadedStore.calculateSummary("utt-demo", []);
  assert.deepEqual(reloadedSummary.chosen.map((p) => p.id), ["101", "102"]);
  assert.equal(reloadedSummary.total, 184000);
  // Restored places must preserve null for unknown distance/rating/open/photoUrl (P1.07)
  assert.equal(reloadedSummary.chosen[0].distance, null);
  assert.equal(reloadedSummary.chosen[0].open, null);
  assert.equal(reloadedSummary.chosen[0].rating, null);
  assert.equal(reloadedSummary.chosen[0].photoUrl, null);
});

test("P1.08 refuses partial PATCH on unresolved place IDs and only sends items:[] on explicit user clear", () => {
  const store = new PlannerStore();
  const plan = store.getPlan("utt-demo");
  plan.planId = "500";
  plan.serverItemCount = 2;
  plan.selectedIds.push("101", "999");
  plan.selectedPlacesById.set("101", { id: "101", name: "Quán 101", price: 40000 });
  // Intentionally missing "999" from selectedPlacesById

  const unresolved = store.buildSyncPayload("utt-demo", "10");
  assert.equal(unresolved.ok, false);
  assert.equal(unresolved.reason, "unresolved_items");
  assert.deepEqual(unresolved.unresolvedIds, ["999"]);

  // Unintentional empty state without explicitClear must be blocked when serverItemCount > 0
  plan.selectedIds = [];
  plan.selectedPlacesById.clear();
  plan.explicitClear = false;
  const blockedClear = store.buildSyncPayload("utt-demo", "10");
  assert.equal(blockedClear.ok, false);
  assert.equal(blockedClear.reason, "prevented_unintentional_clear");

  // Explicit clear allows sending items: []
  store.addPlace("utt-demo", { id: "101", name: "Quán 101", price: 40000 });
  store.clearPlan("utt-demo");
  const explicitClear = store.buildSyncPayload("utt-demo", "10");
  assert.equal(explicitClear.ok, true);
  assert.deepEqual(explicitClear.payload.items, []);
});

// --- P1.09: Non-consecutive campus IDs & per-campus plan isolation ---
test("P1.09 maps non-consecutive campus IDs by slug, blocks guessed IDs on failure, and isolates plans per campus", async () => {
  const directory = new CampusDirectory();
  // Before API loads -> must return null (never guessed 1..4)
  assert.equal(directory.getIdBySlug("utt-demo"), null);
  assert.equal(directory.getIdBySlug("hust"), null);

  // Non-consecutive DB IDs: 10, 25, 40, 55
  directory.applyApiCampuses([
    { id: 10, slug: "utt-demo", name: "Đại học Công nghệ Giao thông Vận tải (UTT)", latitude: 20.9841, longitude: 105.7982 },
    { id: 25, slug: "hust", name: "Đại học Bách khoa Hà Nội", latitude: 21.0055, longitude: 105.8435 },
    { id: 40, slug: "neu", name: "Đại học Kinh tế Quốc dân (NEU)", latitude: 20.9997, longitude: 105.8434 },
    { id: 55, slug: "thuong-mai", name: "Đại học Thương mại", latitude: 21.0364, longitude: 105.7751 },
  ]);

  assert.equal(directory.getIdBySlug("utt-demo"), "10");
  assert.equal(directory.getIdBySlug("hust"), "25");
  assert.equal(directory.getIdBySlug("neu"), "40");
  assert.equal(directory.getIdBySlug("thuong-mai"), "55");
  assert.equal(directory.getSlugById("40"), "neu");

  // Hydrate server plans -> latest plan is at NEU (campusId 40)
  const store = new PlannerStore();
  const { latestCampusSlug } = store.hydrateFromServerPlans(
    [
      {
        id: "902",
        campusId: "40",
        peopleCount: 4,
        targetBudgetPerPerson: 200000,
        transportCostPerPerson: 10000,
        items: [{ placeId: "401", placeName: "Lẩu NEU", category: "food", estimatedPricePerPerson: "120000" }],
      },
      {
        id: "901",
        campusId: "10",
        peopleCount: 2,
        targetBudgetPerPerson: 150000,
        transportCostPerPerson: 12000,
        items: [{ placeId: "101", placeName: "Cơm UTT", category: "food", estimatedPricePerPerson: "35000" }],
      },
    ],
    directory,
  );
  assert.equal(latestCampusSlug, "neu");
  assert.equal(store.getPlan("neu").planId, "902");
  assert.equal(store.getPlan("utt-demo").planId, "901");
  assert.equal(store.getPlan("hust").planId, null);

  // Switching to HUST and adding a place MUST POST a new plan for campusId "25", NEVER PATCH plan "902" or "901"!
  const requests = [];
  const fakeApi = {
    isAuthenticated: true,
    createPlan: async (payload) => {
      requests.push({ method: "POST", payload });
      return { data: { id: "903", ...payload } };
    },
    updatePlan: async (planId, payload) => {
      requests.push({ method: "PATCH", planId, payload });
      return { data: { id: planId, ...payload } };
    },
  };
  const coordinator = new PlanSyncCoordinator({
    apiClient: fakeApi,
    plannerStore: store,
    campusDirectory: directory,
    debounceMs: 20,
  });
  coordinator.bumpSession({ id: "user-1" });
  coordinator.setReadiness({ campusesReady: true, accountReady: true });

  store.addPlace("hust", { id: "251", campusId: "25", name: "Phở Bách Khoa", price: 40000 });
  await coordinator.syncNow("hust");

  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[0].payload.campusId, "25");
  assert.equal(store.getPlan("hust").planId, "903");
  assert.equal(store.getPlan("neu").planId, "902");
  assert.equal(store.getPlan("utt-demo").planId, "901");

  // If campuses fail to load, never send guessed campusId
  directory.markLoadFailed(new Error("Network down"));
  assert.equal(directory.getIdBySlug("utt-demo"), null);
  const blocked = await coordinator.syncNow("utt-demo");
  assert.equal(blocked.skipped, true);
  assert.equal(blocked.reason, "missing_campus_id");
});

// --- P1.10: Async write race conditions, debounce cancellation, serialization & retry ---
test("P1.10 logout within 350ms cancels debounce timer and never writes A's plan into B's account", async () => {
  const directory = new CampusDirectory();
  directory.applyApiCampuses([{ id: 10, slug: "utt-demo", name: "UTT" }]);
  const store = new PlannerStore();
  const writes = [];
  const fakeApi = {
    isAuthenticated: true,
    createPlan: async (payload) => {
      writes.push({ type: "POST", payload });
      return { data: { id: "1" } };
    },
    updatePlan: async (planId, payload) => {
      writes.push({ type: "PATCH", planId, payload });
      return { data: { id: planId } };
    },
  };

  const coordinator = new PlanSyncCoordinator({
    apiClient: fakeApi,
    plannerStore: store,
    campusDirectory: directory,
    debounceMs: 80,
  });

  // User A logs in and schedules a debounced sync
  coordinator.bumpSession({ id: "user-A" });
  coordinator.setReadiness({ campusesReady: true, accountReady: true });
  store.addPlace("utt-demo", { id: "101", campusId: "10", name: "Quán A", price: 40000 });
  coordinator.scheduleSync("utt-demo");

  // Within debounce window: A logs out -> B logs in
  await sleep(25);
  fakeApi.isAuthenticated = false;
  coordinator.bumpSession(null);
  store.resetAll();

  fakeApi.isAuthenticated = true;
  coordinator.bumpSession({ id: "user-B" });
  coordinator.setReadiness({ campusesReady: true, accountReady: true });

  await sleep(120);
  assert.equal(writes.length, 0);
  assert.equal(store.getPlan("utt-demo").selectedIds.length, 0);
});

test("P1.10 campus switch cancels pending debounce timer", async () => {
  const directory = new CampusDirectory();
  directory.applyApiCampuses([
    { id: 10, slug: "utt-demo", name: "UTT" },
    { id: 25, slug: "hust", name: "HUST" },
  ]);
  const store = new PlannerStore();
  let calls = 0;
  const fakeApi = {
    isAuthenticated: true,
    createPlan: async () => {
      calls += 1;
      return { data: { id: "1" } };
    },
    updatePlan: async () => {
      calls += 1;
      return { data: { id: "1" } };
    },
  };

  const coordinator = new PlanSyncCoordinator({
    apiClient: fakeApi,
    plannerStore: store,
    campusDirectory: directory,
    debounceMs: 60,
  });
  coordinator.bumpSession({ id: "user-A" });
  coordinator.setReadiness({ campusesReady: true, accountReady: true });

  store.addPlace("utt-demo", { id: "101", campusId: "10", name: "Quán UTT", price: 35000 });
  coordinator.scheduleSync("utt-demo");
  await sleep(15);
  coordinator.onCampusSwitch();
  await sleep(100);
  assert.equal(calls, 0);
});

test("P1.10 out-of-order slow network response from user A is discarded after switching to user B", async () => {
  const directory = new CampusDirectory();
  directory.applyApiCampuses([{ id: 10, slug: "utt-demo", name: "UTT" }]);
  const store = new PlannerStore();
  const slowPostA = deferred();

  const fakeApi = {
    isAuthenticated: true,
    createPlan: async (payload) => {
      if (payload.items[0]?.placeId === "101") return slowPostA.promise;
      return { data: { id: "plan-B" } };
    },
    updatePlan: async (planId) => ({ data: { id: planId } }),
  };

  const coordinator = new PlanSyncCoordinator({
    apiClient: fakeApi,
    plannerStore: store,
    campusDirectory: directory,
    debounceMs: 10,
  });

  // User A starts slow POST
  coordinator.bumpSession({ id: "user-A" });
  coordinator.setReadiness({ campusesReady: true, accountReady: true });
  store.addPlace("utt-demo", { id: "101", campusId: "10", name: "Quán A", price: 40000 });
  const pendingA = coordinator.syncNow("utt-demo");

  // While A's request is still in flight, A logs out and B logs in
  coordinator.bumpSession(null);
  store.resetAll();
  coordinator.bumpSession({ id: "user-B" });
  coordinator.setReadiness({ campusesReady: true, accountReady: true });

  // A's slow POST resolves AFTER B is logged in -> MUST be discarded!
  slowPostA.resolve({ data: { id: "plan-A-stale" } });
  const resultA = await pendingA;
  assert.equal(resultA.skipped, true);
  assert.equal(resultA.reason, "stale_response_discarded");
  assert.equal(store.getPlan("utt-demo").planId, null);
});

test("P1.10 serializes POST/PATCH per (userId, campusId) so POST runs at most once, and preserves dirty state on failure for retry", async () => {
  const directory = new CampusDirectory();
  directory.applyApiCampuses([{ id: 10, slug: "utt-demo", name: "UTT" }]);
  const store = new PlannerStore();
  const firstPostGate = deferred();
  const ops = [];
  let shouldFailNext = false;

  const fakeApi = {
    isAuthenticated: true,
    createPlan: async (payload) => {
      ops.push({ method: "POST", items: payload.items.map((i) => i.placeId) });
      return firstPostGate.promise;
    },
    updatePlan: async (planId, payload) => {
      ops.push({ method: "PATCH", planId, items: payload.items.map((i) => i.placeId) });
      if (shouldFailNext) {
        shouldFailNext = false;
        throw new Error("Tạm thời không lưu được");
      }
      return { data: { id: planId } };
    },
  };

  const coordinator = new PlanSyncCoordinator({
    apiClient: fakeApi,
    plannerStore: store,
    campusDirectory: directory,
    debounceMs: 10,
  });
  coordinator.bumpSession({ id: "user-A" });
  coordinator.setReadiness({ campusesReady: true, accountReady: true });

  // First edit triggers POST
  store.addPlace("utt-demo", { id: "101", campusId: "10", name: "Quán 1", price: 30000 });
  const firstSync = coordinator.syncNow("utt-demo");

  // Second edit while POST is still in flight must NOT trigger a second POST!
  store.addPlace("utt-demo", { id: "102", campusId: "10", name: "Quán 2", price: 40000 });
  const secondSync = coordinator.syncNow("utt-demo");

  firstPostGate.resolve({ data: { id: "777" } });
  await Promise.all([firstSync, secondSync]);

  assert.equal(ops.length, 2);
  assert.equal(ops[0].method, "POST");
  assert.deepEqual(ops[0].items, ["101"]);
  assert.equal(ops[1].method, "PATCH");
  assert.equal(ops[1].planId, "777");
  assert.deepEqual(ops[1].items, ["101", "102"]);
  assert.equal(store.getPlan("utt-demo").dirty, false);

  // Simulate save failure -> keeps dirty state + syncError for Retry button
  shouldFailNext = true;
  store.addPlace("utt-demo", { id: "103", campusId: "10", name: "Quán 3", price: 50000 });
  const failed = await coordinator.syncNow("utt-demo");
  assert.equal(failed.ok, false);
  assert.equal(store.getPlan("utt-demo").dirty, true);
  assert.equal(store.getPlan("utt-demo").syncError, "Tạm thời không lưu được");

  // Retry succeeds -> clears dirty state + syncError
  const retried = await coordinator.syncNow("utt-demo");
  assert.equal(retried.ok, true);
  assert.equal(store.getPlan("utt-demo").dirty, false);
  assert.equal(store.getPlan("utt-demo").syncError, null);
});

// --- P0.03 / P1.06 / P1.09: HTML & Frontend static contract checks ---
test("P0.03 / P1.06 / P1.09 index.html script order, UTT label, slug options, and zero Nominatim calls", () => {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
  const appSource = readFileSync(new URL("../../app.js", import.meta.url), "utf8");
  const clientSource = readFileSync(new URL("../../apiClient.js", import.meta.url), "utf8");

  // Script order: apiClient.js before app.js
  const apiScriptIdx = html.indexOf('<script src="apiClient.js"></script>');
  const appScriptIdx = html.indexOf('<script src="app.js"></script>');
  assert.ok(apiScriptIdx !== -1 && appScriptIdx !== -1 && apiScriptIdx < appScriptIdx);

  // UTT label includes "Công nghệ" and options use slugs instead of hardcoded 1..4
  assert.match(html, /Đại học Công nghệ Giao thông Vận tải \(UTT\)/);
  for (const slug of ["utt-demo", "hust", "neu", "thuong-mai"]) {
    assert.ok(html.includes(`value="${slug}"`), `missing campus option value="${slug}"`);
  }
  assert.doesNotMatch(html, /<option value="[1-4]"/);

  // Retry buttons & inline auth error present in UI
  assert.ok(html.includes('id="retry-places"'));
  assert.ok(html.includes('id="retry-plan-sync"'));
  assert.ok(html.includes('id="auth-error"'));

  // P1.06: No Nominatim API requests or fabricated fallback places anywhere in frontend JS
  assert.doesNotMatch(appSource, /nominatim\.openstreetmap\.org|queryNominatim|classifyNominatimItem|mapNominatimResults|loadNominatim|fallbackPlaces|UNIGO_CATEGORY_PHOTOS/i);
  assert.doesNotMatch(clientSource, /nominatim\.openstreetmap\.org|loadNominatim|fallbackPlaces|dispatchEvent|npm\.cmd/i);

  // Modern Web Guidance UI hygiene: no AI-slop widgets, kbd shortcut badge, footer slogan, or Unicode dingbats
  assert.doesNotMatch(html, /Made for student life|<kbd>|weather-chip|Hà Nội hôm nay|planner-tip|tiết kiệm hơn 20%|live-dot/i);
  assert.doesNotMatch(html, /[✦♨☕♧◉♫✳♙⌖⌄↺▤⌕♥]/);
  assert.doesNotMatch(appSource, /[✦♨☕♧◉♫✳♙⌖⌄↺▤⌕♥]/);
  assert.ok(html.includes('<button class="load-more" id="load-more" type="button" hidden>'));
  assert.ok(html.includes('id="ico-pin"') && html.includes('href="#ico-pin"'));

  // Dark mode + Settings + Header button order (account -> settings -> theme-toggle)
  assert.ok(html.includes('<meta name="color-scheme" content="light dark" />'));
  const accountIdx = html.indexOf('id="account-button"');
  const settingsIdx = html.indexOf('id="settings-button"');
  const themeIdx = html.indexOf('id="theme-toggle"');
  assert.ok(accountIdx > 0 && settingsIdx > accountIdx && themeIdx > settingsIdx);
  for (const id of ["setting-theme", "setting-font-grid", "setting-scale", "setting-density", "setting-show-tags", "setting-reduce-motion", "settings-reset"]) {
    assert.ok(html.includes(`id="${id}"`), `missing settings control #${id}`);
  }

  // Real dish-aware illustrative photos return valid HTTPS Unsplash URLs
  const {
    resolveIllustrativePhoto,
    filterGooglePlacesResults,
    validateGoogleMapsUriClient,
    formatGoogleOpenNow,
  } = globalThis.UNIGO_APP_INTERNALS;
  const phoPhoto = resolveIllustrativePhoto({ name: "Phở Bò Góc Tạ Quang Bửu", category: "Ăn uống", tags: ["phở bò"] });
  const cafePhoto = resolveIllustrativePhoto({ name: "Chạm Coffee & Chill", category: "Cà phê", tags: ["cà phê muối"] });
  const cinemaPhoto = resolveIllustrativePhoto({ name: "Rạp Beta Cineplex", category: "Giải trí", tags: ["xem phim"] });
  assert.match(phoPhoto, /^https:\/\/images\.unsplash\.com\/photo-/);
  assert.match(cafePhoto, /^https:\/\/images\.unsplash\.com\/photo-/);
  assert.match(cinemaPhoto, /^https:\/\/images\.unsplash\.com\/photo-/);
  assert.notEqual(phoPhoto, cafePhoto);
  assert.notEqual(cafePhoto, cinemaPhoto);

  // Google Places dedicated UI & isolation checks (no direct browser key or places.googleapis.com call)
  assert.ok(html.includes('id="google-places-open"'));
  assert.ok(html.includes('id="google-places-backdrop"'));
  assert.ok(html.includes("Theo Google Maps"));
  assert.ok(html.includes("https://maps.google.com/help/terms_maps/"));
  assert.ok(html.includes("https://policies.google.com/privacy"));
  assert.doesNotMatch(html, /places\.googleapis\.com|maps\.googleapis\.com|AIza[0-9A-Za-z_-]{20,}/);
  assert.doesNotMatch(appSource, /places\.googleapis\.com|maps\.googleapis\.com|AIza[0-9A-Za-z_-]{20,}/);
  assert.doesNotMatch(clientSource, /places\.googleapis\.com|maps\.googleapis\.com|AIza[0-9A-Za-z_-]{20,}/);

  // Operational + openNow filtering rules
  const filteredAll = filterGooglePlacesResults([
    { googlePlaceId: "1", name: "Open", businessStatus: "OPERATIONAL", openNow: true },
    { googlePlaceId: "2", name: "ClosedNow", businessStatus: "OPERATIONAL", openNow: false },
    { googlePlaceId: "3", name: "UnknownHours", businessStatus: "OPERATIONAL", openNow: null },
    { googlePlaceId: "4", name: "TempClosed", businessStatus: "CLOSED_TEMPORARILY", openNow: false },
  ]);
  assert.deepEqual(filteredAll.map((x) => x.googlePlaceId), ["1", "2", "3"]);
  const filteredOpenOnly = filterGooglePlacesResults(filteredAll, { openOnly: true });
  assert.deepEqual(filteredOpenOnly.map((x) => x.googlePlaceId), ["1"]);
  assert.equal(formatGoogleOpenNow(true).label, "Đang mở");
  assert.equal(formatGoogleOpenNow(false).label, "Đang đóng cửa");
  assert.equal(formatGoogleOpenNow(null).label, "Chưa rõ giờ mở");
  assert.equal(validateGoogleMapsUriClient("https://maps.google.com/?cid=10"), "https://maps.google.com/?cid=10");
  assert.equal(validateGoogleMapsUriClient("http://maps.google.com/?cid=10"), null);
  assert.equal(validateGoogleMapsUriClient("https://example.com/maps"), null);
});
