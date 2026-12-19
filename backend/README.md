# UniGo API

Node.js 20+, Express, and PostgreSQL API. The project root contains
`.env.example`; copy it to `.env`, set a real database URL and a random
`JWT_SECRET` of at least 32 bytes, then install dependencies and start:

```powershell
Copy-Item .env.example .env
npm.cmd install
npm.cmd run dev
```

Create a PostgreSQL database, then execute `database/postgresql/schema.sql` and
`database/postgresql/seed.sql`. To load the optional OpenStreetMap candidate
dataset, execute `database/postgresql/seed_osm_candidates.sql` after the campus
seed. Existing databases should execute
`database/postgresql/migrations/002_add_osm_place_metadata.sql`; if the database
predates the user role field, also execute
`database/postgresql/migrations/001_add_user_role.sql`. Public
registration always creates a `student`; to grant admin access, manually
promote a trusted account in PostgreSQL:

The seed file includes 80 illustrative locations: 20 around each of UTT, HUST,
NEU, and Thuong Mai University. Addresses, coordinates, ratings, hours, and
reference prices are demo data and should be verified before production use.
Campus anchor coordinates are from OpenStreetMap contributors (ODbL 1.0).

```sql
UPDATE users SET role = 'admin' WHERE lower(email) = lower('admin@example.com');
```

The API listens on port `3000` by default. `CORS_ORIGINS` is a comma-separated
allowlist; the example includes VS Code Live Server (`5500`) and Vite (`5173`)
localhost origins. Cookies are `HttpOnly`; browser clients must send credentials
for cross-origin requests, for example `fetch(url, { credentials: "include" })`.
For HTTPS deployments set `COOKIE_SECURE=true` and use an appropriate
`COOKIE_SAME_SITE` value.

## Render deployment

This repository keeps the API under `backend/` while its `package.json` is at
the repository root. In Render, leave **Root Directory** empty and use
`npm install` as the build command. Both `npm start` and the existing start
command `node src/server.js` are supported by the root entrypoint, which loads
`backend/src/server.js`. Set the required database and authentication values in
Render's environment settings before deploying.

## Frontend integration

The static UniGo page loads the root `apiClient.js` before `app.js`. The client
uses `http://localhost:3000/api` by default; set
`window.UNIGO_API_BASE = "https://api.example.com/api"` before those scripts in
production. It requests `/api/places` first and only uses the guest
`window.UNIGO_PLACES` data plus a 24-hour Nominatim cache when the API is
unavailable. Nominatim cache entries are kept separately from guest planner
state.

Auth state is restored from the `HttpOnly` cookie through `GET /api/auth/me`.
Signed-in favorites and plans are read/written through the API. Guest favorites
and plans remain local to the browser. The page includes a small login/register
dialog; authenticated browser requests send cookies with `credentials: include`.

All responses use JSON except `POST /api/auth/logout`, which returns `204`.
The authenticated endpoints accept the `unigo_token` cookie or an
`Authorization: Bearer <JWT>` header.

## Endpoints

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Create student account and set auth cookie |
| POST | `/api/auth/login` | Public | Verify password and set auth cookie |
| POST | `/api/auth/logout` | Public | Clear auth cookie |
| GET | `/api/auth/me` | Authenticated | Restore the current cookie session |
| GET | `/api/campuses` | Public | List campuses configured in PostgreSQL |
| GET | `/api/places` | Public | List approved places |
| GET | `/api/places/:id` | Public | Place detail and approved menu |
| POST | `/api/places/submissions` | Authenticated | Submit place for moderation |
| GET | `/api/favorites/:placeId` | Authenticated | Read favorite state |
| PUT | `/api/favorites/:placeId` | Authenticated | Set favorite state |
| GET | `/api/favorites` | Authenticated | List the caller's favorite places |
| GET | `/api/plans` | Authenticated | List the caller's plans and items |
| POST | `/api/plans` | Authenticated | Create a plan with optional place list |
| GET | `/api/plans/:id` | Authenticated | Read one of the caller's plans |
| PATCH | `/api/plans/:id` | Authenticated | Update plan fields and/or replace items |
| POST | `/api/places/:id/reviews` | Authenticated | Submit review for moderation |
| GET | `/api/admin/reviews?status=pending` | Admin | List reviews for moderation |
| PATCH | `/api/admin/reviews/:id/moderate` | Admin | Approve or reject a review |
| GET | `/api/combo?campusId=1&people=3&budgetPerPerson=150000` | Public | Suggest affordable place combos |
| GET | `/api/health` | Public | Liveness check |

Place list query parameters:

- `campusId`: numeric campus id.
- `category`: `food`, `cafe`, `snack`, `recreation`, or `entertainment`;
  Vietnamese labels shown in UniGo are also accepted.
- `subcategory`: exact match in the place's `tags`.
- `maxDistance`: kilometers from the selected campus coordinates.
- `budgetRange`: `under35`, `35to70`, `70to150`, `over150` (also accepts
  `<35k`, `35-70k`, `35k-70k`, `70-150k`, `70k-150k`, `>150k`); amounts are
  VND per person.
- `q`: searches place name, address, description, and tags.
- `sort`: `nearest`, `cheap`, `rating`, or `updated`.
- `limit` (1–100, default 24) and `offset` (default 0).

Example create-plan request:

```json
{
  "campusId": 1,
  "title": "Ăn tối cùng hội bạn",
  "peopleCount": 3,
  "targetBudgetPerPerson": 150000,
  "transportCostPerPerson": 12000,
  "items": [
    { "placeId": 1, "estimatedPricePerPerson": 45000 },
    { "placeId": 2, "menuItemId": 4 }
  ]
}
```

`items` is replaced as a whole when included in `PATCH`; omit it to preserve the
current list. `placeIds: [1, 2]` can be used instead of `items` to snapshot
current average place prices. Provide `estimatedPricePerPerson` for a place
without a reference price. Menu item IDs must belong to their selected place.
Place submissions and reviews are stored with
`source_type = 'user_submitted'` and `moderation_status = 'pending'`.

The seed locations and prices are illustrative demo data. They are not verified
business listings.

`seed_osm_candidates.sql` adds 20 OpenStreetMap-sourced candidates per campus,
attributed to OpenStreetMap contributors (ODbL). They are assigned to the
nearest campus within 2.5 km, but map data does not establish that a venue is
currently operating. These rows remain pending moderation, set operating
status and unavailable prices/ratings/photos to `NULL`, and retain direct OSM
links in `source_url`. Verify each listing and its operating status before
moderating it as approved.
