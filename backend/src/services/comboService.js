import * as placesDb from "../db/places.js";
import { HttpError } from "../errors.js";
import { parseId, parseInteger, parseMoney } from "../validation.js";

const TRANSPORT_ESTIMATE_PER_PERSON = 12000;
const primaryCategories = new Set(["food", "snack"]);
const companionCategories = new Set(["cafe", "recreation", "entertainment"]);

function toPrice(place) {
  if (place.avgPrice === null || place.avgPrice === undefined || place.avgPrice === "") return null;
  const price = Number(place.avgPrice);
  return Number.isFinite(price) && price >= 0 ? price : null;
}

function comboRating(places) {
  const ratings = places
    .filter((place) => place.rating !== null && place.rating !== undefined && place.rating !== "")
    .map((place) => Number(place.rating))
    .filter(Number.isFinite);
  if (!ratings.length) return null;
  return Number((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1));
}

function makeCombo(items, budgetPerPerson, people, index) {
  const estimatedFoodPerPerson = items.reduce((sum, place) => sum + toPrice(place), 0);
  const totalPerPerson = estimatedFoodPerPerson + TRANSPORT_ESTIMATE_PER_PERSON;
  return {
    id: `combo-${index + 1}`,
    title: ["Kèo vừa ví", "Kèo đổi gió", "Kèo hội bạn"][index % 3],
    places: items,
    estimatedFoodPerPerson,
    estimatedTransportPerPerson: TRANSPORT_ESTIMATE_PER_PERSON,
    estimatedTotalPerPerson: totalPerPerson,
    estimatedGroupTotal: totalPerPerson * people,
    budgetPerPerson,
    remainingPerPerson: budgetPerPerson - totalPerPerson,
    rating: comboRating(items),
  };
}

function createComboSuggestions(places, budgetPerPerson, people, limit = 6) {
  const priced = places
    .map((place) => ({ ...place, normalizedPrice: toPrice(place) }))
    .filter((place) => place.normalizedPrice !== null);
  const primaryPlaces = priced.filter((place) => primaryCategories.has(place.category));
  const companions = priced.filter((place) => companionCategories.has(place.category));
  const candidates = [];

  for (const main of primaryPlaces) {
    const baseCost = main.normalizedPrice + TRANSPORT_ESTIMATE_PER_PERSON;
    if (baseCost > budgetPerPerson) continue;

    candidates.push([main]);
    for (const companion of companions) {
      if (companion.id === main.id) continue;
      if (baseCost + companion.normalizedPrice <= budgetPerPerson) {
        candidates.push([main, companion]);
      }
    }
  }

  const seen = new Set();
  return candidates
    .map((items) => ({
      items,
      cost: items.reduce((sum, place) => sum + place.normalizedPrice, 0) + TRANSPORT_ESTIMATE_PER_PERSON,
    }))
    .sort((a, b) => b.items.length - a.items.length || (comboRating(b.items) ?? -1) - (comboRating(a.items) ?? -1) || a.cost - b.cost)
    .filter(({ items }) => {
      const key = items.map((place) => place.id).sort().join(":");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit)
    .map(({ items }, index) => {
      const placesWithoutInternalPrice = items.map(({ normalizedPrice, ...place }) => place);
      return makeCombo(placesWithoutInternalPrice, budgetPerPerson, people, index);
    });
}

export async function suggestCombos(query) {
  const campusId = parseId(query.campusId, "campusId");
  const people = parseInteger(query.people, "people", { min: 1, max: 100 });
  const budgetPerPerson = parseMoney(query.budgetPerPerson, "budgetPerPerson");
  if (budgetPerPerson < TRANSPORT_ESTIMATE_PER_PERSON) {
    throw new HttpError(400, `budgetPerPerson must be at least ${TRANSPORT_ESTIMATE_PER_PERSON} VND.`);
  }

  const places = await placesDb.listApprovedPlaces({
    campusId,
    limit: 100,
    offset: 0,
    sort: "rating",
  });
  const combos = createComboSuggestions(places, budgetPerPerson, people);
  return {
    data: combos,
    parameters: { campusId, people, budgetPerPerson },
  };
}

export const comboInternals = { createComboSuggestions };
