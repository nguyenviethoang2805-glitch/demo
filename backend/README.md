# UniGo API

Node.js 20+, Express, and PostgreSQL API. The project root contains
`.env.example`; copy it to `.env`, set a real database URL and a random
`JWT_SECRET` of at least 32 bytes, then install dependencies and start:

```powershell
Copy-Item .env.example .env
npm.cmd ci
npm.cmd run db:init
npm.cmd run dev
```

Create a PostgreSQL database and run `npm run db:init` (or execute
`postgresql/schema.sql`, `postgresql/migrations/001_add_user_role.sql`, and
`postgresql/migrations/002_add_osm_place_metadata.sql` from the repository root).
Set `SEED_DEMO=true` before running `npm run db:init` to load the illustrative
demo dataset (`postgresql/seed.sql`) once. To load the optional OpenStreetMap
candidate dataset manually, execute `postgresql/seed_osm_candidates.sql` after
the campus seed (it is never run automatically). Public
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

This repository keeps the API under `backend/` while its `package.json` and
static UI files (`index.html`, `styles.css`, `apiClient.js`, `app.js`) live at
the repository root. In Render, leave **Root Directory** empty, use `npm ci` as
the build command, `npm run db:init && npm start` as the start command, and
`/api/ready` as the health check path. The root `server.js` wrapper loads
`./backend/src/server.js`. Configure the Supabase PostgreSQL `DATABASE_URL`,
`DB_SSL=true`, `SEED_DEMO` (`true` for demo seeding, `false` otherwise), and
`JWT_SECRET` in Render's environment settings before deploying. Render's
`RENDER_EXTERNAL_URL` is automatically parsed and added to the CORS allowlist;
localhost dev origins are excluded when `NODE_ENV=production`.

## Frontend integration

The Express server serves the static UniGo UI allowlist (`/`, `/index.html`,
`/styles.css`, `/apiClient.js`, `/app.js`) on the same origin as `/api/*`,
without exposing other repository files. `index.html` loads `apiClient.js`
before `app.js`. The client defaults to `/api` (same-origin) and only uses
`http://localhost:3000/api` or `http://127.0.0.1:3000/api` during split-port
local development; set `window.UNIGO_API_BASE = "https://api.example.com/api"`
before those scripts if hosting the API separately.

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
| GET | `/api/ready` | Public | Readiness check (DB connectivity & required schema) |
| POST | `/api/google-places/nearby` | Authenticated | On-demand Google Places API (New) Nearby Search around a campus (demo feature, disabled by default) |

## Google Places Demo Mode (Optional)

UniGo supports an optional, user-initiated **Google Places API (New) Nearby Search** demo view (`POST /api/google-places/nearby`). It is **disabled by default** and never blocks startup, `db:init`, `/api/health`, `/api/ready`, or internal `/api/places`.

1. Keep `.env` untracked (`git check-ignore .env` must match `.env`).
2. Configure two server-only environment variables (never expose the key to frontend HTML/JS, Render Static Sites, or Supabase):
   - `GOOGLE_PLACES_ENABLED=true` (defaults to `false` in `.env.example` and code)
   - `GOOGLE_PLACES_API_KEY=<your-demo-key>` (no `Bearer ` prefix)
3. Built-in demo guardrails:
   - Requires an authenticated UniGo session (`401` if signed out).
   - Accepts only validated DB campus slugs with valid coordinates, mapped categories (`food`, `cafe`, `snack`), and integer `radiusM` between `300` and `3000` (default `1500`).
   - Enforces a 5-second upstream timeout, in-flight deduplication, 5 requests/minute/account, and 80 requests/day/process (Google Demo Key itself has a 100 req/day limit).
   - Upstream Google `401`/`403` maps to `503` (`GOOGLE_PLACES_AUTH_FAILED`) so the user's UniGo session is never logged out.
   - Responses include `Cache-Control: private, no-store` and stay strictly in memory (never written to `localStorage`, IndexedDB, Leaflet, planner, favorites, or PostgreSQL).
4. Rollback: set `GOOGLE_PLACES_ENABLED=false` in Render Environment and choose **Save and deploy**.
5. Compliance note before public demo sharing: review Google Maps Platform attribution requirements and ensure public UniGo Terms of Use and Privacy Policy links are hosted and linked.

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
