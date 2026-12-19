# UniGo PostgreSQL

The schema and seed data are PostgreSQL scripts. The sample campus coordinates,
places, and prices are illustrative demo data, not verified business listings.

Run them against an empty database with `psql`:

```powershell
psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f database/postgresql/schema.sql
psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f database/postgresql/seed.sql
```

For an existing UniGo database created before the `users.role` column was added,
apply the migration before starting the API:

```powershell
psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f database/postgresql/migrations/001_add_user_role.sql
```

Admin access is never granted during public registration. Promote a trusted
account manually after registration:

```sql
UPDATE users SET role = 'admin' WHERE lower(email) = lower('admin@example.com');
```

The seed script is safe to run again: campus/place slugs and menu item names are
used to skip existing demo rows. Seeded places and menu items are marked
`source_type = 'seed'` and `moderation_status = 'approved'`.

## Data model notes

- `places.avg_price` and `place_menu_items.price` are VND reference prices.
  `price_reference_updated_at` records the date each reference price was last
  checked.
- `trip_plan_items.estimated_price_per_person` snapshots the venue estimate
  when it is added to a plan. `trip_plans.transport_cost_per_person` stores the
  estimated travel cost. An application can calculate the plan total from
  these values and `people_count` without changing the historical estimate when
  a venue updates its prices.
- A plan item can optionally reference a menu item; the composite foreign key
  ensures that menu item belongs to the selected place. Menu items referenced
  by saved plans cannot be hard-deleted; mark them unavailable instead.
- The moderation state defaults to `pending` for user-submitted places, menu
  items, and reviews. Only approved listings should be exposed in public
  discovery queries.
- Place search uses PostgreSQL full-text search over the name, description,
  address, and tags. Spatial coordinates are numeric latitude/longitude values;
  no PostGIS extension is required.
- `updated_at` values default on insert; update them in the application when a
  row changes.
