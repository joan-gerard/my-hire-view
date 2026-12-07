# MyHireView — System Architecture & Design

This document describes the architecture and design of **MyHireView**, an application that lets users create personalized recruiter landing pages: one shareable page per job application, with a tailored CV (PDF) and video pitch (YouTube).

---

## 1. Overview

**Purpose:** Candidates create one landing page per application. Each page has a unique shareable link, shows a tailored CV (PDF) and an embedded YouTube video pitch. Recruiters open the link without logging in. Candidates manage applications from an authenticated admin dashboard and can track view counts.

**High-level behavior:**

- **Public:** Anyone with a link can view an application at `/view/[publicId]/[slug]` (e.g. `/view/k7x2m9ab/acme-software-engineer`). Views are tracked (once per session). See [PUBLIC_URL_OPTION_B.md](../retrospectives/PUBLIC_URL_OPTION_B.md).
- **Authenticated:** Users sign up / sign in, then create, edit, archive, and delete applications. They get shareable URLs and see view counts.

---

## 2. Technology Stack

| Layer            | Technology                                                   |
| ---------------- | ------------------------------------------------------------ |
| **Framework**    | Next.js 16 (App Router)                                      |
| **UI**           | React 19, Tailwind CSS 4                                     |
| **Backend**      | Next.js API Routes (serverless)                              |
| **Database**     | Supabase (PostgreSQL)                                        |
| **Auth**         | Supabase Auth (email/password)                               |
| **File storage** | Cloudflare R2 (CV PDFs), Supabase Storage (profile pictures) |
| **Video**        | YouTube (embed only; URLs stored)                            |

---

## 3. High-Level Architecture

The system is a single Next.js application that uses Supabase for auth and data, and Cloudflare R2 for CV storage. All user-facing and API logic lives in the same deployment.

```mermaid
flowchart TB
  subgraph Users
    Candidate[Candidate / User]
    Recruiter[Recruiter]
  end

  subgraph MyHireView["MyHireView (Next.js)"]
    direction TB
    Middleware[Middleware<br>Session refresh & /admin guard]
    App[App Router<br>Pages & Layouts]
    API[API Routes]

    Middleware --> App
    Middleware --> API
    App --> API
  end

  subgraph External["External Services"]
    Supabase[(Supabase<br>PostgreSQL + Auth)]
    R2CV[Cloudflare R2<br>PDF storage]
    YouTube[YouTube<br>Embed]
  end

  Candidate --> App
  Candidate --> API
  Recruiter --> App

  API --> Supabase
  API --> R2CV
  App --> Supabase
  App --> YouTube
```

- **Middleware:** Runs on each request (except static assets). Refreshes Supabase session and redirects unauthenticated users from `/admin` to `/login`.
- **App Router:** Renders pages (public apply page, admin dashboard, login/signup, home).
- **API Routes:** Handle CRUD for applications, auth (login/signup/logout), upload, slug generation, and view tracking. They enforce auth where needed and talk to Supabase and Cloudflare R2 (S3 API). Rate limiting (see `lib/rate-limit.ts`) is applied per IP on write endpoints (e.g. waitlist, auth, applications, uploads) to mitigate abuse and brute force. Production uses Upstash Redis when `UPSTASH_REDIS_REST_*` is set so limits are shared across serverless instances; otherwise an in-memory fallback applies per instance.

---

## 4. Architecture Diagram — Component View

```mermaid
flowchart LR
  subgraph Frontend["Frontend (React)"]
    Public[Public: /view/publicId/slug]
    Admin[Admin: /admin, /admin/new, /admin/edit/id]
    AuthPages[Auth: /login, /signup]
  end

  subgraph API["API Routes"]
    AppsAPI["/api/applications<br>GET, POST, PUT, DELETE"]
    ProfileAPI["/api/profile<br>GET, PUT"]
    SlugAPI["/api/applications/slug<br>GET by slug"]
    ViewAPI["/api/applications/slug/view<br>POST increment"]
    ByIdAPI["/api/applications/by-id/id<br>GET by id"]
    AuthAPI["/api/auth/login<br>signup, logout"]
    UploadAPI["/api/upload<br>POST PDF"]
    SlugGenAPI["/api/slug<br>POST generate"]
  end

  subgraph Lib["Shared lib"]
    Auth[withAuth, requireAuth, getUser]
    SupabaseClients[Supabase: server, route-client, middleware]
    Utils[url, slug, youtube, clipboard]
    Types[application, database types]
  end

  subgraph Data["Data & Storage"]
    DB[(applications table)]
    ProfilesTable[(profiles table)]
    AuthUsers[(auth.users)]
    R2Store[(Cloudflare R2)]
  end

  Public --> SlugAPI
  Admin --> AppsAPI
  Admin --> ProfileAPI
  Admin --> ByIdAPI
  Admin --> UploadAPI
  Admin --> SlugGenAPI
  AuthPages --> AuthAPI
  Public --> ViewAPI

  AppsAPI --> Auth
  ByIdAPI --> Auth
  ProfileAPI --> Auth
  UploadAPI --> Lib
  AuthAPI --> SupabaseClients
  SlugGenAPI --> Lib

  Auth --> SupabaseClients
  AppsAPI --> DB
  AppsAPI --> ProfilesTable
  ByIdAPI --> DB
  ProfileAPI --> ProfilesTable
  SlugAPI --> DB
  ViewAPI --> DB
  SlugGenAPI --> DB
  UploadAPI --> R2Store
  AuthUsers --> SupabaseClients

  style Public fill:#dbeafe,stroke:#1d4ed8,stroke-width:2px
  style Admin fill:#dbeafe,stroke:#1d4ed8,stroke-width:2px
  style AuthPages fill:#dbeafe,stroke:#1d4ed8,stroke-width:2px
  style AppsAPI fill:#e9d5ff,stroke:#6b21a8,stroke-width:2px
  style SlugAPI fill:#e9d5ff,stroke:#6b21a8,stroke-width:2px
  style ViewAPI fill:#e9d5ff,stroke:#6b21a8,stroke-width:2px
  style ByIdAPI fill:#e9d5ff,stroke:#6b21a8,stroke-width:2px
  style AuthAPI fill:#e9d5ff,stroke:#6b21a8,stroke-width:2px
  style UploadAPI fill:#e9d5ff,stroke:#6b21a8,stroke-width:2px
  style SlugGenAPI fill:#e9d5ff,stroke:#6b21a8,stroke-width:2px
  style ProfileAPI fill:#e9d5ff,stroke:#6b21a8,stroke-width:2px
  style Auth fill:#fef3c7,stroke:#b45309,stroke-width:2px
  style SupabaseClients fill:#fef3c7,stroke:#b45309,stroke-width:2px
  style Utils fill:#fef3c7,stroke:#b45309,stroke-width:2px
  style Types fill:#fef3c7,stroke:#b45309,stroke-width:2px
  style DB fill:#d1fae5,stroke:#047857,stroke-width:2px
  style ProfilesTable fill:#d1fae5,stroke:#047857,stroke-width:2px
  style AuthUsers fill:#d1fae5,stroke:#047857,stroke-width:2px
  style R2Store fill:#d1fae5,stroke:#047857,stroke-width:2px
  style Frontend fill:#eff6ff,stroke:#1d4ed8,stroke-width:2px
  style API fill:#f5f3ff,stroke:#6b21a8,stroke-width:2px
  style Lib fill:#fffbeb,stroke:#b45309,stroke-width:2px
  style Data fill:#ecfdf5,stroke:#047857,stroke-width:2px
```

---

## 5. Layer Breakdown

### 5.1 Presentation (App Router)

| Route                            | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Auth |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| `/`                              | Marketing homepage (`app/(home)/`): shared `MarketingShell` (How to, Pricing, FAQs; header CTA is Login → `/login` or Dashboard → `/admin` when signed in; logo → `/`), hero, story, principles, how-it-works, in-page `#pricing` (Free/Pro/Premium, monthly/annual), FAQ, footer. Tier copy is in `components/public/pricing/constants.ts` ([PRICING_AND_MEMBERSHIP.md](../product/PRICING_AND_MEMBERSHIP.md)); checkout still E2. Signed-out Login / Get started go to `/login`. There is no separate `/pricing` route.                                                                                                                                                                                                                                                            | No   |
| `/terms`, `/privacy`, `/cookies` | Draft legal documents (`LegalDocument` + `lib/marketing/legal-copy.ts`) on a 404-family dark stage with minimal chrome (not `MarketingShell`). Themes: Terms deep green, Privacy navy, Cookies plum. `noindex` until final counsel copy.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | No   |
| `/login`, `/signup`              | Auth forms; submit to `/api/auth/*`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | No   |
| `/auth/callback`                 | Supabase email confirmation / magic link; exchanges `code` for session                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | No   |
| `/admin`                         | Dashboard: list applications, search, create/edit/archive/delete                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Yes  |
| `/admin/new`                     | Create application. One page of section cards (Your link, About you, Your résumé, Your pitch) in a single form shell; Save Draft / Publish in a fixed bottom bar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Yes  |
| `/admin/edit/[id]`               | Edit existing application. Same one-page section-card layout as create; Save Draft or Save application (and Publish on drafts) in the fixed bottom bar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Yes  |
| `/admin/profile`                 | Account settings (header nav still **Profile**): client tabs for Profile, CVs, Preferences, Billing and plan, Password — URL stays `/admin/profile`. Application summary counts belong on the dashboard (`L7-080`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Yes  |
| `/view/[publicId]/[slug]`        | Public application page: header (company, role, candidate name, location, portfolio/LinkedIn buttons), PDF viewer, YouTube embed when `status = active`. Archived, deleted, or unknown links share one empty state (“This link doesn’t have an active application”; no application content). **Drafts:** recruiters get the same empty state; the **owner** (signed in) sees a draft preview of the live UI with a Publish/Edit banner (F16-050). A compact footer (MyHireView, Terms/Privacy/Cookies, ©) is shown to all viewers — owners and recruiters alike — so the candidate preview matches the recruiter experience. Candidate name, location, and links come from the application row (snapshot from profile at create/update). `noindex` and strict referrer policy apply. | No   |

Layouts:

- **Root (`app/layout.tsx`):** Global layout, fonts, metadata.
- **Home (`app/(home)/layout.tsx`):** Serves `/` plus draft legal routes (`/terms`, `/privacy`, `/cookies`). Self-hosts Switzer (`next/font/local`) and Stack Sans Headline (`next/font/google`), plus `mhv-demo.css`. Homepage uses `MarketingShell` (soft `getUser()` so the header shows **Dashboard** → `/admin` when signed in, otherwise **Login** → `/login`); legal pages use standalone dark void compositions (`LegalDocument`). Root `app/not-found.tsx` uses `MarketingNotFound` with `mhv-404.css` only (not the full landing stylesheet).
- **Admin (`app/admin/layout.tsx`):** Calls `requireAuth()` (redirects to `/login` if not authenticated), then renders `AdminHeader` (MyHireView, Dashboard, New Application, Profile, Sign out) and `children`.

API routes under `app/api/` are documented in **[API_REFERENCE.md](API_REFERENCE.md)** (endpoint index, request/response shapes, auth, and rate limits).

### 5.2 Auth & Session

- **Provider:** Supabase Auth (email/password). Config and email templates are described in `docs/architecture/SUPABASE_AUTH_SETUP.md`.
- **Session:** Cookie-based. Supabase SSR helpers read/write cookies.
- **Clients:**
  - **Server (Server Components, server-side logic):** `lib/supabase/server.ts` — `createClient()` using `cookies()` from `next/headers`.
  - **Route handler (login/signup/logout):** `lib/supabase/route-client.ts` — `createSupabaseRouteClient({ request, response })` so the response carries `Set-Cookie` headers.
  - **Admin (server-only, privileged):** `lib/supabase/admin.ts` — `createAdminClient()` using `SUPABASE_SERVICE_ROLE_KEY`; used for RLS-bypass ops (public application resolution, view/download count RPCs) and creating the initial `profiles` row at signup when there may be no session yet. Never used from the client.
  - **Proxy / session guard:** Root `proxy.ts` is the Next.js 16+ file convention (named export `proxy`; replaces deprecated root `middleware.ts`). It calls `updateSession` in `lib/supabase/middleware.ts`, which refreshes the session and redirects unauthenticated users from `/admin` to `/login`. Do not add a root `middleware.ts` alongside `proxy.ts`.
  - **Callback:** `app/auth/callback/route.ts` — GET handler that takes `code` and `next` from query, exchanges code for session, ensures a profiles row exists (`bootstrapInitialProfile` → `createInitialProfile`, idempotent), redirects via `safeNextPath` to a safe same-origin `next` (default `/admin`; rejects `//…` and backslash open-redirect tricks).
  - **Login bootstrap:** `POST /api/auth/login` also runs `bootstrapInitialProfile` so immediate-session signups that missed the callback still get a profiles row.

### 5.3 Data (Supabase)

- **Table: `applications`**
  - `id` (UUID, PK), `slug` (unique per user), `company`, `role`, `cv_url`, `cv_type` (`primary` \| `tailored`), `primary_cv_id` (nullable FK to `primary_cvs(id)` with `ON DELETE SET NULL`), `video_url`, `created_at`, `updated_at`, `view_count`, `download_count`, `last_viewed_at`, `user_id`, `status` (`active` \| `draft` \| `archived`), `archived_at` (set when archived; cleared on restore).
  - **`primary_cvs`:** profile-owned CV library (max 5 Free/Pro via `PRIMARY_CV_MAX_PER_USER` + DB function `primary_cv_library_max_for_user`; concurrent inserts blocked by trigger `primary_cvs_library_cap` — F13-032 / migration `028`); see [CV_REUSE_AND_STORAGE.md](../retrospectives/CV_REUSE_AND_STORAGE.md).
  - **Same-user ownership (B3-042):** trigger `applications_primary_cv_same_user` ensures `primary_cv_id` belongs to the same `user_id` as the application; trigger `primary_cvs_user_id_immutable` prevents reassigning library ownership (API also checks; DB is the backstop). Composite FK was avoided so `ON DELETE SET NULL` does not clear `user_id`. Migration `027` quarantines any pre-existing cross-user rows (draft + scrubbed `cv_url`) because public pages read denormalized `cv_url`, not the FK.
  - **CV download filename:** `cv_filename` (TEXT, nullable) stores the original uploaded file name; `use_original_cv_filename` (BOOLEAN, default true in the DB) controls whether the public download uses that name or the generated `{First}-{Last}-{Slug}.pdf` (falls back to `CV-{Slug}.pdf` when names are missing). The form defaults to generated (`false`) and exposes an **Original name** switch on the Résumé download-name row.
  - **Candidate snapshot fields** (nullable): `first_name`, `last_name`, `location`, `portfolio_url`, `linkedin_url`, `email`, `phone`. These are copied from the user’s **profile** (email resolved from account or `contact_email`) when an application is created or updated, so the recruiter view always reads from the application row (no join to profile). Existing rows may have NULLs until the next edit or a backfill.
  - **`slug_segment_order`** (TEXT, not null, default `company_role`): Order of company vs role in auto-derived slugs — `company_role` or `role_company`. Existing stored `slug` values are not rewritten when this preference changes until the user resets or edits.
- **Table: `profiles`**
  - One row per user: `user_id` (PK, FK to `auth.users`), `public_id`, `first_name`, `last_name`, `location`, `portfolio_url`, `linkedin_url`, `profile_picture_url`, `contact_email`, `phone`, default-show flags (`default_show_email` / `phone` / `profile_picture` / `location` / `linkedin` / `portfolio`), `updated_at`. Created at signup (`createInitialProfile`) with names + `public_id`; other columns null/default until the user fills them. DB columns remain nullable where noted; product rules require first/last name at signup and on profile save. Contact email is editable and prefilled from the Auth account email when empty. Users edit identity, contact, defaults, and the picture on the profile page. New and Edit only choose what to show. The applications API does not expose profile directly to the public.
  - **Snapshot rule:** On POST or PUT to `/api/applications`, the server loads the current user’s profile and merges `first_name`, `last_name`, `location`, `portfolio_url`, `linkedin_url`, `email`, `phone` into the insert or update (POST falls back to profile when the body omits a field). The recruiter-facing page at `/view/[publicId]/[slug]` uses only data from the application row.
  - **Public URLs:** Each user has an opaque `profiles.public_id` (assigned at signup). Application slugs are unique per user (`UNIQUE (user_id, slug)`), not globally. Share links are `/view/{public_id}/{slug}`.
- **Indexes (applications):** `slug`, `user_id`, `created_at DESC`.
- **RLS:** Enabled on both tables. Applications: users can SELECT/INSERT/UPDATE/DELETE their own rows only (no open anon SELECT — public pages resolve via the service-role client in `resolvePublicApplication`). Profiles: users can SELECT/INSERT/UPDATE their own row only.
- **Triggers:** `updated_at` maintained on update for both tables.

Types are mirrored in `lib/types/application.ts`, `lib/types/profile.ts`, and `lib/types/database.ts`.

### 5.4 File Storage (Cloudflare R2)

- **Use case:** CV PDFs only.
- **Flow (upload on save):** The form keeps the selected PDF in memory until the user saves. On submit, the client uploads to `/api/upload` → API validates type (PDF) and size (3MB max) → `PutObject` to R2 → returned public URL is stored in `applications.cv_url`. When editing, if the user replaces the CV, the new file is uploaded on save and the previous object is deleted. When an application is deleted, its CV object is also deleted. See **docs/architecture/PDF_AND_R2.md** for full details.

Video is not stored; only YouTube URLs are stored and embedded via `YouTubeEmbed` and `lib/utils/youtube.ts`.

### 5.5 Profile pictures (Supabase Storage)

- **Use case:** One live profile picture per user (unique Storage object per upload; committed on profile Save). Applications store only `show_profile_picture`; the public view reads the live URL from `profiles` when that flag is true. See **docs/architecture/PROFILE_PICTURE.md**.

---

## 6. Key Flows

### 6.1 Authentication (login)

```mermaid
sequenceDiagram
  participant U as User
  participant L as Login Page
  participant API as /api/auth/login
  participant Supa as Supabase Auth
  participant MW as Middleware

  U->>L: Submit email + password
  L->>API: POST { email, password }
  API->>API: createSupabaseRouteClient(request, response)
  API->>Supa: signInWithPassword()
  Supa-->>API: session
  API->>API: Set session cookies on response
  API-->>L: 200 + Set-Cookie
  L->>U: Redirect to /admin
  U->>MW: Request /admin
  MW->>Supa: getUser() (refresh session from cookies)
  MW-->>U: Allow /admin
```

### 6.2 Create application

```mermaid
sequenceDiagram
  participant U as User
  participant Form as ApplicationForm
  participant SlugAPI as /api/slug
  participant AppsAPI as /api/applications
  participant UploadAPI as /api/upload
  participant Supa as Supabase
  participant R2 as Cloudflare R2

  U->>Form: Fill company, role, select PDF (held in memory), YouTube URL
  U->>Form: Submit
  Form->>UploadAPI: POST FormData (file) on submit
  UploadAPI->>R2: PutObject (PDF)
  R2-->>UploadAPI: url
  UploadAPI-->>Form: { url }
  Form->>SlugAPI: POST { company, role }
  SlugAPI->>Supa: check uniqueness, generate slug
  SlugAPI-->>Form: { slug }
  Form->>AppsAPI: POST { company, role, slug, cv_url, video_url, ... }
  AppsAPI->>AppsAPI: withAuth()
  AppsAPI->>Supa: select profile by user_id
  Supa-->>AppsAPI: profile (first_name, last_name, location, portfolio_url, linkedin_url)
  AppsAPI->>AppsAPI: merge profile snapshot into insert
  AppsAPI->>Supa: insert application (with snapshot)
  Supa-->>AppsAPI: data
  AppsAPI-->>Form: 201 { data }
  Form->>U: Redirect to /admin
```

### 6.3 Public view and view tracking

```mermaid
sequenceDiagram
  participant R as Recruiter
  participant Page as /view/[publicId]/[slug]
  participant Loader as loadPublicApplicationResponse
  participant ViewAPI as POST /api/.../view
  participant VT as ViewTracker
  participant Profiles as profiles
  participant Applications as applications

  R->>Page: Open /view/k7x2m9ab/my-company-role
  Page->>Loader: resolve public application (in-process)
  Loader->>Profiles: select by public_id (service role)
  Profiles-->>Loader: user_id, profile_picture_url
  Loader->>Applications: select by user_id + slug
  Applications-->>Loader: application row
  Loader-->>Page: PublicApplicationResponse
  Page->>Page: Render header + PDF + YouTube
  Page->>VT: Mount ViewTracker(slug)
  VT->>VT: sessionStorage already tracked?
  VT->>ViewAPI: POST (if not tracked)
  ViewAPI->>ViewAPI: per-IP + per-path rate limits; httpOnly dedupe cookie?
  alt cookie present
    ViewAPI-->>VT: 200 (no increment)
  else
    ViewAPI->>ViewAPI: get viewer via auth.getUser(); skip increment if owner
    ViewAPI->>Applications: RPC increment_application_view_count via service_role
    ViewAPI-->>VT: 200 + Set-Cookie dedupe
  end
  VT->>VT: sessionStorage set tracked
```

View count and `last_viewed_at` are only updated when the viewer is not the application owner; the applicant can open their own link without affecting the count or last-viewed time. Repeats within 24h are suppressed by an httpOnly dedupe cookie (client `sessionStorage` only avoids extra POSTs). The increment is performed by a SECURITY DEFINER function callable only by the service role (see **docs/retrospectives/VIEW_COUNT_FIX.md**).

**CV download count:** When a visitor clicks "Download CV" on the public view page, `PDFViewer` calls `POST /api/applications/[slug]/download` (client `sessionStorage` + same server httpOnly dedupe cookie). The download API increments `download_count` via the `increment_application_download_count` SECURITY DEFINER RPC (service_role only), mirroring the view-count behaviour; see **docs/retrospectives/VIEW_COUNT_FIX.md**. The downloaded file name is the generated `{First}-{Last}-{Slug}.pdf` when `use_original_cv_filename` is false (falls back to `CV-{Slug}.pdf` without names), and the original upload name when that flag is true and `cv_filename` is set. The form defaults to false and can send true when **Original name** is on.

### 6.4 Profile and snapshot into applications

- **Profile page:** User opens `/admin/profile`. Server fetches `profiles` row by `user_id` (no row yet is allowed). Client form (ProfileForm) shows first name, last name, email (prefilled from account email when unset), phone, location, portfolio URL, LinkedIn URL, with Visible/Hidden next to picture and each optional detail for new-application defaults. On save, client PUTs to `/api/profile` with the edited fields; API validates URLs (http/https) and email and upserts the profile row.
- **Profile API:** GET returns the current user’s profile row, creating one with nulls if missing. PUT accepts partial updates, merges with existing row, and upserts.
- **Candidate fields on create (POST):** The form shows the profile. Names are always sent. Location, portfolio, and LinkedIn are sent when shown and sent as null when hidden or empty. The client does not edit those strings. If a field is omitted, the API falls back to a profile snapshot.
- **Candidate fields on edit (PUT):** The form waits for the profile, then shows those live values. Show/hide for email, phone, location, portfolio, and LinkedIn starts from whether the saved application row currently has a value. The next save writes the current profile value, or null when hidden.
- **Recruiter view:** Recruiters see data from the application row only (name, location, email, phone, portfolio/LinkedIn when non-null).

---

## 7. Security Summary

- **Auth:** Supabase handles passwords and sessions; middleware protects `/admin`; API routes use `withAuth()` where needed; pages/layouts use `requireAuth()`.
- **Data:** RLS ensures users only read/modify their own applications; public share URLs are served by Next.js APIs that resolve via the service-role client (not an open anon SELECT policy).
- **Upload:** PDF-only, size limit; `POST /api/upload` requires auth and an idempotency key. Profile pictures use a separate authenticated upload to Supabase Storage.
- **Slug:** Unique per application; generation is deterministic from company/role with collision handling; no sensitive data in slug. `POST /api/slug` is currently unauthenticated (consider tightening); `POST /api/slug/validate` requires auth.

---

## 8. Project Structure (Summary)

```
my-hire-view/
├── app/
│   ├── layout.tsx              # Root layout
│   ├── (home)/                 # Marketing: `/`, `/terms`, `/privacy`, `/cookies`
│   ├── login/, signup/         # Auth pages
│   ├── auth/callback/          # Supabase OAuth/email callback
│   ├── admin/                  # Dashboard, new, edit (layout uses requireAuth)
│   ├── view/[slug]/            # Public application route (page, loading, not-found)
│   └── api/                    # All API routes (see docs/architecture/API_REFERENCE.md)
├── components/
│   ├── admin/                  # AdminDashboardEmpty, AdminDashboardError, AdminPageSkeleton / AdminDashboardSkeleton, AdminHeader, ApplicationCard, SearchBar
│   ├── auth/                   # SignOutButton
│   ├── forms/                  # ApplicationForm, ApplicationFormSinglePageLayout, ApplicationFormPreviewDialog, CandidateFieldsSection, ApplicationFormActions, ProfilePictureField, SlugOrderDropdown, CvSourceField, FileUpload, PrimaryCvLibrarySection, PrimaryCvLibraryModal, PrimaryCvUsedByPreview, TailoredCvModal, ProfileForm, YouTubeUrlInput
│   ├── pdf/                    # PDFViewer
│   ├── public/                 # ApplicationPageHeader, CvUnavailableWithRetry, faq/constants (homepage FAQ copy), how-it-works/constants (step videos), pricing/constants (homepage #pricing tiers)
│   ├── ui/                     # Button, Input, Textarea
│   ├── video/                  # YouTubeEmbed
│   └── view/                   # ApplicationViewFooter, ViewPageContent, UnavailableApplicationView, ViewTracker (public application page UI)
├── hooks/                      # useApplications (admin dashboard state + API)
├── lib/
│   ├── api/                    # applications (client: fetch, delete, archive, restore)
│   ├── auth.ts                 # getUser, requireAuth (pages)
│   ├── api/with-auth.ts        # withAuth (API routes → 401 JSON)
│   ├── supabase/               # server, route-client, middleware, client, env
│   ├── types/                  # application, profile, database
│   └── utils/                  # url, slug, slug-generate, youtube, clipboard
├── supabase/migrations/        # ordered SQL (001–025); apply all in numeric order
├── proxy.ts                    # Next.js 16+ proxy entry (session + /admin guard)
└── docs/                       # architecture/, engineering/, product/, design/, retrospectives/, …
```

---

## 9. Design Decisions (Summary)

| Decision                             | Rationale                                                                                                                                                                                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Next.js App Router                   | Single codebase for SSR, API, and client components; good fit for auth and public/private routes.                                                                                                                                                            |
| Supabase                             | Managed Postgres + Auth + RLS in one product; reduces custom backend code.                                                                                                                                                                                   |
| Slug-based public URLs               | Stable, shareable links that don’t expose internal IDs; uniqueness enforced in DB and slug API. Auto-derived slugs use `slug_segment_order` (`company_role` or `role_company`).                                                                              |
| Cloudflare R2 for PDFs               | S3-compatible object storage with no egress fees from R2; pairs well with Next.js on Vercel.                                                                                                                                                                 |
| View count in DB                     | Simple and accurate; one increment per browser path (httpOnly cookie + client `sessionStorage`), with per-IP and per-path rate limits.                                                                                                                       |
| Last viewed at in DB                 | Set to current time whenever view_count is incremented (non-owner only); null if never viewed.                                                                                                                                                               |
| Download count in DB                 | Same pattern as view count; one increment per download (per session), owner downloads not counted.                                                                                                                                                           |
| `status` + `archived_at` for archive | Soft hide via `status = archived`; `archived_at` resets when re-archiving (90-day retention clock). Hard purge deferred. See [CV_REUSE_AND_STORAGE.md](../retrospectives/CV_REUSE_AND_STORAGE.md).                                                           |
| Route client for auth APIs           | Login/signup/logout must write cookies on the response; route client is the pattern recommended by Supabase for Next.js.                                                                                                                                     |
| Profile snapshot on application      | Candidate name, location, portfolio URL, LinkedIn URL, email, and phone are stored in `profiles` and copied into each application row on create/update (email/phone respect show defaults). Recruiters read only from the application row, giving a stable snapshot and no auth dependency on the public view. |

---

For setup and auth configuration, see [README.md](../../README.md) and [SUPABASE_AUTH_SETUP.md](SUPABASE_AUTH_SETUP.md). For the full API catalog, see [API_REFERENCE.md](API_REFERENCE.md). For CI/CD pipeline architecture, see [CI_CD.md](../engineering/CI_CD.md). For code quality and refactors, see [CODE_REVIEW.md](../engineering/CODE_REVIEW.md).
