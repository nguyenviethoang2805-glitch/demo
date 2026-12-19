import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/unigo_test";
process.env.JWT_SECRET = "0123456789abcdef0123456789abcdef";

const [{ comboInternals }, { pool }] = await Promise.all([
  import("../src/services/comboService.js"),
  import("../src/db/pool.js"),
]);

test("combo suggestions respect per-person budget and include group estimate", async () => {
  const combos = comboInternals.createComboSuggestions([
    { id: "1", name: "Cơm sinh viên", category: "food", avgPrice: "45000", rating: "4.8" },
    { id: "2", name: "Quán cà phê", category: "cafe", avgPrice: "38000", rating: "4.6" },
    { id: "3", name: "Rạp phim", category: "entertainment", avgPrice: "85000", rating: "4.9" },
    { id: "4", name: "Địa điểm chưa có giá", category: "snack", avgPrice: null, rating: null },
  ], 100000, 3);

  assert.ok(combos.length > 0);
  assert.ok(combos.every((combo) => combo.estimatedTotalPerPerson <= 100000));
  assert.ok(combos.every((combo) => combo.estimatedGroupTotal === combo.estimatedTotalPerPerson * 3));
  assert.ok(combos.every((combo) => !combo.places.some((place) => place.id === "4")));
  assert.ok(combos.every((combo) => combo.places.every((place) => !("normalizedPrice" in place))));
  await pool.end();
});
