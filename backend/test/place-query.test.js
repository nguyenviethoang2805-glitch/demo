import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/unigo_test";
process.env.JWT_SECRET = "0123456789abcdef0123456789abcdef";

const [{ pool }, { listPlaces }] = await Promise.all([
  import("../src/db/pool.js"),
  import("../src/services/placeService.js"),
]);

test("place filters use parameterized SQL and return paginated results", async () => {
  const originalQuery = pool.query.bind(pool);
  const calls = [];
  pool.query = async (sql, values) => {
    calls.push({ sql, values });
    return sql.includes("COUNT(*)")
      ? { rows: [{ total: 1 }] }
      : { rows: [{ id: "1", name: "Quán mẫu" }] };
  };

  try {
    const result = await listPlaces({
      campusId: "1",
      category: "Cà phê",
      subcategory: "Matcha",
      maxDistance: "3",
      budgetRange: "35k-70k",
      q: "cà phê",
      sort: "cheap",
    });

    assert.equal(result.pagination.total, 1);
    assert.equal(result.data[0].name, "Quán mẫu");
    assert.equal(calls.length, 2);
    assert.ok(calls[0].sql.includes('ORDER BY "avgPrice" ASC'));
    assert.ok(calls[0].sql.includes("LIMIT $9 OFFSET $10"));
    assert.ok(calls[0].sql.includes("p.reviews_count AS reviews"));
    assert.ok(calls[0].sql.includes("p.is_open AS open"));
    assert.ok(calls[0].sql.includes('p.source_url AS "sourceUrl"'));
    assert.ok(calls[0].sql.includes('p.photo_url AS "photoUrl"'));
    assert.ok(calls[0].sql.includes("distance_km") === false);
    assert.ok(calls[0].sql.includes("ILIKE"));
    assert.ok(calls[0].sql.includes("plainto_tsquery"));
    assert.ok(calls[0].values.includes("cà phê"));
    assert.ok(calls[0].values.includes("%cà phê%"));
    assert.ok(calls[0].values.includes(35000));
    assert.ok(calls[0].values.includes(70000));
    assert.equal(calls[0].values.at(-2), 24);
    assert.equal(calls[0].values.at(-1), 0);
    assert.ok(!calls[0].sql.includes("Matcha"));
  } finally {
    pool.query = originalQuery;
    await pool.end();
  }
});
