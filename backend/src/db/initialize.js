import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;

export const DEFAULT_ROOT_DIR = fileURLToPath(new URL("../../..", import.meta.url));
export const ADVISORY_LOCK_KEY = "784219503184726190";
export const DEFAULT_LOCK_TIMEOUT_MS = 30_000;

export const REQUIRED_TABLES = Object.freeze([
  "campuses",
  "users",
  "places",
  "place_menu_items",
  "favorites",
  "trip_plans",
  "trip_plan_items",
  "reviews",
]);

export const MIGRATIONS = Object.freeze([
  Object.freeze({
    version: "001_add_user_role.sql",
    relativePath: "migrations/001_add_user_role.sql",
  }),
  Object.freeze({
    version: "002_add_osm_place_metadata.sql",
    relativePath: "migrations/002_add_osm_place_metadata.sql",
  }),
]);

export const REQUIRED_SQL_FILES = Object.freeze([
  "schema.sql",
  ...MIGRATIONS.map((migration) => migration.relativePath),
  "seed.sql",
]);

export const DEMO_CAMPUS_SLUGS = Object.freeze([
  "utt-demo",
  "hust",
  "neu",
  "thuong-mai",
]);

export const EXPECTED_DEMO_PLACE_COUNT = 80;

export class DbInitError extends Error {
  constructor(code, stage, message) {
    super(message);
    this.name = "DbInitError";
    this.code = code;
    this.stage = stage;
  }
}

export function collectSecrets(databaseUrl, extraSecrets = []) {
  const secrets = new Set();
  if (typeof databaseUrl === "string" && databaseUrl.trim()) {
    const trimmed = databaseUrl.trim();
    secrets.add(trimmed);
    try {
      const parsed = new URL(trimmed);
      if (parsed.password) {
        secrets.add(parsed.password);
        const decoded = decodeURIComponent(parsed.password);
        if (decoded) secrets.add(decoded);
      }
    } catch {
      // Ignore unparseable URL; regex redaction still applies.
    }
  }

  for (const candidate of extraSecrets) {
    if (typeof candidate === "string" && candidate.trim().length >= 6) {
      secrets.add(candidate.trim());
    }
  }

  return [...secrets].sort((a, b) => b.length - a.length);
}

export function sanitizeLogText(text, secrets = []) {
  let result = typeof text === "string" ? text : String(text ?? "");

  for (const secret of secrets) {
    if (secret) {
      result = result.split(secret).join("[REDACTED]");
    }
  }

  result = result
    .replace(/\b(?:postgres(?:ql)?|https?):\/\/[^\s"'`]+/gi, "[REDACTED_URL]")
    .replace(
      /\b(password|passwd|pwd|secret|token|cookie|authorization|api[_-]?key|database_url|jwt_secret)\s*[:=]\s*[^\s,;'"`]+/gi,
      "$1=[REDACTED]",
    );

  return result;
}

export function sanitizeDatabaseError(error, secrets = []) {
  const code =
    typeof error?.code === "string" && error.code.trim()
      ? error.code.trim()
      : "UNKNOWN";
  const rawMessage =
    typeof error?.message === "string" && error.message.trim()
      ? error.message.trim()
      : "Database initialization failed";

  return {
    code,
    message: sanitizeLogText(rawMessage, secrets),
  };
}

function defaultLogger() {
  return {
    info: (line) => console.log(line),
    warn: (line) => console.warn(line),
    error: (line) => console.error(line),
  };
}

function normalizeNewlines(content) {
  return content.replace(/\r\n/g, "\n");
}

function isDirectory(targetPath) {
  try {
    return fs.statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

function isFile(targetPath) {
  try {
    return fs.statSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function stripSqlComments(segment) {
  let output = "";
  let i = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let dollarTag = null;

  while (i < segment.length) {
    const ch = segment[i];
    const next = segment[i + 1];

    if (dollarTag !== null) {
      if (segment.startsWith(dollarTag, i)) {
        output += dollarTag;
        i += dollarTag.length;
        dollarTag = null;
      } else {
        output += ch;
        i += 1;
      }
      continue;
    }

    if (inSingleQuote) {
      output += ch;
      if (ch === "'" && next === "'") {
        output += next;
        i += 2;
      } else if (ch === "'") {
        inSingleQuote = false;
        i += 1;
      } else {
        i += 1;
      }
      continue;
    }

    if (inDoubleQuote) {
      output += ch;
      if (ch === '"' && next === '"') {
        output += next;
        i += 2;
      } else if (ch === '"') {
        inDoubleQuote = false;
        i += 1;
      } else {
        i += 1;
      }
      continue;
    }

    if (ch === "-" && next === "-") {
      i += 2;
      while (i < segment.length && segment[i] !== "\n") {
        i += 1;
      }
      continue;
    }

    if (ch === "/" && next === "*") {
      let depth = 1;
      i += 2;
      while (i < segment.length && depth > 0) {
        if (segment[i] === "/" && segment[i + 1] === "*") {
          depth += 1;
          i += 2;
        } else if (segment[i] === "*" && segment[i + 1] === "/") {
          depth -= 1;
          i += 2;
        } else {
          i += 1;
        }
      }
      output += " ";
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      output += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inDoubleQuote = true;
      output += ch;
      i += 1;
      continue;
    }

    if (ch === "$") {
      const match = segment.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (match) {
        dollarTag = match[0];
        output += dollarTag;
        i += dollarTag.length;
        continue;
      }
    }

    output += ch;
    i += 1;
  }

  return output;
}

function isTransactionBoundaryStatement(segment) {
  const cleaned = stripSqlComments(segment)
    .trim()
    .replace(/;+$/, "")
    .trim();

  if (!cleaned) return false;

  return /^(?:BEGIN(?:\s+(?:WORK|TRANSACTION))?|START\s+TRANSACTION|COMMIT(?:\s+(?:WORK|TRANSACTION))?|END(?:\s+(?:WORK|TRANSACTION))?)$/i.test(
    cleaned,
  );
}

/**
 * Strips top-level BEGIN/COMMIT transaction control statements while preserving
 * all inner SQL statements including PL/pgSQL DO $$ BEGIN ... END $$; blocks.
 */
export function unwrapTransactionSql(sql) {
  const statements = [];
  let start = 0;
  let i = 0;
  let inSingleQuote = false;
  let escapeBackslash = false;
  let inDoubleQuote = false;
  let dollarTag = null;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (dollarTag !== null) {
      if (sql.startsWith(dollarTag, i)) {
        i += dollarTag.length;
        dollarTag = null;
      } else {
        i += 1;
      }
      continue;
    }

    if (inSingleQuote) {
      if (escapeBackslash && ch === "\\" && i + 1 < sql.length) {
        i += 2;
      } else if (ch === "'" && next === "'") {
        i += 2;
      } else if (ch === "'") {
        inSingleQuote = false;
        escapeBackslash = false;
        i += 1;
      } else {
        i += 1;
      }
      continue;
    }

    if (inDoubleQuote) {
      if (ch === '"' && next === '"') {
        i += 2;
      } else if (ch === '"') {
        inDoubleQuote = false;
        i += 1;
      } else {
        i += 1;
      }
      continue;
    }

    if (ch === "-" && next === "-") {
      i += 2;
      while (i < sql.length && sql[i] !== "\n") {
        i += 1;
      }
      continue;
    }

    if (ch === "/" && next === "*") {
      let depth = 1;
      i += 2;
      while (i < sql.length && depth > 0) {
        if (sql[i] === "/" && sql[i + 1] === "*") {
          depth += 1;
          i += 2;
        } else if (sql[i] === "*" && sql[i + 1] === "/") {
          depth -= 1;
          i += 2;
        } else {
          i += 1;
        }
      }
      continue;
    }

    if (ch === "'") {
      const prev = i > 0 ? sql[i - 1] : "";
      const prevPrev = i > 1 ? sql[i - 2] : "";
      escapeBackslash = (prev === "E" || prev === "e") && !/[A-Za-z0-9_$]/.test(prevPrev);
      inSingleQuote = true;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inDoubleQuote = true;
      i += 1;
      continue;
    }

    if (ch === "$") {
      const match = sql.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (match) {
        dollarTag = match[0];
        i += dollarTag.length;
        continue;
      }
    }

    if (ch === ";") {
      const segment = sql.slice(start, i + 1);
      if (!isTransactionBoundaryStatement(segment)) {
        statements.push(segment);
      }
      start = i + 1;
      i += 1;
      continue;
    }

    i += 1;
  }

  const trailing = sql.slice(start);
  if (trailing.trim() && !isTransactionBoundaryStatement(trailing)) {
    statements.push(trailing);
  }

  return statements.join("").trim();
}

export function extractDemoPlaceSlugs(seedSql) {
  const campusPattern = DEMO_CAMPUS_SLUGS.map((slug) =>
    slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  ).join("|");
  const rowRegex = new RegExp(
    `\\(\\s*'(${campusPattern})'\\s*,\\s*'([a-z0-9-]+)'\\s*,`,
    "g",
  );

  const slugs = [];
  const seen = new Set();
  for (const match of seedSql.matchAll(rowRegex)) {
    const slug = match[2];
    if (!seen.has(slug)) {
      seen.add(slug);
      slugs.push(slug);
    }
  }
  return slugs;
}

export function resolveAndLoadSqlFiles(rootDir = DEFAULT_ROOT_DIR) {
  const candidates = [
    { label: "postgresql", dir: path.join(rootDir, "postgresql") },
    { label: "database/postgresql", dir: path.join(rootDir, "database", "postgresql") },
  ];

  const existingDirs = candidates.filter((candidate) => isDirectory(candidate.dir));

  if (existingDirs.length === 0) {
    throw new DbInitError(
      "SQL_FILES_MISSING",
      "sql_check",
      "No SQL directory found. Checked postgresql/ and database/postgresql/.",
    );
  }

  const loadedByCandidate = existingDirs.map((candidate) => {
    const files = {};
    const missing = [];
    for (const relPath of REQUIRED_SQL_FILES) {
      const fullPath = path.join(candidate.dir, ...relPath.split("/"));
      if (!isFile(fullPath)) {
        missing.push(relPath);
      } else {
        files[relPath] = normalizeNewlines(fs.readFileSync(fullPath, "utf8"));
      }
    }
    return { ...candidate, files, missing };
  });

  if (loadedByCandidate.length === 2) {
    const [primary, secondary] = loadedByCandidate;
    const issues = [];

    for (const relPath of REQUIRED_SQL_FILES) {
      const inPrimary = Object.prototype.hasOwnProperty.call(primary.files, relPath);
      const inSecondary = Object.prototype.hasOwnProperty.call(secondary.files, relPath);

      if (!inPrimary && !inSecondary) {
        issues.push(`${relPath} (missing in both ${primary.label}/ and ${secondary.label}/)`);
      } else if (!inPrimary) {
        issues.push(`${relPath} (missing in ${primary.label}/, present in ${secondary.label}/)`);
      } else if (!inSecondary) {
        issues.push(`${relPath} (present in ${primary.label}/, missing in ${secondary.label}/)`);
      } else if (primary.files[relPath] !== secondary.files[relPath]) {
        issues.push(`${relPath} (content differs between ${primary.label}/ and ${secondary.label}/)`);
      }
    }

    if (issues.length > 0) {
      throw new DbInitError(
        "SQL_FILES_MISMATCH",
        "sql_check",
        `Both postgresql/ and database/postgresql/ exist but do not match: ${issues.join("; ")}`,
      );
    }
  }

  const chosen = loadedByCandidate[0];
  if (chosen.missing.length > 0) {
    throw new DbInitError(
      "SQL_FILES_MISSING",
      "sql_check",
      `Missing required SQL files in ${chosen.label}/: ${chosen.missing.join(", ")}`,
    );
  }

  const demoPlaceSlugs = extractDemoPlaceSlugs(chosen.files["seed.sql"]);
  if (demoPlaceSlugs.length !== EXPECTED_DEMO_PLACE_COUNT) {
    throw new DbInitError(
      "SQL_FILES_INVALID",
      "sql_check",
      `Expected ${EXPECTED_DEMO_PLACE_COUNT} demo place slugs in ${chosen.label}/seed.sql, found ${demoPlaceSlugs.length}.`,
    );
  }

  return {
    sourceLabel: chosen.label,
    dir: chosen.dir,
    files: chosen.files,
    demoPlaceSlugs,
  };
}

async function getSchemaInventory(client) {
  const schemaResult = await client.query("SELECT current_schema() AS schema_name");
  const schemaName = schemaResult.rows[0]?.schema_name;
  if (!schemaName) {
    throw new DbInitError(
      "SCHEMA_UNAVAILABLE",
      "inventory",
      "Active PostgreSQL schema (current_schema()) is null.",
    );
  }

  const tablesResult = await client.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = $1
       AND table_type = 'BASE TABLE'
       AND table_name = ANY($2::text[])`,
    [schemaName, REQUIRED_TABLES],
  );

  const existingTables = new Set(tablesResult.rows.map((row) => row.table_name));
  const missingTables = REQUIRED_TABLES.filter((table) => !existingTables.has(table));

  return { schemaName, existingTables, missingTables };
}

async function getAppliedMigrations(client, schemaName) {
  const existsResult = await client.query(
    `SELECT 1
     FROM information_schema.tables
     WHERE table_schema = $1
       AND table_type = 'BASE TABLE'
       AND table_name = 'schema_migrations'`,
    [schemaName],
  );

  if (existsResult.rowCount === 0) {
    return new Set();
  }

  const rowsResult = await client.query("SELECT version FROM schema_migrations");
  return new Set(rowsResult.rows.map((row) => row.version));
}

async function verifyPostMigrationSchema(client, schemaName) {
  const failures = [];

  const { missingTables } = await getSchemaInventory(client);
  if (missingTables.length > 0) {
    failures.push(`missing tables: ${missingTables.join(", ")}`);
  }

  const columnsResult = await client.query(
    `SELECT table_name, column_name, is_nullable, column_default
     FROM information_schema.columns
     WHERE table_schema = $1
       AND (
         (table_name = 'users' AND column_name = 'role')
         OR (table_name = 'places' AND column_name IN ('source_url', 'photo_url', 'address', 'is_open'))
       )`,
    [schemaName],
  );

  const columnMap = new Map(
    columnsResult.rows.map((row) => [`${row.table_name}.${row.column_name}`, row]),
  );

  if (!columnMap.has("users.role")) {
    failures.push("missing column users.role");
  }
  if (!columnMap.has("places.source_url")) {
    failures.push("missing column places.source_url");
  }
  if (!columnMap.has("places.photo_url")) {
    failures.push("missing column places.photo_url");
  }

  const addressCol = columnMap.get("places.address");
  if (!addressCol) {
    failures.push("missing column places.address");
  } else if (addressCol.is_nullable !== "YES") {
    failures.push("places.address must be nullable");
  }

  const isOpenCol = columnMap.get("places.is_open");
  if (!isOpenCol) {
    failures.push("missing column places.is_open");
  } else {
    if (isOpenCol.is_nullable !== "YES") {
      failures.push("places.is_open must be nullable");
    }
    const rawDefault = isOpenCol.column_default;
    const hasNonNullDefault =
      rawDefault !== null && !/^null(?:::[a-z0-9_.\s"]+)*$/i.test(String(rawDefault).trim());
    if (hasNonNullDefault) {
      failures.push(`places.is_open must default to NULL (found ${rawDefault})`);
    }
  }

  const constraintsResult = await client.query(
    `SELECT t.relname AS table_name,
            c.conname AS constraint_name,
            pg_get_constraintdef(c.oid) AS constraint_def
     FROM pg_constraint c
     JOIN pg_class t ON t.oid = c.conrelid
     JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = $1
       AND (
         (t.relname = 'users' AND c.conname = 'users_role_valid')
         OR (t.relname = 'places' AND c.conname = 'places_source_type_valid')
       )`,
    [schemaName],
  );

  const constraintMap = new Map(
    constraintsResult.rows.map((row) => [`${row.table_name}.${row.constraint_name}`, row.constraint_def]),
  );

  const usersRoleConstraint = constraintMap.get("users.users_role_valid");
  if (!usersRoleConstraint) {
    failures.push("missing constraint users_role_valid");
  } else if (!usersRoleConstraint.includes("student") || !usersRoleConstraint.includes("admin")) {
    failures.push("constraint users_role_valid does not allow expected roles");
  }

  const placesSourceTypeConstraint = constraintMap.get("places.places_source_type_valid");
  if (!placesSourceTypeConstraint) {
    failures.push("missing constraint places_source_type_valid");
  } else {
    const requiredSources = ["seed", "nominatim", "openstreetmap", "user_submitted"];
    const missingSources = requiredSources.filter(
      (source) => !placesSourceTypeConstraint.includes(source),
    );
    if (missingSources.length > 0) {
      failures.push(
        `constraint places_source_type_valid missing allowed values: ${missingSources.join(", ")}`,
      );
    }
  }

  if (failures.length > 0) {
    throw new DbInitError(
      "SCHEMA_VERIFICATION_FAILED",
      "verify",
      `Post-migration schema verification failed in "${schemaName}": ${failures.join("; ")}`,
    );
  }
}

async function inspectDemoSeedState(client, demoPlaceSlugs) {
  const campusResult = await client.query(
    "SELECT slug FROM campuses WHERE slug = ANY($1::text[])",
    [DEMO_CAMPUS_SLUGS],
  );
  const presentCampusSlugs = new Set(campusResult.rows.map((row) => row.slug));
  const missingCampusSlugs = DEMO_CAMPUS_SLUGS.filter((slug) => !presentCampusSlugs.has(slug));

  const demoPlacesResult = await client.query(
    "SELECT slug, source_type FROM places WHERE slug = ANY($1::text[])",
    [demoPlaceSlugs],
  );
  const presentDemoPlaceSlugs = new Set(demoPlacesResult.rows.map((row) => row.slug));
  const missingDemoPlaceSlugs = demoPlaceSlugs.filter((slug) => !presentDemoPlaceSlugs.has(slug));

  const seedTypeResult = await client.query(
    "SELECT slug FROM places WHERE source_type = 'seed'",
  );
  const demoPlaceSlugSet = new Set(demoPlaceSlugs);
  const unexpectedSeedSlugs = seedTypeResult.rows
    .map((row) => row.slug)
    .filter((slug) => !demoPlaceSlugSet.has(slug));

  return {
    presentCampusSlugs,
    missingCampusSlugs,
    presentDemoPlaceSlugs,
    missingDemoPlaceSlugs,
    unexpectedSeedSlugs,
  };
}

function formatSeedMismatchMessage(state, expectedPlaceCount) {
  const parts = [
    `campuses=${state.presentCampusSlugs.size}/${DEMO_CAMPUS_SLUGS.length}`,
    `demoPlaces=${state.presentDemoPlaceSlugs.size}/${expectedPlaceCount}`,
  ];

  if (state.missingCampusSlugs.length > 0) {
    parts.push(`missingCampuses=[${state.missingCampusSlugs.join(", ")}]`);
  }

  if (state.missingDemoPlaceSlugs.length > 0) {
    const sample = state.missingDemoPlaceSlugs.slice(0, 5).join(", ");
    const suffix = state.missingDemoPlaceSlugs.length > 5 ? ", ..." : "";
    parts.push(
      `missingDemoPlaces=${state.missingDemoPlaceSlugs.length} (sample: ${sample}${suffix})`,
    );
  }

  if (state.unexpectedSeedSlugs.length > 0) {
    parts.push(`unexpectedSeedSlugs=${state.unexpectedSeedSlugs.length}`);
  }

  return `Partial or mismatched demo seed detected; refusing to delete or overwrite existing rows (${parts.join("; ")})`;
}

export async function initializeDatabase(options = {}) {
  const logger = options.logger ?? defaultLogger();
  const rootDir = options.rootDir ?? DEFAULT_ROOT_DIR;
  const seedDemo = options.seedDemo === true;
  const lockTimeoutMs =
    Number.isInteger(options.lockTimeoutMs) && options.lockTimeoutMs > 0
      ? options.lockTimeoutMs
      : DEFAULT_LOCK_TIMEOUT_MS;

  const databaseUrl =
    typeof options.databaseUrl === "string"
      ? options.databaseUrl.trim()
      : process.env.DATABASE_URL?.trim();
  const dbSsl = options.dbSsl ?? process.env.DB_SSL === "true";

  const secrets = collectSecrets(databaseUrl, [
    process.env.JWT_SECRET,
    ...(Array.isArray(options.extraSecrets) ? options.extraSecrets : []),
  ]);

  const logInfo = (message) => logger.info(sanitizeLogText(message, secrets));
  const logError = (stage, error) => {
    const sanitized = sanitizeDatabaseError(error, secrets);
    logger.error(
      `[db:init] stage=${stage} status=failed code=${sanitized.code} message=${sanitized.message}`,
    );
    return sanitized;
  };

  let stage = "sql_check";
  let ownsPool = false;
  let pool = options.pool ?? null;
  let client = null;
  let lockAcquired = false;
  let inTransaction = false;

  try {
    const sqlFiles = resolveAndLoadSqlFiles(rootDir);
    logInfo(
      `[db:init] stage=sql_check status=ok source=${sqlFiles.sourceLabel} files=${REQUIRED_SQL_FILES.length}`,
    );

    stage = "connect";
    if (!pool) {
      if (!databaseUrl) {
        throw new DbInitError(
          "CONFIG_ERROR",
          "connect",
          "Missing required environment variable: DATABASE_URL",
        );
      }

      pool = new Pool({
        connectionString: databaseUrl,
        ssl: dbSsl ? { rejectUnauthorized: true } : undefined,
        max: 4,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: options.connectionTimeoutMillis ?? 5_000,
      });
      ownsPool = true;

      pool.on("error", (poolError) => {
        logError("pool", poolError);
      });
    }

    client = await pool.connect();

    stage = "lock";
    await client.query("SELECT set_config('lock_timeout', $1, false)", [`${lockTimeoutMs}ms`]);
    await client.query("SELECT pg_advisory_lock($1::bigint)", [ADVISORY_LOCK_KEY]);
    lockAcquired = true;
    await client.query("SELECT set_config('lock_timeout', '0', false)");
    logInfo(`[db:init] stage=lock status=acquired timeoutMs=${lockTimeoutMs}`);

    stage = "inventory";
    const { schemaName, existingTables, missingTables } = await getSchemaInventory(client);
    logInfo(
      `[db:init] stage=inventory schema=${schemaName} existingTables=${existingTables.size}/${REQUIRED_TABLES.length}`,
    );

    if (existingTables.size > 0 && existingTables.size < REQUIRED_TABLES.length) {
      throw new DbInitError(
        "PARTIAL_SCHEMA",
        "inventory",
        `Incomplete schema "${schemaName}": found ${existingTables.size}/${REQUIRED_TABLES.length} required tables; missing tables: ${missingTables.join(", ")}`,
      );
    }

    stage = "schema";
    let schemaApplied = false;
    if (existingTables.size === 0) {
      const schemaSql = unwrapTransactionSql(sqlFiles.files["schema.sql"]);
      await client.query("BEGIN");
      inTransaction = true;
      await client.query(schemaSql);
      await client.query("COMMIT");
      inTransaction = false;
      schemaApplied = true;
      logInfo(`[db:init] stage=schema status=applied tables=${REQUIRED_TABLES.length}`);
    } else {
      logInfo(`[db:init] stage=schema status=present tables=${REQUIRED_TABLES.length}`);
    }

    stage = "migrations";
    const appliedSet = await getAppliedMigrations(client, schemaName);
    const migrationsApplied = [];
    const migrationsSkipped = [];

    for (const migration of MIGRATIONS) {
      if (appliedSet.has(migration.version)) {
        migrationsSkipped.push(migration.version);
        continue;
      }

      const migrationSql = unwrapTransactionSql(sqlFiles.files[migration.relativePath]);
      await client.query("BEGIN");
      inTransaction = true;
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await client.query(migrationSql);
      await client.query(
        "INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING",
        [migration.version],
      );
      await client.query("COMMIT");
      inTransaction = false;
      migrationsApplied.push(migration.version);
    }

    logInfo(
      `[db:init] stage=migrations applied=${migrationsApplied.length} skipped=${migrationsSkipped.length} total=${MIGRATIONS.length}`,
    );

    stage = "verify";
    await verifyPostMigrationSchema(client, schemaName);
    logInfo(`[db:init] stage=verify status=ok schema=${schemaName}`);

    stage = "seed";
    let seedStatus = "disabled";
    let campusCount = null;
    let demoPlaceCount = null;

    if (!seedDemo) {
      logInfo("[db:init] stage=seed status=disabled");
    } else {
      const stateBefore = await inspectDemoSeedState(client, sqlFiles.demoPlaceSlugs);
      const isCompletelyUnseeded =
        stateBefore.presentCampusSlugs.size === 0 &&
        stateBefore.presentDemoPlaceSlugs.size === 0 &&
        stateBefore.unexpectedSeedSlugs.length === 0;
      const isCompletelySeeded =
        stateBefore.presentCampusSlugs.size === DEMO_CAMPUS_SLUGS.length &&
        stateBefore.presentDemoPlaceSlugs.size === sqlFiles.demoPlaceSlugs.length &&
        stateBefore.unexpectedSeedSlugs.length === 0;

      if (isCompletelySeeded) {
        seedStatus = "skipped_already_seeded";
        campusCount = stateBefore.presentCampusSlugs.size;
        demoPlaceCount = stateBefore.presentDemoPlaceSlugs.size;
        logInfo(
          `[db:init] stage=seed status=skipped reason=already_seeded campuses=${campusCount} demoPlaces=${demoPlaceCount}`,
        );
      } else if (isCompletelyUnseeded) {
        const seedSql = unwrapTransactionSql(sqlFiles.files["seed.sql"]);
        await client.query("BEGIN");
        inTransaction = true;
        await client.query(seedSql);

        const stateAfter = await inspectDemoSeedState(client, sqlFiles.demoPlaceSlugs);
        if (
          stateAfter.presentCampusSlugs.size !== DEMO_CAMPUS_SLUGS.length ||
          stateAfter.presentDemoPlaceSlugs.size !== sqlFiles.demoPlaceSlugs.length
        ) {
          throw new DbInitError(
            "SEED_VERIFICATION_FAILED",
            "seed",
            `Demo seed verification failed after running seed.sql (${formatSeedMismatchMessage(
              stateAfter,
              sqlFiles.demoPlaceSlugs.length,
            )})`,
          );
        }

        await client.query("COMMIT");
        inTransaction = false;
        seedStatus = "applied";
        campusCount = stateAfter.presentCampusSlugs.size;
        demoPlaceCount = stateAfter.presentDemoPlaceSlugs.size;
        logInfo(
          `[db:init] stage=seed status=applied campuses=${campusCount} demoPlaces=${demoPlaceCount}`,
        );
      } else {
        throw new DbInitError(
          "PARTIAL_SEED_MISMATCH",
          "seed",
          formatSeedMismatchMessage(stateBefore, sqlFiles.demoPlaceSlugs.length),
        );
      }
    }

    stage = "complete";
    logInfo("[db:init] stage=complete status=ok");

    return {
      schemaName,
      sqlSource: sqlFiles.sourceLabel,
      schemaApplied,
      existingTableCount: existingTables.size,
      migrationsApplied,
      migrationsSkipped,
      seedStatus,
      campusCount,
      demoPlaceCount,
    };
  } catch (error) {
    if (inTransaction && client) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Ignore rollback failure when connection is already closed.
      }
      inTransaction = false;
    }

    const sanitized = logError(stage, error);
    if (error instanceof DbInitError) {
      throw new DbInitError(sanitized.code, error.stage || stage, sanitized.message);
    }
    throw new DbInitError(sanitized.code, stage, sanitized.message);
  } finally {
    if (client) {
      if (inTransaction) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // Ignore rollback failure during cleanup.
        }
      }

      if (lockAcquired) {
        try {
          await client.query("SELECT pg_advisory_unlock($1::bigint)", [ADVISORY_LOCK_KEY]);
        } catch (unlockError) {
          logError("unlock", unlockError);
        }
      }

      try {
        await client.query("SELECT set_config('lock_timeout', '0', false)");
      } catch {
        // Ignore reset failure if connection already closed.
      }

      client.release();
    }

    if (ownsPool && pool) {
      try {
        await pool.end();
      } catch (closeError) {
        logError("pool_close", closeError);
      }
    }
  }
}
