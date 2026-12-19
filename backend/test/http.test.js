import test, { after, before } from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/unigo_test";
process.env.JWT_SECRET = "0123456789abcdef0123456789abcdef";
process.env.CORS_ORIGINS = "http://localhost:5500,http://localhost:5173";

const [{ app }, { pool }] = await Promise.all([
  import("../src/app.js"),
  import("../src/db/pool.js"),
]);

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

test("health endpoint responds without a database connection", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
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

test("malformed JSON receives a client error", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{invalid",
  });
  assert.equal(response.status, 400);
});
