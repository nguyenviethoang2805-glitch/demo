import test, { after } from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/unigo_test";
process.env.JWT_SECRET = "0123456789abcdef0123456789abcdef";

const [{ pool }, { listPlaces }] = await Promise.all([
  import("../src/db/pool.js"),
  import("../src/services/placeService.js"),
]);

after(async () => {
  await pool.end();
});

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
    assert.ok(calls[0].sql.includes('ORDER BY "avgPrice" ASC NULLS LAST, "distanceKm" ASC NULLS LAST'));
    assert.ok(calls[0].sql.includes("LIMIT $9 OFFSET $10"));
    assert.ok(calls[0].sql.includes("p.reviews_count AS reviews"));
    assert.ok(calls[0].sql.includes("p.is_open AS open"));
    assert.ok(calls[0].sql.includes('p.is_open AS "isOpen"'));
    assert.ok(calls[0].sql.includes('p.source_type AS "sourceType"'));
    assert.ok(calls[0].sql.includes('p.source_url AS "sourceUrl"'));
    assert.ok(calls[0].sql.includes('p.photo_url AS "photoUrl"'));
    assert.ok(calls[0].sql.includes("p.avg_price IS NOT NULL"));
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
  }
});

test("budgetRange boundaries exclude NULL prices and enforce exact exclusive/inclusive bounds", async () => {
  const originalQuery = pool.query.bind(pool);
  const calls = [];
  pool.query = async (sql, values) => {
    calls.push({ sql, values });
    return sql.includes("COUNT(*)") ? { rows: [{ total: 0 }] } : { rows: [] };
  };

  try {
    await listPlaces({ budgetRange: "under35", sort: "nearest" });
    assert.ok(calls[0].sql.includes("p.avg_price IS NOT NULL"));
    assert.ok(calls[0].sql.includes("p.avg_price < $1"));
    assert.equal(calls[0].values[0], 35000);
    assert.ok(calls[0].sql.includes('"distanceKm" ASC NULLS LAST'));

    calls.length = 0;
    await listPlaces({ budgetRange: "70to150", sort: "rating" });
    assert.ok(calls[0].sql.includes("p.avg_price IS NOT NULL"));
    assert.ok(calls[0].sql.includes("p.avg_price > $1"));
    assert.ok(calls[0].sql.includes("p.avg_price <= $2"));
    assert.equal(calls[0].values[0], 70000);
    assert.equal(calls[0].values[1], 150000);
    assert.ok(calls[0].sql.includes('rating DESC NULLS LAST, "distanceKm" ASC NULLS LAST'));

    calls.length = 0;
    await listPlaces({ budgetRange: "over150" });
    assert.ok(calls[0].sql.includes("p.avg_price IS NOT NULL"));
    assert.ok(calls[0].sql.includes("p.avg_price > $1"));
    assert.equal(calls[0].values[0], 150000);
  } finally {
    pool.query = originalQuery;
  }
});
