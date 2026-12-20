import { pool } from "./pool.js";

const sortSql = {
  nearest: '"distanceKm" ASC NULLS LAST, id ASC',
  cheap: '"avgPrice" ASC NULLS LAST, "distanceKm" ASC NULLS LAST, id ASC',
  rating: "rating DESC NULLS LAST, \"distanceKm\" ASC NULLS LAST, id ASC",
  updated: '"updatedAt" DESC, id ASC',
};

const distanceExpression = `CASE
  WHEN campus.latitude IS NULL OR campus.longitude IS NULL
    OR p.latitude IS NULL OR p.longitude IS NULL THEN NULL
  ELSE 6371 * 2 * ASIN(SQRT(LEAST(1::double precision,
    POWER(SIN(RADIANS((p.latitude - campus.latitude)::double precision) / 2), 2)
    + COS(RADIANS(campus.latitude::double precision))
    * COS(RADIANS(p.latitude::double precision))
    * POWER(SIN(RADIANS((p.longitude - campus.longitude)::double precision) / 2), 2)
  )))
END`;

function buildFilters(filters) {
  const values = [];
  const clauses = ["p.moderation_status = 'approved'"];
  const add = (value) => {
    values.push(value);
    return `$${values.length}`;
  };

  if (filters.campusId) clauses.push(`p.campus_id = ${add(filters.campusId)}`);
  if (filters.category) clauses.push(`p.category = ${add(filters.category)}`);
  if (filters.subcategory) clauses.push(`p.tags @> ARRAY[${add(filters.subcategory)}]::text[]`);
  const hasBudgetFilter =
    filters.minBudget !== undefined ||
    filters.minBudgetExclusive !== undefined ||
    filters.maxBudget !== undefined ||
    filters.maxBudgetExclusive !== undefined;
  if (hasBudgetFilter) clauses.push("p.avg_price IS NOT NULL");
  if (filters.minBudget !== undefined) clauses.push(`p.avg_price >= ${add(filters.minBudget)}`);
  if (filters.minBudgetExclusive !== undefined) clauses.push(`p.avg_price > ${add(filters.minBudgetExclusive)}`);
  if (filters.maxBudget !== undefined) clauses.push(`p.avg_price <= ${add(filters.maxBudget)}`);
  if (filters.maxBudgetExclusive !== undefined) clauses.push(`p.avg_price < ${add(filters.maxBudgetExclusive)}`);
  if (filters.query) {
    const param = add(`%${filters.query}%`);
    clauses.push(`(
      p.search_document @@ plainto_tsquery('simple', ${add(filters.query)})
      OR p.name ILIKE ${param}
      OR p.address ILIKE ${param}
      OR EXISTS (
        SELECT 1 FROM unnest(p.tags) AS place_tag(tag)
        WHERE tag ILIKE ${param}
      )
    )`);
  }
  if (filters.maxDistance !== undefined) {
    const distance = add(filters.maxDistance);
    clauses.push(`(${distanceExpression}) <= ${distance}`);
  }
  return { values, where: clauses.join(" AND ") };
}

function placeSelect(whereClause) {
  return `SELECT
      p.id,
      p.campus_id AS "campusId",
      p.name,
      p.slug,
      p.category,
      p.description,
      p.address,
      p.latitude,
      p.longitude,
      p.avg_price AS "avgPrice",
      p.price_reference_updated_at AS "priceReferenceUpdatedAt",
      p.rating,
      p.reviews_count AS reviews,
      p.is_open AS open,
      p.is_open AS "isOpen",
      p.opening_hours AS "openingHours",
      p.tags,
      p.source_type AS "sourceType",
      p.source_url AS "sourceUrl",
      p.photo_url AS "photoUrl",
      p.updated_at AS "updatedAt",
      ${distanceExpression} AS "distanceKm"
    FROM places AS p
    JOIN campuses AS campus ON campus.id = p.campus_id
    WHERE ${whereClause}`;
}

export async function listApprovedPlaces(filters) {
  const { values, where } = buildFilters(filters);
  const limitParam = `$${values.length + 1}`;
  const offsetParam = `$${values.length + 2}`;
  const query = `
    SELECT filtered.*
    FROM (${placeSelect(where)}) AS filtered
    ORDER BY ${sortSql[filters.sort] || sortSql.nearest}
    LIMIT ${limitParam} OFFSET ${offsetParam}`;
  const result = await pool.query(query, [...values, filters.limit, filters.offset]);
  return result.rows;
}

export async function countApprovedPlaces(filters) {
  const { values, where } = buildFilters(filters);
  const result = await pool.query(
    `SELECT COUNT(*)::integer AS total
     FROM (${placeSelect(where)}) AS filtered`,
    values,
  );
  return result.rows[0].total;
}

export async function findApprovedPlaceById(id) {
  const result = await pool.query(
    `SELECT p.id, p.campus_id AS "campusId", p.name, p.slug, p.category,
            p.description, p.address, p.latitude, p.longitude,
            p.avg_price AS "avgPrice",
            p.price_reference_updated_at AS "priceReferenceUpdatedAt",
            p.rating, p.reviews_count AS reviews, p.is_open AS open,
            p.is_open AS "isOpen",
            p.opening_hours AS "openingHours", p.tags,
            p.source_type AS "sourceType",
            p.source_url AS "sourceUrl", p.photo_url AS "photoUrl",
            p.updated_at AS "updatedAt",
            campus.name AS "campusName",
            ${distanceExpression} AS "distanceKm"
     FROM places AS p
     JOIN campuses AS campus ON campus.id = p.campus_id
     WHERE p.id = $1 AND p.moderation_status = 'approved'`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function listApprovedMenuItems(placeId) {
  const result = await pool.query(
    `SELECT id, name, description, price,
            price_reference_updated_at AS "priceReferenceUpdatedAt",
            is_available AS "isAvailable"
     FROM place_menu_items
     WHERE place_id = $1 AND moderation_status = 'approved' AND is_available
     ORDER BY price ASC, id ASC`,
    [placeId],
  );
  return result.rows;
}

export async function createPlaceSubmission(place) {
  const result = await pool.query(
    `INSERT INTO places (
       campus_id, name, slug, category, description, address, latitude, longitude,
       avg_price, price_reference_updated_at, tags, source_type,
       moderation_status, created_by
     )
     VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9,
       CASE WHEN $9::numeric IS NULL THEN NULL ELSE CURRENT_DATE END, $10,
       'user_submitted', 'pending', $11
     )
     RETURNING id, campus_id AS "campusId", name, slug, category, address,
               avg_price AS "avgPrice", price_reference_updated_at AS "priceReferenceUpdatedAt",
               source_type AS "sourceType", moderation_status AS "moderationStatus",
               created_at AS "createdAt"`,
    [
      place.campusId,
      place.name,
      place.slug,
      place.category,
      place.description,
      place.address,
      place.latitude,
      place.longitude,
      place.avgPrice,
      place.tags,
      place.userId,
    ],
  );
  return result.rows[0];
}
