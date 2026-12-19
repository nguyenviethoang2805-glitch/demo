import * as plansDb from "../db/plans.js";
import { HttpError } from "../errors.js";
import {
  optionalText,
  parseId,
  parseInteger,
  parseMoney,
  parsePlanItems,
  parsePlanPlaceIds,
  requiredText,
} from "../validation.js";

function normalizeItems(body, required) {
  if (body.items !== undefined && body.placeIds !== undefined) {
    throw new HttpError(400, "Send either items or placeIds, not both.");
  }
  if (body.items !== undefined) return parsePlanItems(body.items, { required });
  if (body.placeIds !== undefined) return parsePlanPlaceIds(body.placeIds, { required });
  if (required) return [];
  return undefined;
}

function parsePlanBody(body, { creating = false } = {}) {
  const data = {};
  if (creating || body.campusId !== undefined) {
    data.campusId = parseId(body.campusId, "campusId");
  }
  if (creating || body.title !== undefined) {
    data.title = creating && body.title === undefined
      ? "Kèo đi chơi"
      : requiredText(body.title, "title", 120);
  }
  if (creating || body.peopleCount !== undefined) {
    data.peopleCount = parseInteger(body.peopleCount ?? 1, "peopleCount", { min: 1, max: 100 });
  }
  if (creating || body.targetBudgetPerPerson !== undefined) {
    data.targetBudgetProvided = body.targetBudgetPerPerson !== undefined;
    data.targetBudgetPerPerson = body.targetBudgetPerPerson === undefined
      ? null
      : parseMoney(body.targetBudgetPerPerson, "targetBudgetPerPerson", { optional: true });
  }
  if (creating || body.transportCostPerPerson !== undefined) {
    data.transportCostPerPerson = parseMoney(
      body.transportCostPerPerson ?? 0,
      "transportCostPerPerson",
    );
  }
  if (creating || body.items !== undefined || body.placeIds !== undefined) {
    const rawItems = normalizeItems(body, creating) ?? [];
    data.items = rawItems.map((item) => ({
      ...item,
      note: optionalText(item.note, "note", 500),
    }));
  }
  if (!creating && !Object.keys(data).length) {
    throw new HttpError(400, "Provide at least one plan field to update.");
  }
  return data;
}

export async function listPlans(userId) {
  return plansDb.listUserPlans(userId);
}

export async function getPlan(userId, planId) {
  const plan = await plansDb.findUserPlan(userId, parseId(planId, "planId"));
  if (!plan) throw new HttpError(404, "Plan was not found.");
  return plan;
}

export async function createPlan(userId, body) {
  const data = parsePlanBody(body, { creating: true });
  return plansDb.createPlan(userId, data);
}

export async function updatePlan(userId, planId, body) {
  const data = parsePlanBody(body);
  const plan = await plansDb.updatePlan(userId, parseId(planId, "planId"), data);
  if (!plan) throw new HttpError(404, "Plan was not found.");
  return plan;
}
