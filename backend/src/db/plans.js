import { pool, withTransaction } from "./pool.js";

async function replacePlanItems(client, planId, campusId, items) {
  const placeIds = items.map((item) => item.placeId);
  const placePrices = new Map();
  const menuPrices = new Map();
  if (new Set(placeIds).size !== placeIds.length) {
    const error = new Error("A place may only appear once in a plan.");
    error.status = 400;
    throw error;
  }

  if (items.length) {
    const places = await client.query(
      `SELECT id, avg_price AS "avgPrice"
       FROM places
       WHERE id = ANY($1::bigint[]) AND campus_id = $2 AND moderation_status = 'approved'`,
      [placeIds, campusId],
    );
    if (places.rowCount !== placeIds.length) {
      const error = new Error("One or more places are unavailable or belong to another campus.");
      error.status = 400;
      throw error;
    }
    for (const place of places.rows) placePrices.set(place.id, place.avgPrice);

    const menuItems = items.filter((item) => item.menuItemId !== undefined);
    if (menuItems.length) {
      const menuResult = await client.query(
        `SELECT id, place_id AS "placeId", price
         FROM place_menu_items
         WHERE id = ANY($1::bigint[])
           AND moderation_status = 'approved'
           AND is_available`,
        [menuItems.map((item) => item.menuItemId)],
      );
      if (menuResult.rowCount !== menuItems.length ||
          menuItems.some((item) => !menuResult.rows.some(
            (menu) => menu.id === item.menuItemId && menu.placeId === item.placeId,
          ))) {
        const error = new Error("A selected menu item is unavailable or belongs to another place.");
        error.status = 400;
        throw error;
      }
      for (const menu of menuResult.rows) menuPrices.set(menu.id, menu.price);
    }
  }

  await client.query("DELETE FROM trip_plan_items WHERE trip_plan_id = $1", [planId]);
  for (const [position, item] of items.entries()) {
    const estimate = item.estimatedPricePerPerson ??
      (item.menuItemId === undefined ? undefined : menuPrices.get(item.menuItemId)) ??
      placePrices.get(item.placeId);
    if (estimate === undefined || estimate === null) {
      const error = new Error("Provide an estimated price for places without a reference price.");
      error.status = 400;
      throw error;
    }
    await client.query(
      `INSERT INTO trip_plan_items (
         trip_plan_id, place_id, menu_item_id, estimated_price_per_person, note, position
       )
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [planId, item.placeId, item.menuItemId ?? null, estimate, item.note ?? null, position],
    );
  }
}

export async function listUserPlans(userId) {
  const result = await pool.query(
    `SELECT p.id, p.campus_id AS "campusId", c.name AS "campusName", c.slug AS "campusSlug",
            p.title, p.people_count AS "peopleCount",
            p.target_budget_per_person AS "targetBudgetPerPerson",
            p.transport_cost_per_person AS "transportCostPerPerson",
            p.currency, p.status, p.created_at AS "createdAt", p.updated_at AS "updatedAt"
     FROM trip_plans AS p
     JOIN campuses AS c ON c.id = p.campus_id
     WHERE p.user_id = $1
     ORDER BY p.updated_at DESC, p.id DESC`,
    [userId],
  );
  return attachPlanItems(result.rows);
}

export async function findUserPlan(userId, planId) {
  const result = await pool.query(
    `SELECT p.id, p.campus_id AS "campusId", c.name AS "campusName", c.slug AS "campusSlug",
            p.title, p.people_count AS "peopleCount",
            p.target_budget_per_person AS "targetBudgetPerPerson",
            p.transport_cost_per_person AS "transportCostPerPerson",
            p.currency, p.status, p.created_at AS "createdAt", p.updated_at AS "updatedAt"
     FROM trip_plans AS p
     JOIN campuses AS c ON c.id = p.campus_id
     WHERE p.user_id = $1 AND p.id = $2`,
    [userId, planId],
  );
  const plans = await attachPlanItems(result.rows);
  return plans[0] ?? null;
}

async function attachPlanItems(plans) {
  if (!plans.length) return plans;
  const result = await pool.query(
    `SELECT i.id, i.trip_plan_id AS "tripPlanId", i.place_id AS "placeId",
            i.menu_item_id AS "menuItemId", i.estimated_price_per_person AS "estimatedPricePerPerson",
            i.note, i.position, p.name AS "placeName", p.category, p.address,
            p.avg_price AS "avgPrice", p.price_reference_updated_at AS "priceReferenceUpdatedAt",
            p.photo_url AS "photoUrl", p.source_type AS "sourceType"
     FROM trip_plan_items AS i
     JOIN places AS p ON p.id = i.place_id
     WHERE i.trip_plan_id = ANY($1::bigint[])
     ORDER BY i.trip_plan_id, i.position, i.id`,
    [plans.map((plan) => plan.id)],
  );
  const itemsByPlan = new Map(plans.map((plan) => [plan.id, []]));
  for (const item of result.rows) itemsByPlan.get(item.tripPlanId).push(item);
  return plans.map((plan) => ({
    ...plan,
    items: itemsByPlan.get(plan.id),
    estimatedTotalPerPerson:
      Number(plan.transportCostPerPerson) +
      itemsByPlan.get(plan.id).reduce((total, item) => total + Number(item.estimatedPricePerPerson), 0),
  }));
}

export async function createPlan(userId, data) {
  const planId = await withTransaction(async (client) => {
    const campus = await client.query("SELECT id FROM campuses WHERE id = $1", [data.campusId]);
    if (!campus.rowCount) {
      const error = new Error("Campus was not found.");
      error.status = 404;
      throw error;
    }
    const result = await client.query(
      `INSERT INTO trip_plans (
         user_id, campus_id, title, people_count, target_budget_per_person,
         transport_cost_per_person
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        userId,
        data.campusId,
        data.title,
        data.peopleCount,
        data.targetBudgetPerPerson,
        data.transportCostPerPerson,
      ],
    );
    const id = result.rows[0].id;
    await replacePlanItems(client, id, data.campusId, data.items);
    return id;
  });
  return findUserPlan(userId, planId);
}

export async function updatePlan(userId, planId, data) {
  await withTransaction(async (client) => {
    const current = await client.query(
      "SELECT id, campus_id FROM trip_plans WHERE id = $1 AND user_id = $2 FOR UPDATE",
      [planId, userId],
    );
    if (!current.rowCount) return;
    const campusId = data.campusId ?? current.rows[0].campus_id;
    if (data.campusId !== undefined) {
      const campus = await client.query("SELECT id FROM campuses WHERE id = $1", [campusId]);
      if (!campus.rowCount) {
        const error = new Error("Campus was not found.");
        error.status = 404;
        throw error;
      }
    }
    if (campusId !== current.rows[0].campus_id && !data.items) {
      const itemCount = await client.query(
        "SELECT COUNT(*)::integer AS total FROM trip_plan_items WHERE trip_plan_id = $1",
        [planId],
      );
      if (itemCount.rows[0].total > 0) {
        const error = new Error("Provide replacement items when changing a plan's campus.");
        error.status = 400;
        throw error;
      }
    }
    await client.query(
      `UPDATE trip_plans
       SET campus_id = $3,
           title = COALESCE($4, title),
           people_count = COALESCE($5, people_count),
           target_budget_per_person = CASE
             WHEN $6::boolean THEN $7::numeric
             ELSE target_budget_per_person
           END,
           transport_cost_per_person = COALESCE($8, transport_cost_per_person),
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2`,
      [
        planId,
        userId,
        campusId,
        data.title ?? null,
        data.peopleCount ?? null,
        Boolean(data.targetBudgetProvided),
        data.targetBudgetPerPerson ?? null,
        data.transportCostPerPerson ?? null,
      ],
    );
    if (data.items) await replacePlanItems(client, planId, campusId, data.items);
  });
  return findUserPlan(userId, planId);
}
