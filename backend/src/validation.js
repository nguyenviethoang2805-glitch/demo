import { HttpError } from "./errors.js";

export function parseId(value, field = "id") {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new HttpError(400, `${field} must be a positive integer.`);
  }
  const stringValue = String(value);
  if (!/^[1-9]\d{0,18}$/.test(stringValue)) {
    throw new HttpError(400, `${field} must be a positive integer.`);
  }
  if (BigInt(stringValue) > 9223372036854775807n) {
    throw new HttpError(400, `${field} exceeds the supported database ID range.`);
  }
  return stringValue;
}

export function parseInteger(value, field, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (typeof value === "string" && !/^-?\d+$/.test(value.trim())) {
    throw new HttpError(400, `${field} must be an integer between ${min} and ${max}.`);
  }
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new HttpError(400, `${field} must be an integer between ${min} and ${max}.`);
  }
  return parsed;
}

export function parseMoney(value, field, { optional = false } = {}) {
  if (value === undefined && optional) return undefined;
  if (value === null && optional) return null;
  if (typeof value === "string" && !/^\d+(\.\d{1,2})?$/.test(value.trim())) {
    throw new HttpError(400, `${field} must be a non-negative amount.`);
  }
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000_000) {
    throw new HttpError(400, `${field} must be a non-negative amount.`);
  }
  return parsed;
}

export function parseOptionalCoordinate(value, field, min, max) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new HttpError(400, `${field} must be between ${min} and ${max}.`);
  }
  return parsed;
}

export function parseStringArray(value, field, { maxItems = 12, maxLength = 48 } = {}) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maxItems) {
    throw new HttpError(400, `${field} must be an array with at most ${maxItems} values.`);
  }
  return value.map((item) => {
    if (typeof item !== "string" || !item.trim() || item.trim().length > maxLength) {
      throw new HttpError(400, `${field} entries must be non-empty strings up to ${maxLength} characters.`);
    }
    return item.trim();
  });
}

export function slugify(value) {
  const transliterated = value
    .trim()
    .replace(/[Đđ]/g, (letter) => letter === "Đ" ? "D" : "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return transliterated || "place";
}

export function parsePlanItems(value, { required = false } = {}) {
  if (value === undefined && !required) return undefined;
  if (!Array.isArray(value) || value.length > 50) {
    throw new HttpError(400, "items must be an array containing at most 50 places.");
  }
  return value.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new HttpError(400, `items[${index}] must be an object.`);
    }
    return {
      placeId: parseId(item.placeId, `items[${index}].placeId`),
      menuItemId: item.menuItemId === undefined || item.menuItemId === null
        ? undefined
        : parseId(item.menuItemId, `items[${index}].menuItemId`),
      estimatedPricePerPerson: parseMoney(
        item.estimatedPricePerPerson,
        `items[${index}].estimatedPricePerPerson`,
        { optional: true },
      ),
      note: optionalText(item.note, `items[${index}].note`, 500),
    };
  });
}

export function parsePlanPlaceIds(value, { required = false } = {}) {
  if (value === undefined && !required) return undefined;
  if (!Array.isArray(value) || value.length > 50) {
    throw new HttpError(400, "placeIds must be an array containing at most 50 places.");
  }
  return value.map((placeId, index) => ({
    placeId: parseId(placeId, `placeIds[${index}]`),
  }));
}

export function optionalText(value, field, maxLength) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.trim().length > maxLength) {
    throw new HttpError(400, `${field} must be a string up to ${maxLength} characters.`);
  }
  return value.trim() || null;
}

export function requiredText(value, field, maxLength) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new HttpError(400, `${field} is required and must be at most ${maxLength} characters.`);
  }
  return value.trim();
}

export function parsePagination(query) {
  return {
    limit: parseInteger(query.limit ?? 24, "limit", { min: 1, max: 100 }),
    offset: parseInteger(query.offset ?? 0, "offset", { min: 0, max: 1_000_000 }),
  };
}
