import { randomBytes } from "node:crypto";
import * as placesDb from "../db/places.js";
import * as reviewsDb from "../db/reviews.js";
import { HttpError } from "../errors.js";
import {
  optionalText,
  parseId,
  parseInteger,
  parseMoney,
  parseOptionalCoordinate,
  parsePagination,
  parseStringArray,
  requiredText,
  slugify,
} from "../validation.js";

const categoryAliases = new Map([
  ["food", "food"],
  ["ăn uống", "food"],
  ["cafe", "cafe"],
  ["cà phê", "cafe"],
  ["snack", "snack"],
  ["ăn vặt", "snack"],
  ["recreation", "recreation"],
  ["vui chơi", "recreation"],
  ["entertainment", "entertainment"],
  ["giải trí", "entertainment"],
]);

function parseBudgetRange(value) {
  if (value === undefined || value === "") return {};
  const ranges = {
    under35: { maxBudgetExclusive: 35000 },
    "<35k": { maxBudgetExclusive: 35000 },
    "35to70": { minBudget: 35000, maxBudget: 70000 },
    "35-70k": { minBudget: 35000, maxBudget: 70000 },
    "35k-70k": { minBudget: 35000, maxBudget: 70000 },
    "70to150": { minBudgetExclusive: 70000, maxBudget: 150000 },
    "70-150k": { minBudgetExclusive: 70000, maxBudget: 150000 },
    "70k-150k": { minBudgetExclusive: 70000, maxBudget: 150000 },
    over150: { minBudgetExclusive: 150000 },
    ">150k": { minBudgetExclusive: 150000 },
  };
  const range = ranges[String(value).toLowerCase()];
  if (!range) throw new HttpError(400, "budgetRange must be under35, 35to70, 70to150, or over150.");
  return range;
}

export async function listPlaces(query) {
  const pagination = parsePagination(query);
  const filters = {
    ...pagination,
    campusId: query.campusId === undefined ? undefined : parseId(query.campusId, "campusId"),
    category: query.category === undefined
      ? undefined
      : categoryAliases.get(requiredText(query.category, "category", 32).toLocaleLowerCase("vi")),
    subcategory: query.subcategory === undefined ? undefined : requiredText(query.subcategory, "subcategory", 48),
    maxDistance: query.maxDistance === undefined
      ? undefined
      : parseMoney(query.maxDistance, "maxDistance"),
    query: query.q === undefined ? undefined : requiredText(query.q, "q", 120),
    sort: query.sort || "nearest",
    ...parseBudgetRange(query.budgetRange),
  };
  if (query.category !== undefined && !filters.category) {
    throw new HttpError(400, "category must be a supported UniGo place category.");
  }
  if (filters.maxDistance !== undefined && filters.maxDistance > 1000) {
    throw new HttpError(400, "maxDistance must be no greater than 1000 km.");
  }
  if (!["nearest", "near", "cheap", "price_asc", "rating", "rating_desc", "updated"].includes(filters.sort)) {
    throw new HttpError(400, "sort must be nearest, cheap, rating, or updated.");
  }
  if (["near"].includes(filters.sort)) filters.sort = "nearest";
  if (["price_asc"].includes(filters.sort)) filters.sort = "cheap";
  if (["rating_desc"].includes(filters.sort)) filters.sort = "rating";
  const [data, total] = await Promise.all([
    placesDb.listApprovedPlaces(filters),
    placesDb.countApprovedPlaces(filters),
  ]);
  return { data, pagination: { ...pagination, total } };
}

export async function getPlace(id) {
  const placeId = parseId(id);
  const place = await placesDb.findApprovedPlaceById(placeId);
  if (!place) throw new HttpError(404, "Place was not found.");
  const [menuItems, approvedReviews] = await Promise.all([
    placesDb.listApprovedMenuItems(placeId),
    reviewsDb.listApprovedReviews(placeId),
  ]);
  place.menuItems = menuItems;
  place.approvedReviews = approvedReviews;
  return place;
}

export async function submitPlace(body, userId) {
  const campusId = parseId(body.campusId, "campusId");
  const name = requiredText(body.name, "name", 160);
  const rawCategory = requiredText(body.category, "category", 32);
  const category = categoryAliases.get(rawCategory.toLocaleLowerCase("vi"));
  if (!category) {
    throw new HttpError(400, "category must be a supported UniGo place category.");
  }
  const latitude = parseOptionalCoordinate(body.latitude, "latitude", -90, 90);
  const longitude = parseOptionalCoordinate(body.longitude, "longitude", -180, 180);
  if ((latitude === null) !== (longitude === null)) {
    throw new HttpError(400, "latitude and longitude must be provided together.");
  }
  const place = await placesDb.createPlaceSubmission({
    campusId,
    userId,
    name,
    slug: `${slugify(name)}-${randomBytes(3).toString("hex")}`,
    category,
    description: optionalText(body.description, "description", 2000),
    address: requiredText(body.address, "address", 300),
    latitude,
    longitude,
    avgPrice: parseMoney(body.avgPrice, "avgPrice", { optional: true }) ?? null,
    tags: parseStringArray(body.tags, "tags"),
  });
  if (!place) throw new HttpError(404, "Campus was not found.");
  return place;
}
