import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import jwt from "jsonwebtoken";
import pg from "pg";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const JWT_SECRET = "unigo-integration-test-secret-at-least-32-bytes-long";
const RENDER_ORIGIN = "https://unigo-staging.onrender.com";
const EXTRA_ORIGIN = "https://portal.unigo.example";

function findPostgresBinDir() {
  const pathEntries = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  const candidates = [
    process.env.PG_BIN_DIR,
    "C:\\Program Files\\PostgreSQL\\16\\bin",
    "C:\\Program Files\\PostgreSQL\\17\\bin",
    "/usr/lib/postgresql/16/bin",
    "/usr/lib/postgresql/17/bin",
    ...pathEntries,
  ].filter(Boolean);

  const ext = process.platform === "win32" ? ".exe" : "";
  for (const dir of candidates) {
    const shareBki = path.resolve(dir, "..", "share", "postgres.bki");
    if (
      fs.existsSync(path.join(dir, `initdb${ext}`)) &&
      fs.existsSync(path.join(dir, `pg_ctl${ext}`)) &&
      fs.existsSync(shareBki)
    ) {
      return dir;
    }
  }
  throw new Error(
    "Could not locate PostgreSQL server binaries (initdb, pg_ctl, and share/postgres.bki). Set PG_BIN_DIR to a full PostgreSQL bin directory.",
  );
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function extractCookiePair(response) {
  const setCookies = response.headers.getSetCookie
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie")].filter(Boolean);
  const authHeader = setCookies.find((entry) => entry.startsWith("unigo_token="));
  assert.ok(authHeader, "Expected unigo_token Set-Cookie header");
  const pair = authHeader.split(";")[0];
  return { pair, rawHeader: authHeader };
}

function createTempPostgresCluster() {
  const pgBin = findPostgresBinDir();
  const ext = process.platform === "win32" ? ".exe" : "";
  const initdbBin = path.join(pgBin, `initdb${ext}`);
  const pgCtlBin = path.join(pgBin, `pg_ctl${ext}`);

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "unigo-pg-backend-"));
  const dataDir = path.join(tempRoot, "data");
  const logFile = path.join(tempRoot, "postgres.log");

  const cleanEnv = { ...process.env };
  delete cleanEnv.PGDATA;
  delete cleanEnv.PGHOST;
  delete cleanEnv.PGPORT;
  delete cleanEnv.PGDATABASE;
  delete cleanEnv.PGUSER;

  try {
    execFileSync(initdbBin, ["-D", dataDir, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--no-locale"], {
      env: cleanEnv,
      stdio: "pipe",
      windowsHide: true,
    });
  } catch (error) {
    fs.rmSync(tempRoot, { recursive: true, force: true });
    throw error;
  }

  return {
    tempRoot,
    dataDir,
    logFile,
    pgCtlBin,
    cleanEnv,
    stopped: false,
    start(port) {
      execFileSync(
        pgCtlBin,
        ["-D", dataDir, "-l", logFile, "-o", `-p ${port} -h 127.0.0.1 -c listen_addresses=127.0.0.1`, "start", "-w"],
        { env: cleanEnv, stdio: "ignore", windowsHide: true },
      );
      this.stopped = false;
    },
    stop() {
      if (this.stopped) return;
      try {
        execFileSync(pgCtlBin, ["-D", dataDir, "-m", "immediate", "stop", "-w"], {
          env: cleanEnv,
          stdio: "ignore",
          windowsHide: true,
        });
      } catch {
        // Cluster may already be stopped.
      }
      this.stopped = true;
    },
    cleanup() {
      this.stop();
      fs.rmSync(tempRoot, { recursive: true, force: true });
    },
  };
}

let cluster;
let pgPort;
let app;
let createApp;
let buildConfig;
let pool;
let server;
let baseUrl;
let seededData = {};

async function withServer(expressApp, fn) {
  const srv = expressApp.listen(0);
  await new Promise((resolve) => srv.once("listening", resolve));
  const url = `http://127.0.0.1:${srv.address().port}`;
  try {
    await fn(url);
  } finally {
    await new Promise((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve())));
  }
}

before(async () => {
  pgPort = await getFreePort();
  cluster = createTempPostgresCluster();
  cluster.start(pgPort);

  const adminClient = new pg.Client({
    connectionString: `postgresql://postgres@127.0.0.1:${pgPort}/postgres`,
  });
  await adminClient.connect();
  try {
    await adminClient.query("CREATE DATABASE unigo_test");
    await adminClient.query("CREATE DATABASE unigo_empty");
  } finally {
    await adminClient.end();
  }

  const testDbUrl = `postgresql://postgres@127.0.0.1:${pgPort}/unigo_test`;
  const schemaClient = new pg.Client({ connectionString: testDbUrl });
  await schemaClient.connect();
  try {
    const schemaSql = fs.readFileSync(path.join(REPO_ROOT, "postgresql", "schema.sql"), "utf8");
    const mig1Sql = fs.readFileSync(path.join(REPO_ROOT, "postgresql", "migrations", "001_add_user_role.sql"), "utf8");
    const mig2Sql = fs.readFileSync(path.join(REPO_ROOT, "postgresql", "migrations", "002_add_osm_place_metadata.sql"), "utf8");
    await schemaClient.query(schemaSql);
    await schemaClient.query(mig1Sql);
    await schemaClient.query(mig2Sql);

    // Insert 4 campuses with explicit non-consecutive IDs: 10, 25, 40, 55.
    await schemaClient.query(`
      INSERT INTO campuses (id, name, slug, address, latitude, longitude)
      VALUES
        (10, 'Đại học Công nghệ Giao thông Vận tải (UTT)', 'utt-demo', '54 Triều Khúc, Hà Nội', 20.984105, 105.798244),
        (25, 'Đại học Bách khoa Hà Nội', 'hust', '1 Đại Cồ Việt, Hà Nội', 21.005527, 105.843593),
        (40, 'Đại học Kinh tế Quốc dân (NEU)', 'neu', '207 Giải Phóng, Hà Nội', 20.999746, 105.843497),
        (55, 'Đại học Thương mại', 'thuong-mai', '79 Hồ Tùng Mậu, Hà Nội', 21.036469, 105.775160)
    `);
    await schemaClient.query("SELECT setval(pg_get_serial_sequence('campuses', 'id'), 100)");

    // Insert places at campus 10 covering exact budget boundaries, NULL fields, seed sourceType, and pending moderation.
    const insertedPlaces = await schemaClient.query(`
      INSERT INTO places (
        campus_id, name, slug, category, address, latitude, longitude,
        avg_price, rating, reviews_count, is_open, opening_hours, tags,
        source_type, source_url, photo_url, moderation_status
      )
      VALUES
        (10, 'Quán Biên 34999', 'price-34999', 'food', 'Ngõ 54 Triều Khúc', 20.9850, 105.7990, 34999, 4.5, 10, TRUE, '08:00-22:00', ARRAY['cơm'], 'seed', NULL, 'https://example.com/p1.jpg', 'approved'),
        (10, 'Quán Biên 35000', 'price-35000', 'cafe', 'Ngõ 54 Triều Khúc', 20.9860, 105.7995, 35000, 4.7, 20, TRUE, '07:00-23:00', ARRAY['cà phê'], 'seed', NULL, 'https://example.com/p2.jpg', 'approved'),
        (10, 'Quán Biên 70000', 'price-70000', 'snack', 'Ngõ 54 Triều Khúc', 20.9870, 105.8000, 70000, 4.2, 5, TRUE, '09:00-21:00', ARRAY['ăn vặt'], 'user_submitted', NULL, NULL, 'approved'),
        (10, 'Quán Biên 70001', 'price-70001', 'food', 'Nguyễn Trãi', 20.9880, 105.8010, 70001, 4.4, 8, TRUE, '10:00-22:00', ARRAY['lẩu'], 'user_submitted', NULL, NULL, 'approved'),
        (10, 'Quán Biên 150000', 'price-150000', 'entertainment', 'Nguyễn Trãi', 20.9890, 105.8020, 150000, 4.6, 15, TRUE, '09:00-23:00', ARRAY['phim'], 'user_submitted', NULL, NULL, 'approved'),
        (10, 'Quán Biên 150001', 'price-150001', 'recreation', 'Nguyễn Xiển', 20.9900, 105.8030, 150001, 4.9, 30, TRUE, '09:00-22:00', ARRAY['leo núi'], 'user_submitted', NULL, NULL, 'approved'),
        (10, 'Quán Thiếu Dữ Liệu', 'null-fields-place', 'food', NULL, NULL, NULL, NULL, NULL, 0, NULL, NULL, ARRAY['chưa rõ'], 'openstreetmap', NULL, NULL, 'approved'),
        (10, 'Quán Chờ Duyệt', 'pending-place', 'food', 'Triều Khúc', 20.9845, 105.7985, 25000, 5.0, 0, TRUE, '08:00-20:00', ARRAY['pending'], 'openstreetmap', 'https://osm.org/node/1', NULL, 'pending'),
        (25, 'Cơm Bách Khoa', 'hust-place-1', 'food', 'Tạ Quang Bửu', 21.0060, 105.8440, 40000, 4.6, 12, TRUE, '08:00-21:00', ARRAY['cơm'], 'seed', NULL, NULL, 'approved'),
        (25, 'Cà Phê Bách Khoa', 'hust-place-2', 'cafe', 'Trần Đại Nghĩa', 21.0065, 105.8445, 35000, 4.8, 9, TRUE, '07:30-22:30', ARRAY['cà phê'], 'seed', NULL, NULL, 'approved')
      RETURNING id, slug
    `);
    for (const row of insertedPlaces.rows) {
      seededData[row.slug] = row.id;
    }
  } finally {
    await schemaClient.end();
  }

  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = testDbUrl;
  process.env.JWT_SECRET = JWT_SECRET;
  process.env.COOKIE_SECURE = "false";
  process.env.COOKIE_SAME_SITE = "lax";
  process.env.CORS_ORIGINS = EXTRA_ORIGIN;
  process.env.RENDER_EXTERNAL_URL = RENDER_ORIGIN;

  const [appModule, configModule, poolModule] = await Promise.all([
    import("../src/app.js"),
    import("../src/config.js"),
    import("../src/db/pool.js"),
  ]);
  app = appModule.app;
  createApp = appModule.createApp;
  buildConfig = configModule.buildConfig;
  pool = poolModule.pool;

  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
  if (pool) {
    await pool.end().catch(() => {});
  }
  if (cluster) {
    cluster.cleanup();
  }
});

test("static UI allowlist serves 200 with accurate MIME and blocks non-allowlist files & unknown API routes", async () => {
  const staticChecks = [
    ["/", "text/html"],
    ["/index.html", "text/html"],
    ["/styles.css", "text/css"],
    ["/apiClient.js", "javascript"],
    ["/app.js", "javascript"],
  ];
  for (const [route, mime] of staticChecks) {
    const res = await fetch(`${baseUrl}${route}`);
    assert.equal(res.status, 200, `${route} should be 200`);
    assert.ok((res.headers.get("content-type") || "").includes(mime));
  }

  for (const blocked of ["/package.json", "/.env", "/render.yaml", "/backend/src/config.js"]) {
    const res = await fetch(`${baseUrl}${blocked}`);
    assert.equal(res.status, 404, `${blocked} should be 404`);
  }

  const missingApi = await fetch(`${baseUrl}/api/nonexistent`);
  assert.equal(missingApi.status, 404);
  assert.ok((missingApi.headers.get("content-type") || "").includes("application/json"));
  const body = await missingApi.json();
  assert.equal(typeof body.error, "string");
});

test("liveness /api/health and readiness /api/ready reflect live DB and missing schema states", async () => {
  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok" });

  const ready = await fetch(`${baseUrl}/api/ready`);
  assert.equal(ready.status, 200);
  assert.deepEqual(await ready.json(), { status: "ready" });

  // Verify 503 when connected to a real PostgreSQL DB missing the UniGo schema.
  const emptyPool = new pg.Pool({
    connectionString: `postgresql://postgres@127.0.0.1:${pgPort}/unigo_empty`,
  });
  try {
    const unreadyApp = createApp({ queryPool: emptyPool });
    await withServer(unreadyApp, async (url) => {
      const res = await fetch(`${url}/api/ready`);
      assert.equal(res.status, 503);
      assert.deepEqual(await res.json(), {
        status: "not_ready",
        error: "Service is not ready.",
      });
    });
  } finally {
    await emptyPool.end();
  }
});

test("CORS accepts RENDER_EXTERNAL_URL & CORS_ORIGINS, rejects unauthorized origins, and omits localhost in production", async () => {
  const renderRes = await fetch(`${baseUrl}/api/health`, { headers: { origin: RENDER_ORIGIN } });
  assert.equal(renderRes.status, 200);
  assert.equal(renderRes.headers.get("access-control-allow-origin"), RENDER_ORIGIN);
  assert.equal(renderRes.headers.get("access-control-allow-credentials"), "true");

  const extraRes = await fetch(`${baseUrl}/api/health`, { headers: { origin: EXTRA_ORIGIN } });
  assert.equal(extraRes.status, 200);
  assert.equal(extraRes.headers.get("access-control-allow-origin"), EXTRA_ORIGIN);

  const evilRes = await fetch(`${baseUrl}/api/health`, { headers: { origin: "https://evil.example" } });
  assert.equal(evilRes.status, 403);

  const prodConfig = buildConfig({
    NODE_ENV: "production",
    DATABASE_URL: process.env.DATABASE_URL,
    JWT_SECRET,
    RENDER_EXTERNAL_URL: RENDER_ORIGIN,
  });
  const prodApp = createApp({ appConfig: prodConfig });
  await withServer(prodApp, async (url) => {
    const localBlocked = await fetch(`${url}/api/health`, {
      headers: { origin: "http://localhost:5500" },
    });
    assert.equal(localBlocked.status, 403);
  });
});

test("full auth flow: register 201 -> me 200 -> logout 204 -> me 401 -> login 200, duplicate 409, wrong password 401, expired token 401", async () => {
  const registerRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      displayName: "Sinh viên A",
      email: "StudentA@UniGo.vn",
      password: "Password123!",
    }),
  });
  assert.equal(registerRes.status, 201);
  const regBody = await registerRes.json();
  assert.equal(regBody.user.email, "studenta@unigo.vn");
  assert.equal(regBody.user.role, "student");
  const { pair: cookieA, rawHeader: regCookieHeader } = extractCookiePair(registerRes);
  assert.ok(regCookieHeader.includes("HttpOnly"));
  assert.ok(regCookieHeader.includes("Path=/"));
  assert.ok(/SameSite=Lax/i.test(regCookieHeader));

  // Duplicate email (case-insensitive) -> 409
  const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      displayName: "Sinh viên Trùng",
      email: "studenta@unigo.vn",
      password: "Password123!",
    }),
  });
  assert.equal(dupRes.status, 409);

  // /api/auth/me -> 200
  const meRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie: cookieA } });
  assert.equal(meRes.status, 200);
  const meBody = await meRes.json();
  assert.equal(meBody.user.id, regBody.user.id);

  // /api/auth/logout -> 204 and clears cookie
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: { cookie: cookieA },
  });
  assert.equal(logoutRes.status, 204);
  const { rawHeader: clearHeader } = extractCookiePair(logoutRes);
  assert.ok(clearHeader.includes("unigo_token=;"));
  assert.ok(clearHeader.includes("Path=/"));
  assert.ok(clearHeader.includes("HttpOnly"));

  // /api/auth/me after clearing cookie -> 401
  const meAfterLogout = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(meAfterLogout.status, 401);

  // Wrong password -> 401
  const wrongPwRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "studenta@unigo.vn", password: "WrongPassword!" }),
  });
  assert.equal(wrongPwRes.status, 401);

  // Correct login -> 200
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "studenta@unigo.vn", password: "Password123!" }),
  });
  assert.equal(loginRes.status, 200);
  const { pair: freshCookieA } = extractCookiePair(loginRes);
  const meAgain = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie: freshCookieA } });
  assert.equal(meAgain.status, 200);

  // Expired token -> 401
  const expiredToken = jwt.sign({}, JWT_SECRET, {
    subject: String(regBody.user.id),
    expiresIn: "-10s",
    issuer: "unigo-api",
    audience: "unigo-web",
  });
  const expiredRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { cookie: `unigo_token=${expiredToken}` },
  });
  assert.equal(expiredRes.status, 401);
});

test("non-consecutive campus IDs, exact budget boundaries, null fields & sorting, sourceType, and combo within budget", async () => {
  const campusesRes = await fetch(`${baseUrl}/api/campuses`);
  assert.equal(campusesRes.status, 200);
  const campusesBody = await campusesRes.json();
  const bySlug = new Map(campusesBody.data.map((c) => [c.slug, c]));
  assert.equal(bySlug.get("utt-demo").id, "10");
  assert.equal(bySlug.get("hust").id, "25");
  assert.equal(bySlug.get("neu").id, "40");
  assert.equal(bySlug.get("thuong-mai").id, "55");

  // Exact budget boundary checks on campus 10 (must also exclude NULL-price and pending places).
  const fetchSlugs = async (budgetRange) => {
    const res = await fetch(`${baseUrl}/api/places?campusId=10&budgetRange=${budgetRange}&sort=cheap`);
    assert.equal(res.status, 200);
    const body = await res.json();
    return body.data.map((p) => p.slug);
  };

  assert.deepEqual(await fetchSlugs("under35"), ["price-34999"]);
  assert.deepEqual(await fetchSlugs("35to70"), ["price-35000", "price-70000"]);
  assert.deepEqual(await fetchSlugs("70to150"), ["price-70001", "price-150000"]);
  assert.deepEqual(await fetchSlugs("over150"), ["price-150001"]);

  // Sorting cheap & nearest must place NULL-price / NULL-distance LAST, preserve exact nulls, include sourceType, and hide pending places.
  const cheapRes = await fetch(`${baseUrl}/api/places?campusId=10&sort=cheap`);
  assert.equal(cheapRes.status, 200);
  const cheapPlaces = (await cheapRes.json()).data;
  assert.ok(!cheapPlaces.some((p) => p.slug === "pending-place"), "Pending places must never appear publicly");
  assert.equal(cheapPlaces[0].slug, "price-34999");
  assert.equal(cheapPlaces[0].sourceType, "seed");
  const lastCheap = cheapPlaces.at(-1);
  assert.equal(lastCheap.slug, "null-fields-place");
  assert.equal(lastCheap.avgPrice, null);
  assert.equal(lastCheap.rating, null);
  assert.equal(lastCheap.distanceKm, null);
  assert.equal(lastCheap.open, null);
  assert.equal(lastCheap.isOpen, null);
  assert.equal(lastCheap.openingHours, null);
  assert.equal(lastCheap.address, null);
  assert.equal(lastCheap.photoUrl, null);
  assert.equal(lastCheap.sourceUrl, null);
  assert.equal(lastCheap.sourceType, "openstreetmap");

  const nearestRes = await fetch(`${baseUrl}/api/places?campusId=10&sort=nearest`);
  assert.equal(nearestRes.status, 200);
  const nearestPlaces = (await nearestRes.json()).data;
  assert.equal(nearestPlaces.at(-1).slug, "null-fields-place");

  // Combo within budget (12000 transport + food/snack + cafe <= 100000).
  const comboRes = await fetch(`${baseUrl}/api/combo?campusId=10&people=3&budgetPerPerson=100000`);
  assert.equal(comboRes.status, 200);
  const comboBody = await comboRes.json();
  assert.ok(comboBody.data.length > 0);
  for (const combo of comboBody.data) {
    assert.ok(combo.estimatedTotalPerPerson <= 100000);
    assert.equal(combo.estimatedGroupTotal, combo.estimatedTotalPerPerson * 3);
    assert.ok(!combo.places.some((p) => p.slug === "null-fields-place" || p.slug === "pending-place"));
  }
});

test("favorites, multi-campus plans, and strict User A vs User B isolation", async () => {
  const registerUser = async (displayName, email) => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName, email, password: "Password123!" }),
    });
    assert.equal(res.status, 201);
    return {
      user: (await res.json()).user,
      cookie: extractCookiePair(res).pair,
    };
  };

  const userA = await registerUser("User Alpha", "alpha@unigo.vn");
  const userB = await registerUser("User Beta", "beta@unigo.vn");
  const uttPlace1 = seededData["price-34999"];
  const uttPlace2 = seededData["price-35000"];
  const hustPlace1 = seededData["hust-place-1"];

  // Favorites add / get / list / remove for User A; User B stays isolated.
  const favAdd = await fetch(`${baseUrl}/api/favorites/${uttPlace1}`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie: userA.cookie },
    body: JSON.stringify({ isFavorite: true }),
  });
  assert.equal(favAdd.status, 200);
  assert.deepEqual(await favAdd.json(), { placeId: uttPlace1, isFavorite: true });

  const favListA = await fetch(`${baseUrl}/api/favorites`, { headers: { cookie: userA.cookie } });
  assert.equal((await favListA.json()).data.length, 1);

  const favListB = await fetch(`${baseUrl}/api/favorites`, { headers: { cookie: userB.cookie } });
  assert.equal((await favListB.json()).data.length, 0);

  const favDel = await fetch(`${baseUrl}/api/favorites/${uttPlace1}`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie: userA.cookie },
    body: JSON.stringify({ isFavorite: false }),
  });
  assert.equal(favDel.status, 200);
  assert.deepEqual(await favDel.json(), { placeId: uttPlace1, isFavorite: false });

  // Plans create / update across campuses (campus 10 and campus 25).
  const createPlan10 = await fetch(`${baseUrl}/api/plans`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: userA.cookie },
    body: JSON.stringify({
      campusId: "10",
      title: "Kèo UTT",
      peopleCount: 3,
      targetBudgetPerPerson: 120000,
      transportCostPerPerson: 10000,
      items: [{ placeId: uttPlace1, estimatedPricePerPerson: 34999 }],
    }),
  });
  assert.equal(createPlan10.status, 201);
  const plan10 = (await createPlan10.json()).data;
  assert.equal(plan10.campusId, "10");
  assert.equal(plan10.campusSlug, "utt-demo");
  assert.equal(plan10.items.length, 1);
  assert.equal(plan10.estimatedTotalPerPerson, 44999);

  // Update campus 10 plan to keep place 1 and add place 2.
  const patchPlan10 = await fetch(`${baseUrl}/api/plans/${plan10.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: userA.cookie },
    body: JSON.stringify({
      items: [
        { placeId: uttPlace1, estimatedPricePerPerson: 34999 },
        { placeId: uttPlace2, estimatedPricePerPerson: 35000 },
      ],
    }),
  });
  assert.equal(patchPlan10.status, 200);
  const updatedPlan10 = (await patchPlan10.json()).data;
  assert.equal(updatedPlan10.items.length, 2);
  assert.equal(updatedPlan10.estimatedTotalPerPerson, 79999);

  // Guard: changing campus without replacement items must return 400.
  const badCampusSwitch = await fetch(`${baseUrl}/api/plans/${plan10.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: userA.cookie },
    body: JSON.stringify({ campusId: "25" }),
  });
  assert.equal(badCampusSwitch.status, 400);

  // Guard: adding a campus-25 place into a campus-10 plan must return 400.
  const crossCampusItem = await fetch(`${baseUrl}/api/plans/${plan10.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: userA.cookie },
    body: JSON.stringify({ placeIds: [hustPlace1] }),
  });
  assert.equal(crossCampusItem.status, 400);

  // Create separate plan for campus 25.
  const createPlan25 = await fetch(`${baseUrl}/api/plans`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: userA.cookie },
    body: JSON.stringify({
      campusId: "25",
      title: "Kèo Bách Khoa",
      peopleCount: 2,
      transportCostPerPerson: 12000,
      placeIds: [hustPlace1],
    }),
  });
  assert.equal(createPlan25.status, 201);
  const plan25 = (await createPlan25.json()).data;
  assert.equal(plan25.campusId, "25");
  assert.equal(plan25.campusSlug, "hust");
  assert.equal(plan25.estimatedTotalPerPerson, 52000);

  // User A sees both campus plans; User B cannot list, read, or mutate User A's plans.
  const listA = await fetch(`${baseUrl}/api/plans`, { headers: { cookie: userA.cookie } });
  assert.equal((await listA.json()).data.length, 2);

  const listB = await fetch(`${baseUrl}/api/plans`, { headers: { cookie: userB.cookie } });
  assert.equal((await listB.json()).data.length, 0);

  const readB = await fetch(`${baseUrl}/api/plans/${plan10.id}`, { headers: { cookie: userB.cookie } });
  assert.equal(readB.status, 404);

  const patchB = await fetch(`${baseUrl}/api/plans/${plan10.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: userB.cookie },
    body: JSON.stringify({ title: "Hijack attempt" }),
  });
  assert.equal(patchB.status, 404);
});

test("pending reviews stay hidden publicly until approved by admin", async () => {
  const placeId = seededData["null-fields-place"];

  const regStudent = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ displayName: "Reviewer", email: "reviewer@unigo.vn", password: "Password123!" }),
  });
  assert.equal(regStudent.status, 201);
  const studentCookie = extractCookiePair(regStudent).pair;

  const regAdmin = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ displayName: "Admin", email: "admin@unigo.vn", password: "Password123!" }),
  });
  assert.equal(regAdmin.status, 201);
  const adminUser = (await regAdmin.json()).user;
  const adminCookie = extractCookiePair(regAdmin).pair;
  await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [adminUser.id]);

  // Student submits review -> pending
  const submitRes = await fetch(`${baseUrl}/api/places/${placeId}/reviews`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: studentCookie },
    body: JSON.stringify({ rating: 5, body: "Rất ngon và sạch sẽ" }),
  });
  assert.equal(submitRes.status, 201);
  const review = (await submitRes.json()).data;
  assert.equal(review.moderationStatus, "pending");

  // Pending review MUST NOT appear publicly or alter rating/reviews count yet.
  const detailBefore = await fetch(`${baseUrl}/api/places/${placeId}`);
  assert.equal(detailBefore.status, 200);
  const placeBefore = (await detailBefore.json()).data;
  assert.deepEqual(placeBefore.approvedReviews, []);
  assert.equal(placeBefore.rating, null);
  assert.equal(placeBefore.reviews, 0);

  // Non-admin cannot access moderation queue.
  const studentAdminTry = await fetch(`${baseUrl}/api/admin/reviews?status=pending`, {
    headers: { cookie: studentCookie },
  });
  assert.equal(studentAdminTry.status, 403);

  // Admin approves review -> now visible publicly and updates rating & reviews count.
  const pendingQueue = await fetch(`${baseUrl}/api/admin/reviews?status=pending`, {
    headers: { cookie: adminCookie },
  });
  assert.equal(pendingQueue.status, 200);
  assert.ok((await pendingQueue.json()).data.some((item) => item.id === review.id));

  const approveRes = await fetch(`${baseUrl}/api/admin/reviews/${review.id}/moderate`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: adminCookie },
    body: JSON.stringify({ status: "approved" }),
  });
  assert.equal(approveRes.status, 200);
  assert.equal((await approveRes.json()).data.moderationStatus, "approved");

  const detailAfter = await fetch(`${baseUrl}/api/places/${placeId}`);
  assert.equal(detailAfter.status, 200);
  const placeAfter = (await detailAfter.json()).data;
  assert.equal(placeAfter.approvedReviews.length, 1);
  assert.equal(placeAfter.approvedReviews[0].id, review.id);
  assert.equal(Number(placeAfter.rating), 5);
  assert.equal(placeAfter.reviews, 1);
});

test("readiness endpoint returns 503 when PostgreSQL is stopped while /api/health stays 200", async () => {
  cluster.stop();

  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok" });

  const ready = await fetch(`${baseUrl}/api/ready`);
  assert.equal(ready.status, 503);
  assert.deepEqual(await ready.json(), {
    status: "not_ready",
    error: "Service is not ready.",
  });
});
