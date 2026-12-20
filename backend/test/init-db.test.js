import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import pg from "pg";
import {
  ADVISORY_LOCK_KEY,
  DEMO_CAMPUS_SLUGS,
  EXPECTED_DEMO_PLACE_COUNT,
  REQUIRED_TABLES,
  initializeDatabase,
  unwrapTransactionSql,
} from "../src/db/initialize.js";

const execFileAsync = promisify(execFile);
const { Client } = pg;

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const INIT_CLI_PATH = path.join(REPO_ROOT, "backend", "scripts", "init-db.js");

const PG_USER = "postgres";
const PG_PASSWORD = "UniGo_Test_Secret_987!";
const FAKE_JWT_SECRET = "super-secret-jwt-value-do-not-log-1234567890";

function resolvePgBinDir() {
  const pathEntries = (process.env.PATH || "")
    .split(path.delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean);

  const genericCandidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\PostgreSQL\\16\\bin",
          "C:\\Program Files\\PostgreSQL\\17\\bin",
          "C:\\Program Files\\PostgreSQL\\15\\bin",
        ]
      : [
          "/usr/lib/postgresql/16/bin",
          "/usr/lib/postgresql/17/bin",
          "/opt/homebrew/opt/postgresql@16/bin",
          "/usr/local/opt/postgresql@16/bin",
        ];

  const candidates = [
    process.env.PG_BIN_DIR?.trim(),
    ...pathEntries,
    ...genericCandidates,
  ].filter(Boolean);

  const seen = new Set();
  for (const binDir of candidates) {
    if (seen.has(binDir)) continue;
    seen.add(binDir);

    const initdb = path.join(binDir, process.platform === "win32" ? "initdb.exe" : "initdb");
    const pgCtl = path.join(binDir, process.platform === "win32" ? "pg_ctl.exe" : "pg_ctl");
    if (!fs.existsSync(initdb) || !fs.existsSync(pgCtl)) continue;

    const bkiCandidates = [
      path.join(binDir, "..", "share", "postgres.bki"),
      path.join(binDir, "..", "share", "postgresql", "postgres.bki"),
    ];
    if (process.platform !== "win32" || bkiCandidates.some((p) => fs.existsSync(p))) {
      return { binDir, initdb, pgCtl };
    }
  }

  return null;
}

let pgBin;
let clusterTempRoot;
let pgDataDir;
let pgLogFile;
let pgPort;
let pgStarted = false;
let usingExternalTestDb = false;
let externalBaseUrl;
let activePassword = PG_PASSWORD;
let adminClient;
let appPoolModule;
const createdDatabases = [];
const extraTempDirs = [];

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function buildDbUrl(dbName, password = activePassword) {
  if (usingExternalTestDb) {
    const parsed = new URL(externalBaseUrl);
    parsed.pathname = `/${dbName}`;
    if (password !== undefined) {
      parsed.password = password;
    }
    return parsed.toString();
  }
  return `postgresql://${PG_USER}:${encodeURIComponent(password)}@127.0.0.1:${pgPort}/${dbName}`;
}

async function createTempDatabase(dbName) {
  const uniqueName = usingExternalTestDb ? `${dbName}_${Date.now()}_${Math.floor(Math.random() * 10000)}` : dbName;
  await adminClient.query(`CREATE DATABASE "${uniqueName}"`);
  createdDatabases.push(uniqueName);
  return buildDbUrl(uniqueName);
}

async function withDbClient(databaseUrl, callback) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    return await callback(client);
  } finally {
    await client.end();
  }
}

function createMemoryLogger() {
  const entries = [];
  return {
    entries,
    logger: {
      info: (msg) => entries.push({ level: "info", msg }),
      warn: (msg) => entries.push({ level: "warn", msg }),
      error: (msg) => entries.push({ level: "error", msg }),
    },
  };
}

function copySqlTree(targetSubdir = "postgresql") {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "unigo-sql-fixture-"));
  extraTempDirs.push(tempRoot);
  const srcDir = path.join(REPO_ROOT, "postgresql");
  const destDir = path.join(tempRoot, ...targetSubdir.split("/"));
  fs.mkdirSync(path.dirname(destDir), { recursive: true });
  fs.cpSync(srcDir, destDir, { recursive: true });
  return { tempRoot, destDir };
}

function runInitCli(envOverrides = {}) {
  return new Promise((resolve, reject) => {
    const childEnv = {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
      ...envOverrides,
    };

    const child = spawn(process.execPath, [INIT_CLI_PATH], {
      cwd: REPO_ROOT,
      env: childEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      resolve({ code, signal, stdout, stderr });
    });
  });
}

async function seedLegacyPreMigrationSchema(client) {
  await client.query(`
    CREATE TABLE campuses (
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      address TEXT NOT NULL,
      latitude NUMERIC(9, 6),
      longitude NUMERIC(9, 6),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE users (
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL,
      password_hash TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE places (
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      campus_id BIGINT NOT NULL REFERENCES campuses(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      description TEXT,
      address TEXT NOT NULL,
      latitude NUMERIC(9, 6),
      longitude NUMERIC(9, 6),
      avg_price NUMERIC(12, 2),
      price_reference_updated_at DATE,
      rating NUMERIC(2, 1),
      reviews_count INTEGER NOT NULL DEFAULT 0,
      is_open BOOLEAN NOT NULL DEFAULT TRUE,
      distance_km NUMERIC(4, 2),
      opening_hours TEXT,
      tags TEXT[] NOT NULL DEFAULT '{}',
      source_type TEXT NOT NULL DEFAULT 'user_submitted',
      moderation_status TEXT NOT NULL DEFAULT 'pending',
      created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      reviewed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT places_source_type_valid CHECK (
        source_type IN ('seed', 'nominatim', 'user_submitted')
      )
    );

    CREATE TABLE place_menu_items (
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      place_id BIGINT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      price NUMERIC(12, 2) NOT NULL,
      is_available BOOLEAN NOT NULL DEFAULT TRUE,
      source_type TEXT NOT NULL DEFAULT 'user_submitted',
      moderation_status TEXT NOT NULL DEFAULT 'pending',
      CONSTRAINT place_menu_items_id_place_unique UNIQUE (id, place_id)
    );

    CREATE TABLE favorites (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      place_id BIGINT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, place_id)
    );

    CREATE TABLE trip_plans (
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
      campus_id BIGINT NOT NULL REFERENCES campuses(id) ON DELETE RESTRICT,
      title TEXT NOT NULL DEFAULT 'Kèo đi chơi',
      people_count INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'draft',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE trip_plan_items (
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      trip_plan_id BIGINT NOT NULL REFERENCES trip_plans(id) ON DELETE CASCADE,
      place_id BIGINT NOT NULL REFERENCES places(id) ON DELETE RESTRICT,
      menu_item_id BIGINT,
      estimated_price_per_person NUMERIC(12, 2) NOT NULL,
      position INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE reviews (
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      place_id BIGINT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
      user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
      rating SMALLINT NOT NULL,
      body TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function stopTempPostgres() {
  if (pgStarted && pgDataDir && pgBin) {
    try {
      await execFileAsync(pgBin.pgCtl, ["-D", pgDataDir, "-m", "immediate", "stop", "-w"], {
        windowsHide: true,
      });
    } catch {
      // Ignore if PostgreSQL was already stopped.
    }
    pgStarted = false;
  }
}

before(async () => {
  if (process.env.TEST_DATABASE_URL?.trim()) {
    usingExternalTestDb = true;
    externalBaseUrl = process.env.TEST_DATABASE_URL.trim();
    const parsed = new URL(externalBaseUrl);
    activePassword = decodeURIComponent(parsed.password || "");
    adminClient = new Client({ connectionString: externalBaseUrl });
    await adminClient.connect();
    return;
  }

  pgBin = resolvePgBinDir();
  assert.ok(
    pgBin,
    "Could not locate PostgreSQL server binaries (initdb + pg_ctl + share/postgres.bki). Set PG_BIN_DIR or TEST_DATABASE_URL.",
  );

  clusterTempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "unigo-pg-test-"));
  pgDataDir = path.join(clusterTempRoot, "data");
  pgLogFile = path.join(clusterTempRoot, "postgres.log");
  const pwFile = path.join(clusterTempRoot, "pgpass.txt");

  try {
    fs.writeFileSync(pwFile, `${PG_PASSWORD}\n`, "utf8");
    await execFileAsync(
      pgBin.initdb,
      [
        "-D",
        pgDataDir,
        "-U",
        PG_USER,
        "-A",
        "scram-sha-256",
        `--pwfile=${pwFile}`,
        "--encoding=UTF8",
        "--no-locale",
      ],
      { windowsHide: true },
    );
    fs.rmSync(pwFile, { force: true });

    pgPort = await getFreePort();
    await new Promise((resolve, reject) => {
      const proc = spawn(
        pgBin.pgCtl,
        ["-D", pgDataDir, "-l", pgLogFile, "-o", `-p ${pgPort} -h 127.0.0.1`, "start", "-w"],
        { stdio: "ignore", windowsHide: true },
      );
      proc.on("error", reject);
      proc.on("close", (code) => {
        if (code === 0) resolve();
        else {
          const logText = fs.existsSync(pgLogFile) ? fs.readFileSync(pgLogFile, "utf8") : "";
          reject(new Error(`pg_ctl start failed (code=${code}): ${logText}`));
        }
      });
    });
    pgStarted = true;

    adminClient = new Client({ connectionString: buildDbUrl("postgres") });
    await adminClient.connect();
  } catch (error) {
    await stopTempPostgres();
    fs.rmSync(clusterTempRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    throw error;
  }
});

after(async () => {
  if (appPoolModule?.pool) {
    try {
      await appPoolModule.pool.end();
    } catch {
      // Ignore already ended pool.
    }
  }
  if (adminClient) {
    if (usingExternalTestDb) {
      for (const dbName of createdDatabases) {
        try {
          await adminClient.query(
            `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
            [dbName],
          );
          await adminClient.query(`DROP DATABASE IF EXISTS "${dbName}"`);
        } catch {
          // Ignore cleanup errors for temporary test DBs.
        }
      }
    }
    try {
      await adminClient.end();
    } catch {
      // Ignore client close errors.
    }
  }

  await stopTempPostgres();

  for (const dir of [...extraTempDirs, clusterTempRoot]) {
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    }
  }
});

test("unwrapTransactionSql removes outer BEGIN/COMMIT while preserving DO $$ BEGIN ... END $$ blocks", () => {
  const sql = `
    BEGIN;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'student';
    DO $$
    BEGIN
      IF TRUE THEN
        PERFORM 1;
      END IF;
    END
    $$;
    COMMIT;
  `;
  const unwrapped = unwrapTransactionSql(sql);
  assert.doesNotMatch(unwrapped, /^\s*BEGIN\s*;/im);
  assert.doesNotMatch(unwrapped, /^\s*COMMIT\s*;/im);
  assert.match(unwrapped, /DO \$\$\s*BEGIN/i);
  assert.match(unwrapped, /END\s*\$\$;/i);
});

test("(a) empty DB with SEED_DEMO=true initializes schema, migrations, demo seed, and NULL is_open default", async () => {
  const dbUrl = await createTempDatabase("unigo_case_a");
  const { logger } = createMemoryLogger();

  const result = await initializeDatabase({
    databaseUrl: dbUrl,
    dbSsl: false,
    seedDemo: true,
    logger,
  });

  assert.equal(result.schemaApplied, true);
  assert.equal(result.sqlSource, "postgresql");
  assert.deepEqual(result.migrationsApplied, [
    "001_add_user_role.sql",
    "002_add_osm_place_metadata.sql",
  ]);
  assert.equal(result.seedStatus, "applied");
  assert.equal(result.campusCount, 4);
  assert.equal(result.demoPlaceCount, EXPECTED_DEMO_PLACE_COUNT);

  await withDbClient(dbUrl, async (client) => {
    const tablesRes = await client.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`,
    );
    const tableSet = new Set(tablesRes.rows.map((r) => r.table_name));
    for (const requiredTable of REQUIRED_TABLES) {
      assert.equal(tableSet.has(requiredTable), true, `Missing table ${requiredTable}`);
    }
    assert.equal(tableSet.has("schema_migrations"), true);

    const migRes = await client.query("SELECT version FROM schema_migrations ORDER BY version");
    assert.deepEqual(
      migRes.rows.map((r) => r.version),
      ["001_add_user_role.sql", "002_add_osm_place_metadata.sql"],
    );

    const campusesRes = await client.query("SELECT slug FROM campuses ORDER BY slug");
    assert.deepEqual(
      campusesRes.rows.map((r) => r.slug),
      [...DEMO_CAMPUS_SLUGS].sort(),
    );

    const seedPlacesRes = await client.query(
      "SELECT COUNT(*)::int AS count FROM places WHERE source_type = 'seed'",
    );
    assert.equal(seedPlacesRes.rows[0].count, 80);

    const osmRes = await client.query(
      "SELECT COUNT(*)::int AS count FROM places WHERE source_type = 'openstreetmap'",
    );
    assert.equal(osmRes.rows[0].count, 0, "seed_osm_candidates.sql must never be executed");

    // Verify seed.sql explicit is_open values still work.
    const explicitOpenRes = await client.query(
      "SELECT slug, is_open FROM places WHERE slug IN ('bep-nha-minh', 'banh-goi-ba-hanh') ORDER BY slug",
    );
    assert.deepEqual(explicitOpenRes.rows, [
      { slug: "banh-goi-ba-hanh", is_open: false },
      { slug: "bep-nha-minh", is_open: true },
    ]);

    // P1.07: Unknown is_open defaults to NULL instead of TRUE.
    const campusIdRes = await client.query("SELECT id FROM campuses WHERE slug = 'utt-demo'");
    const insertedRes = await client.query(
      `INSERT INTO places (campus_id, name, slug, category, source_type)
       VALUES ($1, 'Quán Chưa Rõ Giờ', 'quan-chua-ro-gio', 'food', 'user_submitted')
       RETURNING is_open`,
      [campusIdRes.rows[0].id],
    );
    assert.equal(insertedRes.rows[0].is_open, null);
  });
});

test("(b) second init is idempotent, creates no duplicate seed, and preserves existing user data", async () => {
  const dbUrl = await createTempDatabase("unigo_case_b");
  const { logger } = createMemoryLogger();

  await initializeDatabase({ databaseUrl: dbUrl, seedDemo: true, logger });

  const seededState = await withDbClient(dbUrl, async (client) => {
    const menuCountBefore = (await client.query("SELECT COUNT(*)::int AS c FROM place_menu_items")).rows[0].c;
    const campusId = (await client.query("SELECT id FROM campuses WHERE slug = 'utt-demo'")).rows[0].id;
    const placeId = (await client.query("SELECT id FROM places WHERE slug = 'bep-nha-minh'")).rows[0].id;

    const userRes = await client.query(
      `INSERT INTO users (display_name, email, password_hash, role)
       VALUES ('Sinh Viên A', 'sva@example.edu.vn', 'hashed-pw', 'student')
       RETURNING id`,
    );
    const userId = userRes.rows[0].id;

    await client.query("INSERT INTO favorites (user_id, place_id) VALUES ($1, $2)", [userId, placeId]);

    const planRes = await client.query(
      `INSERT INTO trip_plans (user_id, campus_id, title, people_count)
       VALUES ($1, $2, 'Kèo cuối tuần', 3)
       RETURNING id`,
      [userId, campusId],
    );
    const planId = planRes.rows[0].id;

    await client.query(
      `INSERT INTO trip_plan_items (trip_plan_id, place_id, estimated_price_per_person, position)
       VALUES ($1, $2, 45000, 0)`,
      [planId, placeId],
    );

    await client.query(
      `INSERT INTO reviews (place_id, user_id, rating, body)
       VALUES ($1, $2, 5, 'Quán ngon')`,
      [placeId, userId],
    );

    await client.query(
      `INSERT INTO places (campus_id, name, slug, category, source_type, moderation_status)
       VALUES ($1, 'Quán User Tạo', 'quan-user-tao', 'cafe', 'user_submitted', 'approved')`,
      [campusId],
    );

    return { menuCountBefore, userId, planId };
  });

  const secondResult = await initializeDatabase({ databaseUrl: dbUrl, seedDemo: true, logger });
  assert.equal(secondResult.schemaApplied, false);
  assert.deepEqual(secondResult.migrationsApplied, []);
  assert.deepEqual(secondResult.migrationsSkipped, [
    "001_add_user_role.sql",
    "002_add_osm_place_metadata.sql",
  ]);
  assert.equal(secondResult.seedStatus, "skipped_already_seeded");

  await withDbClient(dbUrl, async (client) => {
    assert.equal((await client.query("SELECT COUNT(*)::int AS c FROM campuses")).rows[0].c, 4);
    assert.equal((await client.query("SELECT COUNT(*)::int AS c FROM places WHERE source_type = 'seed'")).rows[0].c, 80);
    assert.equal((await client.query("SELECT COUNT(*)::int AS c FROM places")).rows[0].c, 81);
    assert.equal(
      (await client.query("SELECT COUNT(*)::int AS c FROM place_menu_items")).rows[0].c,
      seededState.menuCountBefore,
    );
    assert.equal(
      (await client.query("SELECT COUNT(*)::int AS c FROM users WHERE id = $1", [seededState.userId])).rows[0].c,
      1,
    );
    assert.equal(
      (await client.query("SELECT COUNT(*)::int AS c FROM favorites WHERE user_id = $1", [seededState.userId])).rows[0].c,
      1,
    );
    assert.equal(
      (await client.query("SELECT COUNT(*)::int AS c FROM trip_plan_items WHERE trip_plan_id = $1", [seededState.planId])).rows[0].c,
      1,
    );
    assert.equal(
      (await client.query("SELECT COUNT(*)::int AS c FROM reviews WHERE user_id = $1", [seededState.userId])).rows[0].c,
      1,
    );
  });
});

test("(c) two concurrent init processes compete on advisory lock and release cleanly", async () => {
  const dbUrl = await createTempDatabase("unigo_case_c");

  const [procA, procB] = await Promise.all([
    runInitCli({ DATABASE_URL: dbUrl, DB_SSL: "false", SEED_DEMO: "true" }),
    runInitCli({ DATABASE_URL: dbUrl, DB_SSL: "false", SEED_DEMO: "true" }),
  ]);

  assert.equal(procA.code, 0, `procA failed: ${procA.stderr}`);
  assert.equal(procB.code, 0, `procB failed: ${procB.stderr}`);

  await withDbClient(dbUrl, async (client) => {
    const locks = await client.query(
      "SELECT COUNT(*)::int AS c FROM pg_locks WHERE locktype = 'advisory'",
    );
    assert.equal(locks.rows[0].c, 0, "Advisory lock must be released after concurrent init");
    assert.equal((await client.query("SELECT COUNT(*)::int AS c FROM campuses")).rows[0].c, 4);
    assert.equal((await client.query("SELECT COUNT(*)::int AS c FROM places WHERE source_type = 'seed'")).rows[0].c, 80);
  });

  // Also verify lock timeout behavior when another session holds the advisory lock.
  const blocker = new Client({ connectionString: dbUrl });
  await blocker.connect();
  try {
    await blocker.query("SELECT pg_advisory_lock($1::bigint)", [ADVISORY_LOCK_KEY]);
    const { logger } = createMemoryLogger();

    await assert.rejects(
      () =>
        initializeDatabase({
          databaseUrl: dbUrl,
          seedDemo: false,
          lockTimeoutMs: 200,
          logger,
        }),
      (error) => error.code === "55P03",
    );
  } finally {
    await blocker.query("SELECT pg_advisory_unlock($1::bigint)", [ADVISORY_LOCK_KEY]);
    await blocker.end();
  }
});

test("(d) pre-existing 8-table schema missing migration columns migrates cleanly", async () => {
  const dbUrl = await createTempDatabase("unigo_case_d");
  const { logger } = createMemoryLogger();

  await withDbClient(dbUrl, async (client) => {
    await seedLegacyPreMigrationSchema(client);
    const campusRes = await client.query(
      "INSERT INTO campuses (name, slug, address) VALUES ('Legacy UTT', 'legacy-utt', '54 Triều Khúc') RETURNING id",
    );
    await client.query(
      "INSERT INTO users (display_name, email) VALUES ('Legacy Student', 'legacy@example.edu.vn')",
    );
    await client.query(
      `INSERT INTO places (campus_id, name, slug, category, address, source_type)
       VALUES ($1, 'Legacy Place', 'legacy-place', 'food', '54 Triều Khúc', 'user_submitted')`,
      [campusRes.rows[0].id],
    );
  });

  const result = await initializeDatabase({ databaseUrl: dbUrl, seedDemo: false, logger });
  assert.equal(result.schemaApplied, false);
  assert.deepEqual(result.migrationsApplied, [
    "001_add_user_role.sql",
    "002_add_osm_place_metadata.sql",
  ]);

  await withDbClient(dbUrl, async (client) => {
    const userRes = await client.query("SELECT display_name, role FROM users WHERE email = 'legacy@example.edu.vn'");
    assert.deepEqual(userRes.rows, [{ display_name: "Legacy Student", role: "student" }]);

    const campusId = (await client.query("SELECT id FROM campuses WHERE slug = 'legacy-utt'")).rows[0].id;
    const osmPlaceRes = await client.query(
      `INSERT INTO places (campus_id, name, slug, category, address, is_open, source_type, source_url, photo_url)
       VALUES ($1, 'OSM Candidate', 'osm-candidate-1', 'cafe', NULL, NULL, 'openstreetmap', 'https://osm.example/1', 'https://img.example/1.jpg')
       RETURNING address, is_open, source_type, source_url, photo_url`,
      [campusId],
    );
    assert.deepEqual(osmPlaceRes.rows[0], {
      address: null,
      is_open: null,
      source_type: "openstreetmap",
      source_url: "https://osm.example/1",
      photo_url: "https://img.example/1.jpg",
    });

    // P1.07: Migrated legacy DB must drop DEFAULT TRUE so omitted is_open inserts NULL.
    const omittedOpenRes = await client.query(
      `INSERT INTO places (campus_id, name, slug, category, source_type)
       VALUES ($1, 'Submitted Without Open Status', 'submitted-no-open', 'food', 'user_submitted')
       RETURNING is_open`,
      [campusId],
    );
    assert.equal(omittedOpenRes.rows[0].is_open, null);

    await assert.rejects(
      () =>
        client.query(
          "INSERT INTO users (display_name, email, role) VALUES ('Bad Role', 'bad@example.edu.vn', 'superadmin')",
        ),
      (error) => error.code === "23514",
    );
  });
});

test("(e) partial missing tables fails before writing and lists missing tables", async () => {
  const dbUrl = await createTempDatabase("unigo_case_e");
  const { logger } = createMemoryLogger();

  await withDbClient(dbUrl, async (client) => {
    await client.query(`
      CREATE TABLE campuses (id BIGINT PRIMARY KEY, slug TEXT NOT NULL);
      CREATE TABLE users (id BIGINT PRIMARY KEY, email TEXT NOT NULL);
    `);
  });

  await assert.rejects(
    () => initializeDatabase({ databaseUrl: dbUrl, seedDemo: true, logger }),
    (error) => {
      assert.equal(error.code, "PARTIAL_SCHEMA");
      for (const missing of [
        "places",
        "place_menu_items",
        "favorites",
        "trip_plans",
        "trip_plan_items",
        "reviews",
      ]) {
        assert.match(error.message, new RegExp(`\\b${missing}\\b`));
      }
      return true;
    },
  );

  await withDbClient(dbUrl, async (client) => {
    const tables = await client.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
       ORDER BY table_name`,
    );
    assert.deepEqual(
      tables.rows.map((r) => r.table_name),
      ["campuses", "users"],
      "Partial schema failure must not create any tables or schema_migrations",
    );
  });
});

test("(f) missing SQL file and differing dual SQL directories fail before writing; database/postgresql fallback works", async () => {
  const dbUrlMissing = await createTempDatabase("unigo_case_f_missing");
  const { tempRoot: missingRoot, destDir: missingDest } = copySqlTree("postgresql");
  fs.rmSync(path.join(missingDest, "migrations", "002_add_osm_place_metadata.sql"));

  const { logger } = createMemoryLogger();
  await assert.rejects(
    () => initializeDatabase({ databaseUrl: dbUrlMissing, rootDir: missingRoot, logger }),
    (error) => {
      assert.equal(error.code, "SQL_FILES_MISSING");
      assert.match(error.message, /002_add_osm_place_metadata\.sql/);
      return true;
    },
  );

  await withDbClient(dbUrlMissing, async (client) => {
    const res = await client.query(
      "SELECT COUNT(*)::int AS c FROM information_schema.tables WHERE table_schema = current_schema()",
    );
    assert.equal(res.rows[0].c, 0);
  });

  // Both postgresql/ and database/postgresql/ exist with differing file content -> fail before writing.
  const dbUrlMismatch = await createTempDatabase("unigo_case_f_mismatch");
  const { tempRoot: dualRoot } = copySqlTree("postgresql");
  const secondaryDir = path.join(dualRoot, "database", "postgresql");
  fs.mkdirSync(path.dirname(secondaryDir), { recursive: true });
  fs.cpSync(path.join(dualRoot, "postgresql"), secondaryDir, { recursive: true });
  fs.appendFileSync(path.join(secondaryDir, "schema.sql"), "\n-- divergence marker\n", "utf8");

  await assert.rejects(
    () => initializeDatabase({ databaseUrl: dbUrlMismatch, rootDir: dualRoot, logger }),
    (error) => {
      assert.equal(error.code, "SQL_FILES_MISMATCH");
      assert.match(error.message, /schema\.sql/);
      return true;
    },
  );

  await withDbClient(dbUrlMismatch, async (client) => {
    const res = await client.query(
      "SELECT COUNT(*)::int AS c FROM information_schema.tables WHERE table_schema = current_schema()",
    );
    assert.equal(res.rows[0].c, 0);
  });

  // Only database/postgresql/ exists -> resolves fallback cleanly.
  const dbUrlFallback = await createTempDatabase("unigo_case_f_fallback");
  const { tempRoot: fallbackRoot } = copySqlTree("database/postgresql");
  const fallbackResult = await initializeDatabase({
    databaseUrl: dbUrlFallback,
    rootDir: fallbackRoot,
    seedDemo: false,
    logger,
  });
  assert.equal(fallbackResult.sqlSource, "database/postgresql");
  assert.equal(fallbackResult.schemaApplied, true);
});

test("(g) SQL error mid-migration rolls back cleanly and releases advisory lock", async () => {
  const dbUrl = await createTempDatabase("unigo_case_g");
  const { logger } = createMemoryLogger();

  await withDbClient(dbUrl, async (client) => {
    await seedLegacyPreMigrationSchema(client);
  });

  const { tempRoot, destDir } = copySqlTree("postgresql");
  fs.writeFileSync(
    path.join(destDir, "migrations", "002_add_osm_place_metadata.sql"),
    `BEGIN;
ALTER TABLE places ADD COLUMN IF NOT EXISTS source_url TEXT;
SELECT 1 / 0;
COMMIT;
`,
    "utf8",
  );

  await assert.rejects(
    () => initializeDatabase({ databaseUrl: dbUrl, rootDir: tempRoot, seedDemo: false, logger }),
    (error) => {
      assert.equal(error.code, "22012");
      return true;
    },
  );

  await withDbClient(dbUrl, async (client) => {
    const colRes = await client.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'places' AND column_name = 'source_url'`,
    );
    assert.equal(colRes.rowCount, 0, "Failed migration DDL must be rolled back");

    const migRes = await client.query("SELECT version FROM schema_migrations ORDER BY version");
    assert.deepEqual(
      migRes.rows.map((r) => r.version),
      ["001_add_user_role.sql"],
      "Failed migration version must not be recorded in schema_migrations",
    );

    const lockRes = await client.query(
      "SELECT COUNT(*)::int AS c FROM pg_locks WHERE locktype = 'advisory'",
    );
    assert.equal(lockRes.rows[0].c, 0, "Advisory lock must be released after migration rollback");
  });
});

test("(h) partial seed mismatch fails without deleting or overwriting existing data", async () => {
  const dbUrl = await createTempDatabase("unigo_case_h");
  const { logger } = createMemoryLogger();

  await initializeDatabase({ databaseUrl: dbUrl, seedDemo: false, logger });

  await withDbClient(dbUrl, async (client) => {
    const uttRes = await client.query(
      `INSERT INTO campuses (name, slug, address)
       VALUES ('Custom UTT', 'utt-demo', 'Custom Address Keep Me')
       RETURNING id`,
    );
    await client.query(
      `INSERT INTO campuses (name, slug, address)
       VALUES ('Custom HUST', 'hust', 'HUST Keep Me')`,
    );
    await client.query(
      `INSERT INTO places (campus_id, name, slug, category, address, source_type, moderation_status)
       VALUES ($1, 'Custom Place Keep Me', 'bep-nha-minh', 'food', 'Keep Address', 'seed', 'approved')`,
      [uttRes.rows[0].id],
    );
  });

  await assert.rejects(
    () => initializeDatabase({ databaseUrl: dbUrl, seedDemo: true, logger }),
    (error) => {
      assert.equal(error.code, "PARTIAL_SEED_MISMATCH");
      assert.match(error.message, /campuses=2\/4/);
      assert.match(error.message, /demoPlaces=1\/80/);
      return true;
    },
  );

  await withDbClient(dbUrl, async (client) => {
    const campuses = await client.query("SELECT slug, address FROM campuses ORDER BY slug");
    assert.deepEqual(campuses.rows, [
      { slug: "hust", address: "HUST Keep Me" },
      { slug: "utt-demo", address: "Custom Address Keep Me" },
    ]);

    const places = await client.query("SELECT slug, name FROM places");
    assert.deepEqual(places.rows, [{ slug: "bep-nha-minh", name: "Custom Place Keep Me" }]);
  });
});

test("(i) SEED_DEMO=false and unset SEED_DEMO create schema without seeding demo places", async () => {
  const dbUrlFalse = await createTempDatabase("unigo_case_i_false");
  const { logger } = createMemoryLogger();

  const res = await initializeDatabase({ databaseUrl: dbUrlFalse, seedDemo: false, logger });
  assert.equal(res.schemaApplied, true);
  assert.equal(res.seedStatus, "disabled");

  await withDbClient(dbUrlFalse, async (client) => {
    assert.equal((await client.query("SELECT COUNT(*)::int AS c FROM campuses")).rows[0].c, 0);
    assert.equal((await client.query("SELECT COUNT(*)::int AS c FROM places")).rows[0].c, 0);
  });

  // Also confirm CLI defaults SEED_DEMO to false when unset.
  const dbUrlUnset = await createTempDatabase("unigo_case_i_unset");
  const cliRes = await runInitCli({ DATABASE_URL: dbUrlUnset, DB_SSL: "false" });
  assert.equal(cliRes.code, 0, cliRes.stderr);

  await withDbClient(dbUrlUnset, async (client) => {
    assert.equal((await client.query("SELECT COUNT(*)::int AS c FROM campuses")).rows[0].c, 0);
    assert.equal((await client.query("SELECT COUNT(*)::int AS c FROM places")).rows[0].c, 0);
  });
});

test("(j) sanitized logging never leaks DATABASE_URL, password, secret, or raw pg error object", async () => {
  const dbUrl = await createTempDatabase("unigo_case_j");
  const { entries: okEntries, logger: okLogger } = createMemoryLogger();

  await initializeDatabase({
    databaseUrl: dbUrl,
    seedDemo: false,
    extraSecrets: [FAKE_JWT_SECRET],
    logger: okLogger,
  });

  const okLogs = okEntries.map((e) => e.msg).join("\n");
  assert.doesNotMatch(okLogs, /postgresql:\/\//i);
  if (activePassword) {
    assert.equal(okLogs.includes(activePassword), false);
    assert.equal(okLogs.includes(encodeURIComponent(activePassword)), false);
  }
  assert.equal(okLogs.includes(FAKE_JWT_SECRET), false);

  // Trigger auth failure with a secret password in DATABASE_URL.
  const badPassword = "LeakCheck_Secret_Password_42!";
  const badUrl = buildDbUrl("unigo_case_j", badPassword);
  const { entries: failEntries, logger: failLogger } = createMemoryLogger();

  await assert.rejects(() =>
    initializeDatabase({
      databaseUrl: badUrl,
      seedDemo: false,
      extraSecrets: [FAKE_JWT_SECRET],
      logger: failLogger,
    }),
  );

  const failLogs = failEntries.map((e) => e.msg).join("\n");
  assert.match(failLogs, /stage=connect status=failed code=28P01/);
  assert.doesNotMatch(failLogs, /postgresql:\/\//i);
  assert.equal(failLogs.includes(badPassword), false);
  assert.equal(failLogs.includes(encodeURIComponent(badPassword)), false);
  assert.equal(failLogs.includes(FAKE_JWT_SECRET), false);

  // Verify backend/src/db/pool.js error handler & sanitizePgError.
  process.env.DATABASE_URL = dbUrl;
  process.env.JWT_SECRET = FAKE_JWT_SECRET;
  process.env.DB_SSL = "false";
  appPoolModule = await import("../src/db/pool.js");

  const capturedPoolErrors = [];
  const originalConsoleError = console.error;
  console.error = (...args) => capturedPoolErrors.push(args);
  try {
    const fakePgError = new Error(
      `connection failed for ${dbUrl} password=${PG_PASSWORD} token=secret_tok_999`,
    );
    fakePgError.code = "08006";
    fakePgError.connectionParameters = { password: PG_PASSWORD };
    appPoolModule.pool.emit("error", fakePgError);
  } finally {
    console.error = originalConsoleError;
  }

  assert.equal(capturedPoolErrors.length, 1);
  assert.equal(capturedPoolErrors[0].length, 1, "pool.on('error') must log a sanitized string, not raw error object");
  const poolLogLine = String(capturedPoolErrors[0][0]);
  assert.match(poolLogLine, /code=08006/);
  assert.doesNotMatch(poolLogLine, /postgresql:\/\//i);
  assert.equal(poolLogLine.includes(PG_PASSWORD), false);
  assert.equal(poolLogLine.includes(encodeURIComponent(PG_PASSWORD)), false);
  assert.equal(poolLogLine.includes("secret_tok_999"), false);
});

test("(k) CLI script backend/scripts/init-db.js exits 0 on success and non-zero on failure", async () => {
  const dbUrlOk = await createTempDatabase("unigo_case_k_ok");
  const okRun = await runInitCli({
    DATABASE_URL: dbUrlOk,
    DB_SSL: "false",
    SEED_DEMO: "true",
  });
  assert.equal(okRun.code, 0, `Expected exit 0, got ${okRun.code}: ${okRun.stderr}`);
  assert.match(okRun.stdout, /stage=complete status=ok/);
  assert.doesNotMatch(okRun.stdout + okRun.stderr, /postgresql:\/\//i);
  assert.equal((okRun.stdout + okRun.stderr).includes(PG_PASSWORD), false);

  // Failure 1: missing DATABASE_URL.
  const missingUrlRun = await runInitCli({ DATABASE_URL: "" });
  assert.notEqual(missingUrlRun.code, 0);
  assert.match(missingUrlRun.stderr, /code=CONFIG_ERROR/);

  // Failure 2: bad password -> non-zero exit & sanitized stderr.
  const secretWrongPw = "CliWrongSecretPw_777!";
  const badAuthRun = await runInitCli({
    DATABASE_URL: buildDbUrl("unigo_case_k_ok", secretWrongPw),
    DB_SSL: "false",
  });
  assert.notEqual(badAuthRun.code, 0);
  assert.match(badAuthRun.stderr, /code=28P01/);
  assert.equal(badAuthRun.stderr.includes(secretWrongPw), false);
  assert.doesNotMatch(badAuthRun.stderr, /postgresql:\/\//i);

  // Failure 3: partial schema -> non-zero exit & lists missing tables.
  const dbUrlPartial = await createTempDatabase("unigo_case_k_partial");
  await withDbClient(dbUrlPartial, async (client) => {
    await client.query("CREATE TABLE campuses (id BIGINT PRIMARY KEY, slug TEXT NOT NULL);");
  });
  const partialRun = await runInitCli({
    DATABASE_URL: dbUrlPartial,
    DB_SSL: "false",
    SEED_DEMO: "false",
  });
  assert.notEqual(partialRun.code, 0);
  assert.match(partialRun.stderr, /code=PARTIAL_SCHEMA/);
  assert.match(partialRun.stderr, /places/);
});
