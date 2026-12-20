import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/unigo_test";
process.env.JWT_SECRET = "0123456789abcdef0123456789abcdef";
process.env.CORS_ORIGINS = "http://localhost:5500,http://localhost:5173";

const [
  { app, createApp, REQUIRED_READINESS_SCHEMA },
  { buildConfig, parseCorsOrigins },
  { sanitizeErrorForLog, redactSensitiveText },
  { pool },
] = await Promise.all([
  import("../src/app.js"),
  import("../src/config.js"),
  import("../src/errors.js"),
  import("../src/db/pool.js"),
]);

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  await pool.end();
});

async function withServer(expressApp, fn) {
  const customServer = expressApp.listen(0);
  await new Promise((resolve) => customServer.once("listening", resolve));
  const url = `http://127.0.0.1:${customServer.address().port}`;
  try {
    await fn(url);
  } finally {
    await new Promise((resolve, reject) => {
      customServer.close((error) => error ? reject(error) : resolve());
    });
  }
}

function allRequiredSchemaRows() {
  const rows = [];
  for (const [tableName, columns] of Object.entries(REQUIRED_READINESS_SCHEMA)) {
    for (const columnName of columns) {
      rows.push({ table_name: tableName, column_name: columnName });
    }
  }
  return rows;
}

test("health endpoint responds without a database connection", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("static UI allowlist serves HTML, CSS, and JS with accurate MIME types", async () => {
  const cases = [
    ["/", "text/html"],
    ["/index.html", "text/html"],
    ["/styles.css", "text/css"],
    ["/apiClient.js", "javascript"],
    ["/app.js", "javascript"],
  ];

  for (const [route, expectedMime] of cases) {
    const response = await fetch(`${baseUrl}${route}`);
    assert.equal(response.status, 200, `${route} should return 200`);
    const contentType = response.headers.get("content-type") || "";
    assert.ok(contentType.includes(expectedMime), `${route} content-type "${contentType}" should include "${expectedMime}"`);
    const body = await response.text();
    assert.ok(body.length > 0, `${route} should return non-empty content`);
  }
});

test("repository files outside the static allowlist return 404 without leaking contents", async () => {
  const blockedPaths = [
    "/package.json",
    "/.env",
    "/.env.example",
    "/render.yaml",
    "/server.js",
    "/backend/src/config.js",
    "/postgresql/schema.sql",
  ];

  for (const blocked of blockedPaths) {
    const response = await fetch(`${baseUrl}${blocked}`);
    assert.equal(response.status, 404, `${blocked} must return 404`);
    const text = await response.text();
    assert.ok(!text.includes("JWT_SECRET"));
    assert.ok(!text.includes("unigo-backend"));
    assert.ok(!text.includes("unigo-web-api"));
  }
});

test("unknown /api/* routes still return JSON 404", async () => {
  for (const route of ["/api", "/api/nonexistent", "/api/places/not/found/path"]) {
    const response = await fetch(`${baseUrl}${route}`);
    assert.equal(response.status, 404, `${route} must return 404`);
    assert.ok((response.headers.get("content-type") || "").includes("application/json"));
    const body = await response.json();
    assert.equal(typeof body.error, "string");
  }
});

test("readiness endpoint returns 200 when schema is complete and 503 on DB, schema, or timeout failure", async () => {
  const readyApp = createApp({
    queryPool: {
      async query() {
        return { rows: allRequiredSchemaRows() };
      },
    },
  });

  await withServer(readyApp, async (url) => {
    const res = await fetch(`${url}/api/ready`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ready" });
  });

  const missingColumnApp = createApp({
    queryPool: {
      async query() {
        return {
          rows: allRequiredSchemaRows().filter(
            (row) => !(row.table_name === "users" && row.column_name === "role"),
          ),
        };
      },
    },
  });

  await withServer(missingColumnApp, async (url) => {
    const res = await fetch(`${url}/api/ready`);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), {
      status: "not_ready",
      error: "Service is not ready.",
    });
  });

  const dbErrorApp = createApp({
    queryPool: {
      async query() {
        const err = new Error("password authentication failed for postgresql://secret:pass@db.example:5432/unigo");
        err.code = "28P01";
        throw err;
      },
    },
  });

  await withServer(dbErrorApp, async (url) => {
    const res = await fetch(`${url}/api/ready`);
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.deepEqual(body, {
      status: "not_ready",
      error: "Service is not ready.",
    });
    assert.ok(!JSON.stringify(body).includes("secret"));
    assert.ok(!JSON.stringify(body).includes("28P01"));
  });

  const timeoutApp = createApp({
    readinessTimeoutMs: 40,
    queryPool: {
      query() {
        return new Promise(() => {});
      },
    },
  });

  await withServer(timeoutApp, async (url) => {
    const res = await fetch(`${url}/api/ready`);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), {
      status: "not_ready",
      error: "Service is not ready.",
    });
  });
});

test("private endpoints reject unauthenticated requests", async () => {
  const response = await fetch(`${baseUrl}/api/plans`);
  assert.equal(response.status, 401);
});

test("registration validates input before attempting database access", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      displayName: "Sinh viên",
      email: "khong-phai-email",
      password: "matkhau123",
    }),
  });
  assert.equal(response.status, 400);
});

test("CORS accepts configured frontend origins and rejects unknown origins", async () => {
  const allowed = await fetch(`${baseUrl}/api/health`, {
    headers: { origin: "http://localhost:5500" },
  });
  assert.equal(allowed.headers.get("access-control-allow-origin"), "http://localhost:5500");
  assert.equal(allowed.headers.get("access-control-allow-credentials"), "true");

  const denied = await fetch(`${baseUrl}/api/health`, {
    headers: { origin: "https://not-allowed.example" },
  });
  assert.equal(denied.status, 403);
});

test("production CORS accepts RENDER_EXTERNAL_URL and CORS_ORIGINS, omits localhost defaults, and rejects wildcards", async () => {
  const prodConfig = buildConfig({
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://test:test@127.0.0.1:5432/unigo_test",
    JWT_SECRET: "0123456789abcdef0123456789abcdef",
    RENDER_EXTERNAL_URL: "https://unigo-web-api.onrender.com/ignored-path",
    CORS_ORIGINS: "https://student.unigo.example/",
  });

  assert.equal(prodConfig.cookieSecure, true);
  assert.ok(prodConfig.corsOrigins.has("https://unigo-web-api.onrender.com"));
  assert.ok(prodConfig.corsOrigins.has("https://student.unigo.example"));
  assert.ok(!prodConfig.corsOrigins.has("http://localhost:5500"));
  assert.ok(!prodConfig.corsOrigins.has("http://127.0.0.1:5500"));
  assert.ok(!prodConfig.corsOrigins.has("http://localhost:5173"));
  assert.ok(!prodConfig.corsOrigins.has("http://localhost:3000"));

  const prodNoCors = parseCorsOrigins({
    NODE_ENV: "production",
    RENDER_EXTERNAL_URL: "https://unigo-web-api.onrender.com",
  }, "production", 3000);
  assert.deepEqual([...prodNoCors], ["https://unigo-web-api.onrender.com"]);

  assert.throws(
    () => parseCorsOrigins({ CORS_ORIGINS: "*" }, "production", 3000),
    /wildcard/i,
  );
  assert.throws(
    () => parseCorsOrigins({ RENDER_EXTERNAL_URL: "not-a-valid-url" }, "production", 3000),
    /RENDER_EXTERNAL_URL/,
  );

  const prodApp = createApp({ appConfig: prodConfig });
  await withServer(prodApp, async (url) => {
    const renderAllowed = await fetch(`${url}/api/health`, {
      headers: { origin: "https://unigo-web-api.onrender.com" },
    });
    assert.equal(renderAllowed.status, 200);
    assert.equal(renderAllowed.headers.get("access-control-allow-origin"), "https://unigo-web-api.onrender.com");
    assert.equal(renderAllowed.headers.get("access-control-allow-credentials"), "true");

    const localhostDenied = await fetch(`${url}/api/health`, {
      headers: { origin: "http://localhost:5500" },
    });
    assert.equal(localhostDenied.status, 403);

    const logoutRes = await fetch(`${url}/api/auth/logout`, {
      method: "POST",
      headers: { origin: "https://unigo-web-api.onrender.com" },
    });
    assert.equal(logoutRes.status, 204);
    const setCookie = logoutRes.headers.get("set-cookie") || "";
    assert.ok(setCookie.includes("unigo_token=;"));
    assert.ok(setCookie.includes("Path=/"));
    assert.ok(setCookie.includes("HttpOnly"));
    assert.ok(setCookie.includes("Secure"));
    assert.ok(/SameSite=Lax/i.test(setCookie));
  });
});

test("malformed JSON receives a client error", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{invalid",
  });
  assert.equal(response.status, 400);
});

test("error log sanitizer redacts secrets, connection strings, tokens, and raw pg fields", () => {
  const pgError = Object.assign(
    new Error("connect failed postgresql://user:supersecret@db.supabase.co:5432/postgres Bearer abc.def.ghi unigo_token=xyz123 password=mysecret"),
    {
      code: "28P01",
      detail: "Key (email)=(student@example.com) already exists.",
      internalQuery: "SELECT password_hash FROM users",
      parameters: ["mysecret"],
    },
  );
  const sanitized = sanitizeErrorForLog(pgError);
  assert.equal(sanitized.code, "28P01");
  assert.ok(!("detail" in sanitized));
  assert.ok(!("internalQuery" in sanitized));
  assert.ok(!("parameters" in sanitized));
  assert.ok(!("stack" in sanitized));
  assert.ok(!sanitized.message.includes("supersecret"));
  assert.ok(!sanitized.message.includes("abc.def.ghi"));
  assert.ok(!sanitized.message.includes("xyz123"));
  assert.ok(!sanitized.message.includes("mysecret"));

  const jwtText = redactSensitiveText("token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature12345 failed");
  assert.ok(!jwtText.includes("signature12345"));
  assert.ok(jwtText.includes("[REDACTED_JWT]"));
});

test("root startup scripts, server.js wrapper, and render.yaml match deployment contract", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  assert.equal(pkg.scripts.start, "node backend/src/server.js");
  assert.equal(pkg.scripts.dev, "node --watch backend/src/server.js");
  assert.equal(pkg.scripts["db:init"], "node backend/scripts/init-db.js");
  assert.equal(pkg.scripts.test, "node --test");

  const rootServer = fs.readFileSync(path.join(REPO_ROOT, "server.js"), "utf8").trim();
  assert.equal(rootServer, 'import "./backend/src/server.js";');
  assert.ok(fs.existsSync(path.resolve(REPO_ROOT, "backend/src/server.js")));

  const renderYaml = fs.readFileSync(path.join(REPO_ROOT, "render.yaml"), "utf8");
  assert.ok(renderYaml.includes("buildCommand: npm ci"));
  assert.ok(renderYaml.includes("startCommand: npm run db:init && npm start"));
  assert.ok(renderYaml.includes("healthCheckPath: /api/ready"));
  assert.ok(!renderYaml.includes("databases:"));
  assert.ok(!renderYaml.includes("unigo-postgres"));
  assert.ok(renderYaml.includes("sync: false"));
  assert.ok(renderYaml.includes("DB_SSL"));
  assert.ok(renderYaml.includes("SEED_DEMO"));
});
