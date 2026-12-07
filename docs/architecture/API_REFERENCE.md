# MyHireView — API Reference

Standalone catalog of Next.js App Router API routes under `app/api/`. For architecture, data model, and request flows, see [ARCHITECTURE.md](ARCHITECTURE.md) and [DATA_FLOW.md](DATA_FLOW.md).

Each endpoint lists **What works** (practices already in place). Open follow-ups live only in **[Backlog.md](../product/Backlog.md)** — this doc is not a second checklist. Some endpoints also note **Accepted limitations** (intentional current behavior, not tasks).

---

## Table of contents

- [Conventions](#conventions)
- [Applications](#applications)
  - [GET applications](#get-applications) — `GET /api/applications`
  - [GET application status counts](#get-application-status-counts) — `GET /api/applications/counts`
  - [GET prior application videos](#get-prior-application-videos) — `GET /api/applications/prior-videos`
  - [POST applications](#post-applications) — `POST /api/applications`
  - [PUT applications](#put-applications) — `PUT /api/applications`
  - [DELETE applications](#delete-applications) — `DELETE /api/applications`
  - [GET application by public path](#get-application-by-public-path) — `GET /api/applications/[publicId]/[slug]`
  - [GET application by id](#get-application-by-id) — `GET /api/applications/by-id/[id]`
  - [POST application view](#post-application-view) — `POST /api/applications/[publicId]/[slug]/view`
  - [POST application download](#post-application-download) — `POST /api/applications/[publicId]/[slug]/download`
- [Profile](#profile)
  - [GET profile](#get-profile) — `GET /api/profile`
  - [PUT profile](#put-profile) — `PUT /api/profile`
  - [GET profile primary CVs](#get-profile-primary-cvs) — `GET /api/profile/primary-cvs`
  - [POST profile primary CV](#post-profile-primary-cv) — `POST /api/profile/primary-cvs`
  - [DELETE profile primary CV](#delete-profile-primary-cv) — `DELETE /api/profile/primary-cvs`
- [Slugs](#slugs)
  - [POST slug](#post-slug) — `POST /api/slug`
  - [POST slug validate](#post-slug-validate) — `POST /api/slug/validate`
- [YouTube](#youtube)
  - [GET YouTube preview](#get-youtube-preview) — `GET /api/youtube/preview`
- [Uploads](#uploads)
  - [POST upload CV](#post-upload-cv) — `POST /api/upload`
  - [POST upload profile picture](#post-upload-profile-picture) — `POST /api/upload/profile-picture`
- [Auth](#auth)
  - [POST auth login](#post-auth-login) — `POST /api/auth/login`
  - [POST auth signup](#post-auth-signup) — `POST /api/auth/signup`
  - [POST auth logout](#post-auth-logout) — `POST /api/auth/logout`
- [Waitlist](#waitlist)
  - [POST waitlist](#post-waitlist) — `POST /api/waitlist`
- [Types](#types)

---

## Conventions

- **Base path** — All routes are under `/api/…` on the same origin as the app.
- **Auth** — Session cookies (Supabase SSR). Handlers that need a user call `withAuth()` from `lib/api/with-auth.ts` (via `getSessionUser()`): no session → **401** `{ error: "Unauthorized" }`; Auth lookup failure (outage) → **500** via `handleApiError` (not mislabeled as unauthorized). Pages/layouts that require a session use `requireAuth()` (redirect to `/login` on missing session; Auth outages propagate). Optional UI (e.g. marketing header) uses soft `getUser()` which returns `null` on missing session **or** Auth outage so public pages stay up.
- **Content type** — JSON bodies unless noted (`multipart/form-data` for uploads).
- **Success shape** — Often `{ data }` or `{ success: true }`. Endpoint sections below list specifics.
- **Error shape** — `{ error: string }` (some endpoints also return `{ ok: false, error }`).
- **Rate limiting** — Per IP via `lib/rate-limit.ts` (optional `keyPrefix` keeps route-specific counters separate). With `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`, counters are shared across serverless instances (Upstash fixed window); otherwise an in-memory fallback applies per instance (local/dev, or when Upstash is not configured / unreachable). **Outage policy:** if Upstash is configured but `limit()` fails, the handler logs and falls back to in-memory for that request (fail-open for availability — counters are then per-instance until Redis recovers). Production should set the Upstash env vars so limits are shared. Exceeded limit → **429** with `Retry-After` and `{ error: "Too many requests. Please try again later." }`.
- **Default write limit** — `DEFAULT_API_RATE_LIMIT`: **60 requests / minute / IP** (used by most write routes unless noted).

Related deep-dives: [PDF_AND_R2.md](PDF_AND_R2.md) (CV upload), [PROFILE_PICTURE.md](PROFILE_PICTURE.md), [VIEW_COUNT_FIX.md](../retrospectives/VIEW_COUNT_FIX.md).

Cross-cutting already in place on many routes: schema validation at the boundary (e.g. Zod); `handleApiError` in `lib/api/handle-api-error.ts` (optional log-only `meta`) on public application routes, by-id GET, and CV / profile-picture uploads; `withAuth` in `lib/api/with-auth.ts` so missing sessions stay **401** and are not mislabeled as unauthorized when later work fails. Open cross-cutting work (upload UX, etc.) is tracked in [Backlog.md](../product/Backlog.md). Historical refactors: [CODE_REVIEW.md](../engineering/CODE_REVIEW.md).

---

## Applications

### GET applications

`GET /api/applications`

List the authenticated user’s applications (newest first), paginated. Returns the fields the admin dashboard uses (search, card status, insights, archive/delete/edit links, share URLs) plus the F40 publish-completeness fields (`video_url`, names, `cv_type`, `primary_cv_id`, and visible contact `email` / `phone` / `linkedin_url`) so draft cards can gate **Publish**. Each item includes `public_id` for building share links (`/view/{public_id}/{slug}`). `public_id` is resolved read-only: valid `profiles.public_id` if present; Auth `user_metadata` only when **no** profiles row exists (never falls back to Auth when the row’s id is invalid — that can be another user’s id). This endpoint does **not** create a profiles row. When unresolved, `public_id` is `null` and the dashboard disables share/view actions (avoids `/view//…` and cross-user links).

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Query:**
  - `limit` — page size (default **20**, max **50**)
  - `offset` — rows to skip (default **0**)
  - `q` — optional case-insensitive search on `company`, `role`, or `slug` (max 100 chars; quotes and other filter metacharacters stripped)
  - `status` — optional filter: `active` \| `draft` \| `archived` (invalid values ignored; used by the onboarding checklist for an active-app count)
- **Errors:** `401` `{ error: "Unauthorized" }`; `429`; `500` `{ error: string }` (DB message or `"Failed to fetch applications"`)

**Success — `200`**

```json
{
  "data": [
    {
      "id": "uuid",
      "public_id": "k7x2m9ab",
      "slug": "acme-frontend-engineer",
      "company": "Acme",
      "role": "Frontend Engineer",
      "status": "active",
      "archived_at": null,
      "cv_url": "https://pub.example/cvs/…",
      "video_url": "https://youtube.com/watch?v=…",
      "first_name": "Ada",
      "last_name": "Lovelace",
      "cv_type": "tailored",
      "primary_cv_id": null,
      "email": "ada@example.com",
      "phone": null,
      "linkedin_url": "https://linkedin.com/in/ada",
      "cv_exists": true,
      "profile_picture_missing": false,
      "view_count": 12,
      "download_count": 3,
      "created_at": "2026-07-01T12:00:00.000Z",
      "last_viewed_at": "2026-07-20T09:30:00.000Z"
    }
  ],
  "meta": {
    "limit": 20,
    "offset": 0,
    "total": 47
  }
}
```

| Field                   | Type                                    | Notes                                              |
| ----------------------- | --------------------------------------- | -------------------------------------------------- |
| `data[].id`             | `string` (UUID)                         | Edit / archive / delete                            |
| `data[].slug`           | `string`                                | Public URL + search                                |
| `data[].company`        | `string`                                | Card title + search                                |
| `data[].role`           | `string`                                | Card title + search                                |
| `data[].status`         | `"active"` \| `"draft"` \| `"archived"` | Card status                                        |
| `data[].archived_at`    | `string` (ISO) \| `null`                | Set when archived; retention clock                 |
| `data[].cv_url`         | `string` \| `null`                      | Used for `cv_exists` check + publish gate          |
| `data[].video_url`      | `string`                                | Publish gate (YouTube intro)                       |
| `data[].first_name`     | `string` \| `null`                      | Publish gate                                       |
| `data[].last_name`      | `string` \| `null`                      | Publish gate                                       |
| `data[].cv_type`        | `"primary"` \| `"tailored"` \| omitted  | Publish gate with `primary_cv_id`                  |
| `data[].primary_cv_id`  | `string` \| `null`                      | Publish gate when `cv_type` is primary             |
| `data[].email`          | `string` \| `null`                      | Publish gate (visible contact; null = hidden)     |
| `data[].phone`          | `string` \| `null`                      | Publish gate (visible contact; null = hidden)     |
| `data[].linkedin_url`   | `string` \| `null`                      | Publish gate (visible contact; null = hidden)     |
| `data[].cv_exists`      | `boolean` (omitted if no `cv_url`)      | Dashboard “CV missing” badge when **false** (URL set but object gone). Omitted when the app has no résumé yet (incomplete draft). URLs outside our R2 public base default to **true** (unchecked). |
| `data[].profile_picture_missing` | `boolean`                        | Dashboard “Picture missing” badge when **true** (`show_profile_picture` on the row but no live `profiles.profile_picture_url`). |
| `data[].view_count`     | `number`                                | Status icon + insights                             |
| `data[].download_count` | `number`                                | Insights                                           |
| `data[].created_at`     | `string` (ISO)                          | Insights                                           |
| `data[].last_viewed_at` | `string` (ISO) \| `null`                | Insights; null if never viewed by a non-owner      |
| `meta.limit`            | `number`                                | Echo of applied page size                          |
| `meta.offset`           | `number`                                | Echo of applied offset                             |
| `meta.total`            | `number`                                | Total matching rows (after `q`, before page slice) |
TypeScript: `ApplicationListItem`, `ApplicationListResponse`, `APPLICATION_LIST_DEFAULT_LIMIT` / `APPLICATION_LIST_MAX_LIMIT` in `lib/types/application.ts` (projection: `APPLICATION_LIST_SELECT`).

**What works**

- Requires auth; scoped to `user_id` so users only see their own rows.
- Rate limited (default 60/min) before auth/query work.
- Dedicated `withAuth` → **401**; unexpected failures → **500** with server log (not mislabeled as unauthorized).
- Offset pagination with default page size **20** (max **50**) and `meta.total` for UI pagers.

### GET application status counts

`GET /api/applications/counts`

One snapshot of the authenticated user’s application tallies for the dashboard Summary rail. Selects only `status` (no list rows, profile lookup, or R2 HeadObject). Prefer this over four filtered `GET /api/applications` calls.

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Errors:** `401` `{ error: "Unauthorized" }`; `429`; `500` `{ error: string }`

**Success — `200`**

```json
{
  "data": {
    "all": 4,
    "active": 2,
    "draft": 1,
    "archived": 1
  }
}
```

| Field | Type | Notes |
| --- | --- | --- |
| `data.all` | `number` | Every application for this user |
| `data.active` | `number` | Live / published |
| `data.draft` | `number` | Not visible to recruiters |
| `data.archived` | `number` | Hidden from recruiters |

---

### GET prior application videos

`GET /api/applications/prior-videos`

Lightweight list for the create/edit **Reuse a video** dropdown. Returns up to **5** YouTube videos from the authenticated user’s recent applications. The query reads a wider set of non-empty `video_url` rows, drops URLs that are not YouTube, then slices to five — so a Vimeo URL does not take a slot. Selects only `id`, `company`, `role`, `video_url` — no profile lookup and **no** R2 `HeadObject` (unlike `GET /api/applications`). Prefer this over the dashboard list for video reuse. Optional `excludeId` (UUID) skips that application so edit still gets a full five others.

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Query:** optional `excludeId` (UUID) — ignored when missing or not a UUID
- **Errors:** `401` `{ error: "Unauthorized" }`; `429`; `500` `{ error: string }`

**Success — `200`**

```json
{
  "data": [
    {
      "id": "uuid",
      "company": "Acme",
      "role": "Engineer",
      "video_url": "https://www.youtube.com/watch?v=…"
    }
  ]
}
```

| Field | Type | Notes |
| --- | --- | --- |
| `data[].id` | `string` (UUID) | Application id (pass `excludeId` on edit so this list omits the current app) |
| `data[].company` | `string` | Label for the reuse menu |
| `data[].role` | `string` | Label for the reuse menu |
| `data[].video_url` | `string` | Trimmed non-empty YouTube URL |

**What works**

- Single HTTP request and a consistent snapshot across the four tallies.
- Leaves list-budget headroom for search and pagination.
- Optional server-side `q` search so pagination and filtering stay consistent.
- Stable ordering (`created_at` descending) for the dashboard.
- Clear success shape `{ data, meta }`.
- Projects only dashboard list fields (not `select("*")`).
- `normalizeListSearchQuery` caps length and strips PostgREST/`ilike` metacharacters (`%`, `_`, `*` as a `%` alias, `"`, `:`, commas, parens, backslash) before building the `or` filter so quoted `q` cannot 500 and users cannot inject wildcards.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

### POST applications

`POST /api/applications`

Create an application. Candidate fields fall back to the user’s profile when omitted. Omitted `email` / `phone` also respect profile `default_show_email` / `default_show_phone` (hidden → store null). If the profile row is missing or the lookup fails, omitted email and phone are stored as null — the account email is not used. Stores `show_profile_picture` only (avatar URL is read live from the profile on public view).

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Body** (`ApplicationCreateInput`): `company`, `role`, `slug` (required); `cv_url` optional/`null`, `video_url` optional/`""` on draft; optional `status` (`"active"` \| `"draft"` \| `"archived"`, **default `"draft"`** — F16-050). Creating as `"active"` must pass the publish completeness gate (names, résumé, YouTube, and at least one visible non-empty email, phone, or LinkedIn value). Also: `cv_type` (`"primary"` | `"tailored"`, default `"tailored"`), `primary_cv_id` (required when `cv_type` is `"primary"`), `first_name`, `last_name`, `location`, `portfolio_url`, `linkedin_url`, `email`, `phone`, `slugSegmentOrder` (`"company_role"` | `"role_company"` → stored as `slug_segment_order`, default `company_role`), `cv_filename`, `use_original_cv_filename` (omitted body defaults to `true`; the form defaults to `false` and sends `true` when Original name is on), `show_profile_picture`
- **Success:** `201` `{ data: Application }`
- **Errors:** `400` schema validation / insert / primary CV missing; `401`; `409` slug taken (`validateSlugForApplication` or unique constraint) or tailored `cv_url` already used; `429`; `500` unexpected failures

**What works**

- Auth required; inserts always set `user_id` from the session (not the client body).
- Rate limited.
- Dedicated `withAuth` → **401**; unexpected failures → **500** with server log (not mislabeled as unauthorized).
- **Schema validation** (`applicationCreateSchema` in `lib/validation/application.ts`): company / role / slug required; `cv_url` nullable; `video_url` may be empty; http(s) when URLs are present; slug format via `validateSlugFormat`; enums/booleans; rejects unexpected keys; `primary_cv_id` UUID required when `cv_type` is `"primary"`. Invalid bodies return clear **400** `{ error }` before any insert. Publish / active updates use `getApplicationPublishBlockers`.
- Profile snapshot / fallback for candidate fields keeps recruiter data on the application row.
- Avatar preference is a boolean only — no denormalized picture URL on the application row.
- **Primary CV:** when `cv_type` is `"primary"`, `primary_cv_id` must reference a row in the caller’s `primary_cvs` library; `cv_url` is resolved from that library row (client may send the same URL for convenience). **DB backstop (B3-042):** trigger `applications_primary_cv_same_user` rejects inserts/updates where `primary_cv_id` is not owned by the same `user_id`; trigger `primary_cvs_user_id_immutable` rejects any change to `primary_cvs.user_id` (keeps the id-only FK with `ON DELETE SET NULL` — a composite FK cannot use `SET NULL` without also nulling `user_id`). Migration `027` also **quarantines** any pre-existing cross-user rows (null FK, `status = draft`, scrub `cv_url` to a per-row sentinel so tailored uniqueness from `026` is preserved) so public pages cannot keep serving a stolen PDF URL.
- **Tailored CV:** when `cv_type` is `"tailored"` (default), `cv_url` must be a caller-owned tailored upload (`cvs/{userId}/tailored/…`); not a primary library key. The server stores a **canonical** public URL (pathname/object key only — search/hash stripped; path segments percent-encoded; `.`/`..` rejected or resolved via URL parsing). Reusing another application’s tailored object (same key / URL, including percent-encoded or query/fragment variants) returns **409**. Uniqueness: exact match on canonical `cv_url`, then keyset-paginated object-key scan for legacy variants (continues until an empty page, so a lower PostgREST `max_rows` cannot truncate the scan); Postgres partial unique index `applications_user_id_tailored_cv_url_key` is the race backstop.
- **Slug uniqueness:** calls `validateSlugForApplication` (same helper as `POST /api/slug/validate`) before insert so a taken slug returns **409** with `SLUG_COLLISION_USER_MESSAGE` without relying only on the DB. Postgres unique violations (`23505`) remain a race backstop: slug → same **409** message; tailored `cv_url` → tailored-in-use **409**.
- Returns **201** with the created row (`data`) and `public_id` (ensured on the profile during create) so the client can redirect to `/view/{public_id}/{slug}` without relying on stale client state.
- **Draft by default (F16-050):** omitted `status` inserts as `"draft"` (not publicly visible). The create form’s **Save & Preview** sends `status: "draft"` and redirects to `/view/{publicId}/{slug}` when `public_id` is present on the response (or already known client-side); otherwise it returns to `/admin`. **Publish** (dashboard or draft banner) sets `status: "active"`. Explicit `status: "active"` on create still works for callers that need an immediately live app.
- **Owner draft preview:** anonymous public GET still returns `{ status: "unavailable" }` for drafts. When the signed-in owner opens `/view/{publicId}/{slug}`, the page loads an owner-only preview of the public UI (banner + Publish / Edit) via a **single** `resolvePublicApplication` (`loadViewPageApplication` → `buildOwnerDraftPreview`) — recruiters never see draft content.

---

### PUT applications

`PUT /api/applications`

Update an application owned by the current user. Replacing a tailored `cv_url` deletes the previous tailored R2 object when it belongs to the caller (`deleteApplicationCvIfTailored` / `deleteCvIfOurs`). Primary library objects are never deleted here. Updates `show_profile_picture` when provided (avatar still comes from the profile at view time).

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Body** (`ApplicationUpdateInput`, Zod `applicationUpdateSchema`): `id` (UUID, required) plus optional partial fields (`company`, `role`, `slug`, `cv_url`, `video_url`, `status`, `cv_type`, `primary_cv_id`, candidate fields including `email` / `phone`, `slugSegmentOrder`, `cv_filename`, `use_original_cv_filename`, `show_profile_picture`). Unexpected keys → **400**. Setting `status` to `archived` sets `archived_at` (resets clock); `active`/`draft` clears `archived_at`.
- **Success:** `200` `{ data: Application }`
- **Errors:** `400` schema / insert-style validation / primary CV missing; `401`; `404` if missing or not owned; `409` slug collision or tailored `cv_url` already used; `429`; `500` unexpected failures

**What works**

- Auth required; dedicated `withAuth` → **401**; unexpected failures → **500** with server log (not mislabeled as unauthorized).
- Rate limited.
- **Schema validation** (`applicationUpdateSchema`): UUID `id`; optional trimmed fields / http(s) URLs / slug format; enums; rejects unexpected keys (blocks mass-assignment of `user_id`, counters, etc.). When `cv_type` is `"primary"`, `primary_cv_id` may be omitted (route reuses the row’s existing id); explicit `null` is rejected.
- Ownership check before update; **404** when missing or not owned.
- When `slug` is provided, re-checks uniqueness via `validateSlugForApplication` (exclude current id); Postgres `23505` on slug → **409** with `SLUG_COLLISION_USER_MESSAGE`; on tailored `cv_url` → tailored-in-use **409**.
- On tailored `cv_url` change: canonicalizes and persists the new URL first, then deletes the previous R2 object only after a successful update (`deleteApplicationCvIfTailored`). Object-key equality (not raw string) decides whether the previous file should be removed. Primary library objects are never deleted here.
- Rejects a new tailored `cv_url` that is not a caller-owned tailored upload (**400**), or that is already used by another of the caller’s applications (**409**, object-key compare + partial unique index). Keeping the same object on the current row is allowed. Switching to **primary** resolves URL from the caller’s `primary_cvs` library via `primary_cv_id` (falls back to the row’s existing `primary_cv_id` when the body omits it). Same-user ownership is also enforced in Postgres (B3-042 trigger).
- **Download filename:** a PUT that only sets `cv_filename` (no `cv_type` / `primary_cv_id` / `cv_url`) updates the download name without re-resolving or requiring a primary CV id. When the primary path does run, an explicit `cv_filename` in the body is kept; otherwise the library filename is used.
- Persists `show_profile_picture` when provided (public view uses live profile picture).
- Maps `slugSegmentOrder` → `slug_segment_order` instead of exposing the DB column name as the only contract.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

### DELETE applications

`DELETE /api/applications`

Hard-delete an application and its tailored CV object in R2 (when the URL belongs to the caller).

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Query:** `id` (UUID, required)
- **Success:** `200` `{ success: true }`
- **Errors:** `400` missing/invalid id / DB error; `401`; `404` if missing or not owned; `429`; `500` R2 cleanup failure or unexpected errors

**What works**

- Auth required; dedicated `withAuth` → **401**; unexpected failures → **500** with server log (not mislabeled as unauthorized).
- Rate limited.
- Validates `id` as a UUID before querying (**400** if missing or malformed).
- Ownership check before delete; **404** when missing or not owned.
- **Fail-closed R2 cleanup:** for tailored CVs (`cv_type === "tailored"` **and** key under `cvs/{userId}/tailored/…`), deletes the R2 object first (`deleteApplicationCvIfTailored`). If R2 delete fails **or** `R2_PUBLIC_BASE_URL` is unset → **500** and the DB row is **not** removed (no orphaned “deleted” apps with leftover PDFs). Primary library objects are never deleted here (allow-list, not deny-list).
- Only then deletes the applications row.
- Archive (`PUT` `status: archived`) remains the reversible soft-hide; hard `DELETE` is intentional and irreversible. A possible later alternative (middle-ground delete + orphan tailored-CV cron) is noted in [PDF_AND_R2.md](PDF_AND_R2.md).

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

### GET application by public path

`GET /api/applications/[publicId]/[slug]`

Public fetch of one application by the owner’s opaque `public_id` and per-user `slug`. Adds `cv_exists` when `cv_url` is an R2 public URL (`HeadObject`). URLs outside our R2 public base omit `cv_exists` so the UI does not treat them as missing. See [PUBLIC_URL_OPTION_B.md](../retrospectives/PUBLIC_URL_OPTION_B.md).

- **Auth:** Not required
- **Rate limit:** **120 requests / minute / IP**
- **Success:** `200` `{ data: PublicApplicationResponse }` — either the full recruiter DTO (`PublicApplication`, `status: "active"`) or `{ status: "unavailable" }` when the row exists but must not expose content (`archived` or `draft`). Omits `user_id`, analytics, storage FKs, and other owner-only fields.
- **Errors:** `404` when the public id + slug pair does not resolve (e.g. deleted or never existed); `429`; `500`

**What works**

- Public by design for shareable recruiter links; no login required.
- Per-IP rate limit (120/min) tuned for viewing while limiting scraping.
- Active apps return a **public DTO** (`toPublicApplication`): company/role, candidate identity & links, avatar, CV/video media, `status: "active"`, and optional `cv_exists` — not the full applications row. That helper accepts only `ActiveApplication` and **throws** if status is not `"active"` (defense against mistaken direct use). Callers that may see draft/archived rows must use `toPublicApplicationResponse`. Owner draft preview uses `toOwnerPreviewApplication` / `buildOwnerDraftPreview` (never on the anonymous GET path).
- **Unavailable stub:** archived and draft apps return `{ status: "unavailable" }` only (no PII or media) on the public GET. Skips R2 `HeadObject`. The public view page shows one empty state for unavailable **and** for **404** (deleted / unknown URL), except when the signed-in owner is previewing their own draft (F16-050).
- `cv_exists` helps the UI avoid broken “View CV” links when an **R2** object is missing (active apps only). Omitted for non-R2 URLs.
- Clear **404** when the public id + slug pair does not resolve.
- Invalid `publicId` or slug format is rejected in `resolvePublicApplication` before any DB query (same helper as view / download).
- Resolution uses the service-role admin client (profile + application). Anon clients cannot enumerate `applications` via PostgREST; only owners SELECT their own rows under RLS.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

### GET application by id

`GET /api/applications/by-id/[id]`

Owner-only fetch for the edit page and draft-preview CV retry. Same `cv_exists` behaviour as the public slug GET. When `show_profile_picture` is true, also attaches display-only `profile_picture_url` from the owner's profile (cache-busted), matching public share / draft preview SSR.

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Success:** `200` `{ data: Application & { cv_exists?: boolean; profile_picture_url: string | null } }`
- **Errors:** `400` invalid UUID; `401`; `404` if missing or not owned; `429`; `500` `{ error: "Failed to fetch application" }`

**What works**

- Auth required; filters by both `id` and `user_id` so owners cannot load another user’s row.
- Dedicated by-id endpoint avoids fetching the full list just to edit one application.
- Same `cv_exists` enrichment as the public slug GET for consistent edit UX.
- Resolves live profile picture when the application shows it (so draft-preview refetch keeps the avatar).
- Profile lookup failures return **500** via `handleApiError` (a missing profiles row still yields `profile_picture_url: null`).
- Rate limited (default 60/min) before auth/query work — same as other authenticated application/profile reads.
- Validates `id` as a UUID (**400** when malformed) before querying.
- Auth failures stay **401**; unexpected errors are logged via `handleApiError` and return **500**.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

### POST application view

`POST /api/applications/[publicId]/[slug]/view`

Record a page view. Owner views are acknowledged but **not** counted. Non-owner increments use the `increment_application_view_count(p_public_id, p_slug)` SECURITY DEFINER RPC via the service-role admin client (updates `view_count` and `last_viewed_at`). See [VIEW_COUNT_FIX.md](../retrospectives/VIEW_COUNT_FIX.md).

- **Auth:** Not required (session used only to detect owner)
- **Rate limit:** Default (60/min) per IP, plus **10/min per IP per application path**
- **Success:** `200` `{ success: true }`
- **Errors:** `403` (missing/foreign origin signal); `404`; `429`; `500`

**What works**

- Owner self-views are detected via session and excluded from the count.
- Increments go through a SECURITY DEFINER RPC with the service-role client (avoids RLS update issues for anonymous viewers).
- Rate limited (per IP and stricter per IP+`publicId`/`slug`); returns a simple `{ success: true }` contract.
- Also updates `last_viewed_at` for non-owner views.
- Archived / draft apps return **404** (same as missing) and are **not** counted when the request reaches resolve / visibility checks.
- Invalid `publicId` or slug format returns **404** without querying the database (`resolvePublicApplication` + `validateSlugFormat`).
- **Server-side dedupe:** after a successful ack (owner skip or RPC), sets an httpOnly cookie (`mhv_view_{publicId}_{slug}`, 24h). Repeat POSTs with that cookie return **200** without resolving or incrementing. Client `sessionStorage` remains a UX optimization only.
- RPC failures log `publicId` / `slug` / PostgREST `code` via `handleApiError` `meta` (server-only); the client still sees a generic message.
- **Same-origin gate:** requires matching `Origin`, allowed `Referer` origin, or `Sec-Fetch-Site: same-origin` (**403** otherwise). Defense in depth only — forgeable with crafted clients.

**Accepted limitations**

- Cookie dedupe is best-effort (cleared cookies / other browsers still count). **Not planned for now** to move dedupe tokens to Redis.
- **Dedupe before visibility:** if a prior view cookie is present, the handler returns **200** without resolving the app — so a path that was active when the cookie was set can still ack after the app becomes archived / draft (or is deleted), instead of **404**. **Not planned for now.**
- Same-origin gate is forgeable defense-in-depth (documented intentional).

**Durable limits (D3-001):** Per-IP and per-path counters use Upstash when configured. Invalid `publicId` / slug formats do **not** create per-path rate-limit keys (IP limit still applies).
---

### POST application download

`POST /api/applications/[publicId]/[slug]/download`

Record a CV download. Same owner-exclusion and RPC pattern as view (`increment_application_download_count(p_public_id, p_slug)`).

- **Auth:** Not required (session used only to detect owner)
- **Rate limit:** Default (60/min) per IP, plus **10/min per IP per application path**
- **Success:** `200` `{ success: true }`
- **Errors:** `403` (missing/foreign origin signal); `404`; `429`; `500`

**What works**

- Mirrors the view-count pattern: owner excluded, SECURITY DEFINER RPC, service-role client.
- Rate limited (per IP and per IP+path); consistent `{ success: true }` response.
- Keeps download analytics aligned with view analytics for the dashboard.
- Archived / draft apps return **404** and are **not** counted when the request reaches resolve / visibility checks.
- Invalid `publicId` or slug format returns **404** without querying the database (same early check as view).
- Same **httpOnly dedupe cookie** pattern as view (`mhv_download_{publicId}_{slug}`, 24h).
- RPC failures log path + `code` via `handleApiError` `meta` (same as view); client message stays generic.
- Same **same-origin gate** as view (`Origin` / `Referer` / `Sec-Fetch-Site`) → **403** when absent or foreign.

**Accepted limitations**

- Same cookie dedupe caveats as view. **Not planned for now** to move dedupe tokens to Redis.
- **Dedupe before visibility:** cookie short-circuit can **200** after archive/draft/delete without **404** (no count bump / no CV serve). **Not planned for now.**
- Same-origin gate is forgeable defense-in-depth (same as view).

**Durable limits (D3-001):** Same Upstash / validate-before-key behavior as view.

---

## Profile

### GET profile

`GET /api/profile`

Return the current user’s profile. **Read-only** — does not create a row. If no profile exists (`PGRST116`), returns **404**.

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Success:** `200` `{ data: Profile }`
- **Errors:** `404` profile not found; `401`; `429`; `500`

**What works**

- Auth required; selects only by session `user_id`.
- Distinguishes “no row” (`404`) from other DB errors (`500`).
- Profiles are normally created at signup; GET never creates a row.
- Rate limited (default 60/min) before auth/query work.
- Dedicated `withAuth` → **401**; unexpected failures after auth → **500** with server log (not mislabeled as unauthorized).

---

### PUT profile

`PUT /api/profile`

Upsert profile fields (row usually already exists from signup). Requires non-empty `first_name` and `last_name` (after merge with existing — so picture-only updates work). Omitted names and `public_id` are seeded from Auth `user_metadata` when present and the profiles value is missing/blank (C3-026), so a picture-only PUT from **Profile** (`/admin/profile`) can create or repair the row. Pictures are changed only on Profile — New Application does not upload them. Names introduced by this request (body or metadata seed) must satisfy the **100**-character max; an existing over-long stored name is preserved so picture-only updates still succeed. Assigns or preserves `public_id`. Body is schema-validated with Zod. When names/`public_id` change **or** Auth `user_metadata` names/`public_id` are already out of sync, syncs Auth `user_metadata` (so a same-name save can repair a prior failed sync — F12-031). When `profile_picture_url` changes, **after** a successful upsert deletes the previous Storage object. When a non-null picture URL is committed, also sweeps other objects in the user’s Storage folder while keeping the committed path (F9-037 / F9-062 — purge is not done on upload). Applications do not store a picture URL copy — they read the live profile URL when `show_profile_picture` is true. See [PROFILE_PICTURE.md](PROFILE_PICTURE.md).

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Body** (`ProfileUpdateInput`, Zod `profileUpdateSchema`): Optional `first_name`, `last_name`, `location`, `portfolio_url`, `linkedin_url`, `profile_picture_url`, `contact_email`, `phone`, `default_show_*` booleans (`email`, `phone`, `profile_picture`, `location`, `linkedin`, `portfolio`), and `collapse_about_you` (boolean; default **true** — collapse About you on applications after the first live app) — omit picture field to leave unchanged; `null` to clear nullable strings. Unexpected keys → **400**. Max lengths: names **100**, location **200**, phone **40**, contact email **254**, URLs **2048**. Non-null picture URL must be on the configured Supabase origin (`NEXT_PUBLIC_SUPABASE_URL`) under the caller’s Storage folder.
- **Success:** `200` `{ data: Profile }` optionally with `warnings: string[]` (e.g. Storage delete or metadata sync failed)
- **Errors:** `400` schema / unowned picture URL / missing names / over-long introduced names / no visible contact method when the body includes contact values or any `default_show_*` flag / upsert error; `401`; `429`; `500`

**What works**

- Auth required; upsert keyed by `user_id` (create-on-first-save).
- Rate limited; Zod validation; ownership check on picture URLs (origin must match `NEXT_PUBLIC_SUPABASE_URL`; path-only lookalikes on other hosts → **400**).
- Loads the current row before merge. **No row** (`PGRST116`) allows create-on-first-save; any other read error → **500** (does not treat a failed read as an empty profile).
- Visible-contact check (at least one of email, phone, or LinkedIn filled and shown) runs only when the body includes `contact_email`, `phone`, `linkedin_url`, or a `default_show_*` flag. A `collapse_about_you`-only save is not rejected because contact channels are hidden.
- Omitted `first_name` / `last_name` / `public_id` are seeded from Auth `user_metadata` when the profiles value is missing or blank (picture-only create/repair); body and metadata-seeded names are capped at **100** characters (legacy over-long stored names are left as-is).
- Deletes previous Storage object after successful write when the URL changes; picture-changing PUTs are serialized per user on this instance (best-effort); re-reads live URL before cleanup (failed re-read → `warnings`, no false “still clear”); when still current, also purges other folder objects keeping that path (F9); non-picture saves do not purge; surfaces partial failures as `warnings`. Concurrent picture updates may return **429**.
- No applications fan-out for picture URLs (live profile read on view).
- Dedicated `withAuth` → **401**; unexpected failures after auth → **500** with server log (not mislabeled as unauthorized).
- Syncs Auth `user_metadata` (`first_name`, `last_name`, `public_id`) when DB names change **or** Auth names/`public_id` are out of sync (same-name PUT can repair a prior failed `updateUser` — F12-031); sync failures become `warnings` while still returning **200** + `data`. Names written to Auth are truncated to **100** characters so metadata never holds an over-long seed (legacy over-long profiles values may still differ until the user edits them).

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

### GET profile primary CVs

`GET /api/profile/primary-cvs`

List the authenticated user’s primary CV library (newest first). Each row includes usage metadata for delete UX.

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Success:** `200` `{ data: PrimaryCv[] }` — each item includes `applications_count` and `used_by` (preview of applications referencing that primary; capped for UI)
- **Errors:** `400` DB error; `401`; `429`

**What works**

- Auth required; scoped to session `user_id`.
- Rate limited.
- Joins application references so delete flows can show count + preview without extra round trips.
- Library UI ignores stale GET responses (so a slow initial load cannot overwrite a later upload/delete refresh) and disables upload until the first load completes. Manage-library modal blocks Done / Escape / backdrop while an upload or delete request is in flight. Closing the modal (e.g. during load) marks that instance unmounted and invalidates its in-flight GET so a late refresh cannot call `onLibraryChange` after a newer reopen.
- Create/edit forms ignore a slower initial library GET after the Manage-library modal has applied a newer list, so an upload cannot be overwritten (dropdown emptied / create flow flipped to tailored).

---

### POST profile primary CV

`POST /api/profile/primary-cvs`

Upload a PDF to the primary CV library (max **5** per user today — Free/Pro default; Premium planned **15**). Object key: `cvs/{userId}/primary/{id}.pdf`. See [PDF_AND_R2.md](PDF_AND_R2.md).

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Body:** `multipart/form-data` with `file` (PDF, max **3 MB**); optional `label` (max **120** chars; over-length → **400**, not truncated)
- **Success:** `201` `{ data: PrimaryCv & { applications_count: 0, used_by: [] } }`
- **Errors:** `400` missing file / invalid label / library at max / validation; `401`; `429`; `500` (R2 not configured / upload failure)

**What works**

- Auth required; early count check against `PRIMARY_CV_MAX_PER_USER` (**5**) before R2 upload.
- **Atomic cap (F13-032):** migration `028` — BEFORE INSERT trigger `primary_cvs_library_cap` takes a per-user advisory lock, counts rows, and rejects when at `primary_cv_library_max_for_user()` (today returns **5**). Concurrent POSTs cannot slip past the max; insert failure rolls back R2 and returns the same friendly **400** copy (not the raw Postgres message). When Premium raises the limit (E2), update **both** `primary_cv_library_max_for_user()` and the early API check (`PRIMARY_CV_MAX_PER_USER` / plan-aware equivalent) — raising only the DB function would still block Premium users at **5** before upload.
- **Schema validation** (`primaryCvLabelSchema` in `lib/validation/primary-cv.ts`): optional `label` trimmed; empty → `null`; max **120**; non-string rejected; clear **400** before count/R2 work.
- PDF-only, **3 MB** max, `%PDF` magic-byte check.
- Writes R2 object then inserts `primary_cvs` row; rolls back R2 on insert failure.
- Returns usage fields (`applications_count: 0`, `used_by: []`) for consistent client shape.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

### DELETE profile primary CV

`DELETE /api/profile/primary-cvs?id=…`

Remove a primary CV from the library and delete its R2 object. Applications that still reference it keep the URL but show **CV missing** on the dashboard until edited.

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Query:** `id` (required, primary CV UUID)
- **Success:** `200` `{ success: true, applications_affected: number }`
- **Errors:** `400` missing/invalid id / DB error; `401`; `404` not found or not owned; `429`; `500` if R2 cleanup fails

**What works**

- Auth + ownership check before delete.
- **Schema validation** (`primaryCvDeleteQuerySchema`): trimmed non-empty UUID `id`; missing/blank → **400** “Primary CV id is required”; malformed → **400** “Primary CV id must be a valid UUID” (before DB lookup).
- **Fail closed:** deletes the R2 object first (`deleteCvIfOurs`); on R2 failure → **500** and the library row is left intact. Then deletes the `primary_cvs` row.
- Returns `applications_affected` count for confirm UX (client may show this before calling DELETE).
- After a successful delete, the library UI refreshes the list **then** shows a still-referenced warning when `applications_affected` > 0 (so the refresh cannot wipe the message). If the refresh fails, the warning is still shown and notes that the list could not be refreshed. Upload and delete are serialized in the library UI so an in-flight upload refresh cannot clear that warning.

**Accepted limitations**

- Fail-closed R2-first delete is intentional (avoids orphan PDFs). The inverse failure mode (DB delete fails after R2 succeeds) is tracked as middle-ground / orphan cleanup in [Backlog.md](../product/Backlog.md) / [PDF_AND_R2.md](PDF_AND_R2.md).

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

## Slugs

### POST slug

`POST /api/slug`

Derive a slug from company/role (and optional name-in-URL rules) via `reserveBaseSlug`. Generated slugs are clamped to **128** characters (same limit as `validateSlugFormat`). When name-in-URL is set and the combined slug would exceed 128, the **name segment is preserved** and company/role is truncated first (`buildSlug`). Returns **409** if that exact slug is already taken **for the current user** (no numeric suffix). Optional `excludeId` ignores the current row when editing. Slugs are unique per user (`UNIQUE (user_id, slug)`), not globally.

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Body:** `company`, `role` (required); optional `excludeId` (UUID), `slugSegmentOrder` (`"company_role"` | `"role_company"`)
- **Success:** `200` `{ slug: string }`
- **Errors:** `400` invalid JSON / schema; `401`; `404` `excludeId` missing or not owned; `409` collision; `429`; `500`

**What works**

- Auth required; dedicated auth try/catch → **401**.
- Rate limited.
- **Schema validation** (`slugReserveSchema` in `lib/validation/slug.ts`): trimmed non-empty `company` / `role` (max length); optional `slugSegmentOrder`; UUID `excludeId`; rejects unexpected keys; malformed JSON / non-object bodies → clear **400**.
- When `excludeId` is present, verifies the application belongs to the current user before reserving (**404** otherwise).
- Uses shared `reserveBaseSlug` / `SlugCollisionError` for consistent slug rules and a clear **409** when taken.
- Supports name-in-URL positions and `excludeId` for edit flows without inventing numeric suffixes.
- Logs unexpected failures before returning **500**.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

### POST slug validate

`POST /api/slug/validate`

Check format and uniqueness of a proposed slug **for the current user** (used when the user edits the slug field manually). Invalid or taken slugs return **200** with `{ ok: false, error }` (not 4xx), so the client can show inline feedback.

- **Auth:** Required
- **Rate limit:** **30 requests / minute / IP** (`SLUG_VALIDATE_RATE_LIMIT`, key `slug-validate:${ip}` so other routes do not share this counter)
- **Body:** `slug` (string, required; may be empty for format feedback); optional `excludeId` (UUID)
- **Success:** `200` `{ ok: true }` or `200` `{ ok: false, error: string }`
- **Errors:** `400` invalid JSON / schema; `401`; `404` `excludeId` missing or not owned; `429`; `500` `{ ok: false, error }`

**What works**

- Auth required; dedicated auth try/catch → **401**.
- Tighter rate limit than general writes (**30/min**), suited to the debounced slug field while capping abuse. Counter is namespaced (`slug-validate:${ip}`) so profile/list/upload traffic cannot burn this allowance (and vice versa).
- **Schema validation** (`slugValidateSchema`): requires a string `slug`; UUID `excludeId`; rejects unexpected keys; malformed JSON / non-object bodies → clear **400**.
- When `excludeId` is present, verifies ownership via `assertExcludeIdOwnedByUser` (**404** otherwise).
- Shared `validateSlugForApplication` covers format + uniqueness.
- **200** + `{ ok: false, error }` is a deliberate UX contract for inline form feedback (invalid or taken slugs are not **4xx**).
- Logs unexpected failures before returning **500**.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

## YouTube

### GET YouTube preview

`GET /api/youtube/preview?url={youtubeUrl}`

Auth-only helper for create/edit: resolves a YouTube URL to **title** + **thumbnail** via YouTube oEmbed, or reports that the video is private / not embeddable.

**What works**

- Requires auth; rate-limited (**30/min**, namespaced `youtube-preview`).
- Accepts watch / youtu.be / embed / Shorts URLs on http(s) only (normalized to a watch URL for oEmbed). Non-http schemes such as `ftp://` are rejected the same way application save rejects them.
- **200** `{ data: { video_id, title, thumbnail_url } }` when oEmbed succeeds (public and unlisted).
- **422** `{ error, code: "unavailable" }` when YouTube returns 401/403/404 (private or embedding disabled).
- **400** for missing / non-YouTube URLs; **502** when oEmbed fails for other reasons; **401** / **429** as usual.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

## Uploads

### POST upload CV

`POST /api/upload`

Upload a tailored CV PDF to Cloudflare R2. Requires an idempotency key so retries reuse the same object. Full details: [PDF_AND_R2.md](PDF_AND_R2.md).

- **Auth:** Required
- **Rate limit:** **10 / minute** per IP and per user; max **2** concurrent uploads per user (best-effort per instance)
- **Body:** `multipart/form-data` with `file` (PDF, max **3 MB**)
- **Idempotency:** Header `Idempotency-Key` / `idempotency-key`, or form field `idempotency_key`: 8–128 chars, `[a-zA-Z0-9_-]` only. Object key: `cvs/{userId}/tailored/<key>.pdf`. Request body is validated as PDF and hashed (SHA-256) **before** replay. If the object already exists and size, content type, and stored content digest match → `{ url, idempotent: true }` without re-upload; mismatch (including legacy objects with no digest metadata) → **409**.
- **Success:** `200` `{ url: string, idempotent: boolean }`
- **Errors:** `400` missing/invalid file or key; `401`; `409` idempotency key reused with a different file; `429`; `500` (R2 not configured / upload failure)

**What works**

- Auth required (`withAuth()` runs **before** the R2 config probe so unauthenticated callers get **401**, not a **500** “not configured” leak — F7-035).
- Stricter rate limit than general writes (**10/min** IP + user) and a concurrent upload cap (**2** per user, in-memory / per instance). IP + user counters are durable via Upstash when configured.
- Restricts to PDF MIME type and **3 MB** max size; rejects bodies that do not start with `%PDF` (magic bytes), not MIME alone — including on idempotent replay (F7-036).
- Idempotency keys scoped per user (`cvs/{userId}/tailored/<key>.pdf`); `PutObject` stores SHA-256 hex in object metadata (`sha256`); HeadObject replay returns the same URL only when size, content type, and digest match (F7-036).
- **Atomic create:** `PutObject` uses `IfNoneMatch: "*"` so concurrent creates with the same key cannot overwrite; **412** (and a single **409** retry) re-checks HeadObject and returns `{ url, idempotent: true }` or **409** on mismatch.
- Fails clearly when R2 is not configured (`handleApiError` with log-only `meta.userId` after auth). HeadObject/PutObject failures use `handleApiError` with log-only `meta` (`userId`, file `size`, S3 `storageStatus` when present). Client messages stay generic.
- Application attach/delete paths authorize object keys per user (`isOwnedTailoredCvUrl` on attach / allow-list `deleteApplicationCvIfTailored` on app delete). Tailored `cv_url` values must be unique across the caller’s applications (**409** if reused; canonical URL + partial unique index); re-uploading the same PDF for another app creates a new object key. Primary CVs are shared via `cv_type: "primary"` and are not subject to the one-URL-per-app rule.
- **Client Save UX (F8):** `ApplicationForm` maps upload **400** / **401** / **409** / **429** / **5xx** (and network failures) via `messageForUploadFailure` / `messageForUploadNetworkError`; other non-5xx statuses fall back to **400**-style actionable copy (not “try again in a moment”); Save shows **Preparing…** while hashing the selected PDF, then **Uploading…** during `POST /api/upload`, then **Saving…**; file choose/remove stays disabled for the full Save lifecycle (validation + upload + final save); file identity for cache/idempotency is a **content SHA-256** signature; the same idempotency key is reused on network/**5xx** retry, and rotated on **409** or when the selected file content changes (`resolveCvUploadIdempotencyKey` — F8-063). Pending-file generation is advanced on every clear/replace path so in-flight digests cannot restore a stale selection; a failed digest after leaving primary restores `cvMode` + `selectedPrimaryId` with the prior CV fields.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

### POST upload profile picture

`POST /api/upload/profile-picture`

Upload a unique avatar object at `{user_id}/{uuid}.{jpg|png|webp}` in the `profile-pictures` bucket (`upsert: false`) and return the public URL. Does **not** overwrite the live committed URL and does **not** purge other folder objects — that runs on successful `PUT /api/profile` after the URL is committed (F9-037 / F9-062). Intended to be called from profile **Save** (upload-on-save), not on file pick. See [PROFILE_PICTURE.md](PROFILE_PICTURE.md).

- **Auth:** Required
- **Rate limit:** Default (60/min)
- **Body:** `multipart/form-data` with `file` (JPEG, PNG, or WebP; max **5 MB**)
- **Success:** `200` `{ url: string }`
- **Errors:** `400` missing/invalid file; `401`; `429`; `500`

**What works**

- Unique path per upload; folder leftovers / previous object are cleaned on profile URL commit, not on upload.
- Auth required (dedicated check → **401**); Storage / unexpected failures use `handleApiError` → **500** with a generic client message. Server logs include log-only `meta` (`userId`, file `size`, Storage `status` / `statusCode` as `storageStatus`).
- Rate limited; JPEG/PNG/WebP MIME + magic-byte / light header checks (JPEG SOI, PNG IHDR, WebP VP8\*); **5 MB** cap. Object extension and `contentType` follow detected bytes, not the client MIME alone.
- **Client Save UX (F8 / F9-052):** `ProfileForm` uses `uploadProfilePictureFile` (30s timeout) + friendly error/warning mapping; Save shows **Uploading…** then **Saving…**. PUT `warnings` are mapped to plain copy. While upload/save is in flight, Escape is ignored until the request finishes or times out. Pictures are changed on Profile, not on New or Edit.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

## Auth

Auth handlers use `createSupabaseRouteClient` so `Set-Cookie` is applied on the JSON response. See [SUPABASE_AUTH_SETUP.md](SUPABASE_AUTH_SETUP.md).

### POST auth login

`POST /api/auth/login`

- **Auth:** Not required
- **Rate limit:** **15 / minute / IP**
- **Body:** `{ email, password }` — email trimmed, valid format, max **254**; password required, max **72** UTF-8 bytes (bcrypt/GoTrue bound)
- **Success:** `200` `{ success: true }` (+ session cookies)
- **Errors:** `400` invalid/missing fields or malformed JSON; `401` bad credentials (generic message); `413` body too large; `429`; `500` no session or unexpected Auth failure

**What works**

- Per-IP rate limit (**15/min**) to blunt brute force while allowing typo retries.
- Zod body validation (`loginBodySchema`); malformed JSON → **400** “Invalid JSON body”; bodies over **8 KiB** (raw bytes, streamed with early cancel) → **413** (F1-040).
- Uses the route client so session cookies land on the response (middleware can read them next request).
- Auth failures return a **generic** “Invalid email or password” (no provider message / less email enumeration); unexpected Auth throws are logged and return a generic **500** (F1-040).
- Distinguishes validation (**400**), auth failure (**401**), and missing session / unexpected (**500**).
- Bootstraps a missing `profiles` row from Auth `user_metadata` after a successful sign-in (`bootstrapInitialProfile` → `createInitialProfile`). Failures are logged; login still succeeds.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

### POST auth signup

`POST /api/auth/signup`

- **Auth:** Not required
- **Rate limit:** **5 / minute / IP**
- **Body:** `{ email, password, confirmPassword, first_name, last_name }` — all required; email trimmed/valid (max **254**); names trimmed, non-empty, max **100**; `password` and `confirmPassword` must match; password ≥ **8** Unicode code points, ≤ **72** UTF-8 bytes, and ≥ **1** special character that is not a Unicode letter, number, or whitespace (F1-041)
- **Success:** `200` `{ success: true, requiresConfirmation: false }` with cookies when a session is created immediately; or `200` `{ success: true, requiresConfirmation: true }` when email confirmation is required. **Duplicate / already-registered emails** return the same `200` + `requiresConfirmation: true` body **and** copy any cookies written during `signUp` (e.g. PKCE verifier) so `Set-Cookie` cannot enumerate accounts (F1-040).
- **Errors:** `400` (validation, password rules, mismatch, malformed JSON, or non-duplicate Auth rejection with **generic** message); `413` body too large; `429`; `500` unexpected Auth failure

`emailRedirectTo` is set to `{origin}/auth/callback`. First/last name and `public_id` are stored in Auth `user_metadata` and a `profiles` row is created via the service-role helper (`createInitialProfile`) — works with or without an immediate session. When confirmation is required, the response **preserves PKCE cookies** from `signUp` so `/auth/callback` can exchange the email link code. The callback retries `createInitialProfile` idempotently. Immediate-session signups retry once on failure; **login** also bootstraps a missing profiles row (C1-009).

**Side effects**

- Creates a `profiles` row (`user_id`, `public_id`, `first_name`, `last_name`; other columns null). Failures are logged; signup still succeeds. Retries: confirmation `/auth/callback`, one extra attempt when a session is issued immediately, and `POST /api/auth/login` bootstrap.
- `createInitialProfile` re-selects by `user_id` on unique conflicts (does not treat a `public_id` collision as success), regenerates invalid/`taken` public ids, and always reconciles Auth `user_metadata.public_id` to the profiles value (sync failure is returned as an error) (C1-010, C1-038).

**What works**

- Tight **5/min** rate limit (stricter than login’s **15/min**).
- Zod body validation (`signupBodySchema`) + shared password helper used by the signup form (F1-040, F1-041). Bodies over **8 KiB** → **413**.
- Auth rejections for **duplicate emails** return the same confirmation-style **200** as a new signup needing email verify (F1-040). Other Auth failures stay a **generic** **400**.
- Explicit `requiresConfirmation` flag so the UI can guide email-confirm flows.
- Sets `emailRedirectTo` to `/auth/callback` on the current origin.
- Seeds Auth `user_metadata` and inserts the initial profiles row (service role; idempotent).

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

### POST auth logout

`POST /api/auth/logout`

- **Auth:** Not required
- **Rate limit:** **20 / minute / IP**
- **Body:** None
- **Success:** `200` `{ success: true }` (session cleared)
- **Errors:** `429`

**What works**

- Rate limited (looser than login/signup, still bounded).
- Uses the route client so `signOut` clears session cookies on the response.
- Simple, idempotent-friendly success contract.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

## Waitlist

### POST waitlist

`POST /api/waitlist`

Pre-launch landing-page signup. Inserts into `waitlist_signups` via the service-role admin client.

- **Auth:** Not required
- **Rate limit:** **5 / minute / IP**
- **Body — required:** `email`, `first_name`, `job_search_status` (`Actively searching` | `Casually looking` | `Career planning` | `Other`)
- **Body — optional:** `primary_goal` (`Get more interviews` | `Track my applications` | `Stand out to recruiters` | `Network with recruiters` | `Other`), `career_stage` (`Entry-level` | `Junior (1–3 years)` | `Mid-level (3–7 years)` | `Senior (7+ years)` | `Other`), `website` (honeypot — must be empty / omitted; non-empty → silent **200** without insert)
- **Success:** `200` `{ success: true }`
- **Errors:** `400` validation (incl. Zod email / `first_name` max **100**); `409` duplicate email; `413` body too large; `429`; `500`

**What works**

- Strict **5/min** rate limit for a public write endpoint.
- Zod body schema (`lib/validation/waitlist.ts`): required fields, enum allowlists, `email` via Zod email + max **254**, `first_name` trimmed non-empty max **100** (F3-064).
- Honeypot field `website`: filled → **200** `{ success: true }` with no DB insert (F3-039 light; no CAPTCHA). Checked on the raw body **before** Zod so bots cannot probe validation with invalid fields.
- Soft JSON body cap (**4 KiB**); malformed JSON → **400**; oversized → **413**.
- Normalizes email to lowercase on insert.
- Maps unique violations to **409**; generic message for other DB errors (logs server-side).
- Insert-only via service role; response does not return row data.

**Open work:** Tracked in [Backlog.md](../product/Backlog.md) — do not re-list here.

---

## Types

Canonical TypeScript shapes live in:

- `lib/types/application.ts` — `Application` / `ActiveApplication`, `PublicApplication` / `UnavailablePublicApplication` / `PublicApplicationResponse`, `assertActiveApplication`, `toPublicApplication` / `toPublicApplicationResponse`, `ApplicationListItem`, `ApplicationListResponse`, `ApplicationCreateInput`, `ApplicationUpdateInput`, `ApplicationCvType` (`"primary"` | `"tailored"`)
- `lib/validation/application.ts` — `applicationCreateSchema` / `formatApplicationCreateZodError` for `POST /api/applications`; `applicationUpdateSchema` / `formatApplicationUpdateZodError` for `PUT /api/applications`
- `lib/validation/slug.ts` — `slugReserveSchema` / `formatSlugReserveZodError` for `POST /api/slug`; `slugValidateSchema` / `formatSlugValidateZodError` for `POST /api/slug/validate`
- `lib/validation/waitlist.ts` — `waitlistBodySchema` / `formatWaitlistZodError` for `POST /api/waitlist`
- `lib/validation/primary-cv.ts` — `primaryCvLabelSchema` / `primaryCvDeleteQuerySchema` / `formatPrimaryCvZodError` for `POST`/`DELETE /api/profile/primary-cvs`
- `lib/types/profile.ts` — `Profile`, `ProfileUpdateInput`
- `lib/types/primary-cv.ts` — `PrimaryCv`, `PrimaryCvApplicationPreview`, `PRIMARY_CV_MAX_PER_USER`, library-cap helpers (`isPrimaryCvLibraryCapError`, `primaryCvLibraryCapMessage`)

Client helpers for some application calls: `lib/api/applications.ts`.
