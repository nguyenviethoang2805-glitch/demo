import test from "node:test";
import assert from "node:assert/strict";
import {
  parseId,
  parseMoney,
  parsePlanItems,
  parsePlanPlaceIds,
  parseOptionalCoordinate,
  slugify,
} from "../src/validation.js";

test("parseId accepts positive integer strings and rejects unsafe identifiers", () => {
  assert.equal(parseId("42", "placeId"), "42");
  assert.throws(() => parseId("0", "placeId"), { status: 400 });
  assert.throws(() => parseId("1 OR 1=1", "placeId"), { status: 400 });
  assert.throws(() => parseId("9223372036854775808", "placeId"), { status: 400 });
});

test("money and coordinate parsers enforce non-negative amounts and valid ranges", () => {
  assert.equal(parseMoney("45000", "avgPrice"), 45000);
  assert.equal(parseMoney(null, "avgPrice", { optional: true }), null);
  assert.throws(() => parseMoney(-1, "avgPrice"), { status: 400 });
  assert.throws(() => parseMoney("", "avgPrice"), { status: 400 });
  assert.equal(parseOptionalCoordinate("21.03", "latitude", -90, 90), 21.03);
  assert.throws(() => parseOptionalCoordinate(200, "latitude", -90, 90), { status: 400 });
});

test("plan item parsers validate IDs and support replacing plans with an empty list", () => {
  assert.deepEqual(parsePlanItems([{ placeId: 7, menuItemId: 4 }], { required: true }), [
    { placeId: "7", menuItemId: "4", estimatedPricePerPerson: undefined, note: null },
  ]);
  assert.deepEqual(parsePlanItems([{ placeId: 7, estimatedPricePerPerson: 0 }], { required: true }), [
    { placeId: "7", menuItemId: undefined, estimatedPricePerPerson: 0, note: null },
  ]);
  assert.deepEqual(parsePlanPlaceIds([], { required: true }), []);
  assert.throws(() => parsePlanItems([{ placeId: "invalid" }]), { status: 400 });
});

test("slugify transliterates Vietnamese names", () => {
  assert.equal(slugify("Bánh Mì Chảo Đặc Biệt"), "banh-mi-chao-dac-biet");
});
