# Manual test — pre-launch end-to-end (F32-115)

Full candidate journey before public launch: marketing and waitlist, signup through dashboard, profile / CVs / pictures, create–edit–publish–archive–delete applications, search and pagination, Getting started checklist, public `/view` pages, and recruiter insights.

Work ticket: [Backlog.md](../product/Backlog.md) `F32-115`. Product copy: [USER_GUIDE.md](../engineering/USER_GUIDE.md).

**How to run:** work §§0–17 in order (happy path + in-section edges), then **§18** (remaining edges). Do not skip §18.

**Feature-specific deep dives** (DB / R2 / API extras — run if you want storage-level confirmation):

- [MANUAL_TEST_PROFILE_CREATE_ON_PUT.md](MANUAL_TEST_PROFILE_CREATE_ON_PUT.md) — signup → profiles row, picture from New/Edit
- [MANUAL_TEST_ONBOARDING_CHECKLIST.md](MANUAL_TEST_ONBOARDING_CHECKLIST.md) — Getting started prefs, skip/dismiss, no extra GETs
- [MANUAL_TEST_CREATE_AND_EDIT_APPLICATION.md](MANUAL_TEST_CREATE_AND_EDIT_APPLICATION.md) — one-page create + edit smoke (layout, About you show/hide, save)
- [MANUAL_TEST_CREATE_APP_DRAFT_AND_CV_MODE.md](MANUAL_TEST_CREATE_APP_DRAFT_AND_CV_MODE.md) — local create draft + CV radios while library loads
- [MANUAL_TEST_APPLICATION_PREVIEW_DRAFT.md](MANUAL_TEST_APPLICATION_PREVIEW_DRAFT.md) — Save & Preview → owner banner → Publish
- [MANUAL_TEST_APPLICATION_STATUS_LEGEND.md](MANUAL_TEST_APPLICATION_STATUS_LEGEND.md) — status legend modal
- [MANUAL_TEST_PRIMARY_CV_AND_STATUS.md](MANUAL_TEST_PRIMARY_CV_AND_STATUS.md) — primary library cap, tailored delete, archive timestamps

---

## Prerequisites

- [ ] `pnpm run dev` (or the target deploy) running
- [ ] Supabase + R2 + profile-picture Storage configured (uploads succeed)
- [ ] A **fresh email** for Account A (the main candidate)
- [ ] A **second email** for Account B (isolation / two-account drafts)
- [ ] A **private/incognito window** (recruiter / signed-out)
- [ ] At least two distinct PDFs (~1 page each, under **3 MB**); ideally one **multi-page** PDF
- [ ] One JPEG, one PNG, and optionally a WebP (each under **5 MB**)
- [ ] One non-PDF and one oversized PDF (> 3 MB); one oversized image (> 5 MB)
- [ ] A **fake PDF**: any file renamed to `.pdf` that is not a real PDF (e.g. a `.txt` or `.png`)
- [ ] A **fake image**: a text file renamed to `.jpg` / `.png` (wrong magic bytes)
- [ ] GIF and/or SVG (must be rejected as profile pictures)
- [ ] A valid YouTube **watch** URL, a **youtu.be** short URL, an **embed** URL, a **Shorts** URL; one invalid URL (Vimeo or plain text)
- [ ] Optional: a second browser or device for “new session” view/download counts; a second tab of the same signed-in session

**Confirm email:** If the local Supabase project has **Confirm email** ON, complete the email link (`/auth/callback`) before dashboard checks. Production will require this (`A3-015`).

---

## Recommended applications to create (Account A)

Create these as you go so later sections have the right mix. Reuse the same primary CV unless a step says otherwise. Short company/role names are fine.

| #   | Company / role (example)                    | Status by the end          | Notes                                                                                             |
| --- | ------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------- |
| 1   | Acme / Software Engineer                    | **active**, viewed         | Full: all candidate fields on, picture shown, primary CV, YouTube, segment order **company-role** |
| 2   | Globex / Product Manager                    | **active**, never viewed   | Picture **off**; location + LinkedIn on; portfolio off; primary CV; **YouTube required**          |
| 3   | Initech / Designer                          | **draft**                  | Tailored CV; segment order **company-role**; custom slug                                          |
| 4   | Umbrella / Data Analyst                     | **archived**               | Publish first, then archive; segment order **role-company**                                       |
| 5   | Soylent / QA Engineer                       | **active**                 | Same **primary CV** as #1 (reuse)                                                                 |
| 6   | MissingCvCo / Intern                        | **active**, **CV missing** | Point at a primary, then delete that primary from the library                                     |
| 7   | Café Müller / Senior Engineer               | **active**                 | Accents / unicode in company; slug must strip special chars (`cafe-muller-…`)                     |
| 8   | (very long company + role, ~200 chars each) | **draft**                  | Hits **128-char slug clamp** (no trailing hyphen)                                                 |
| 9+  | PageFill-01 …                               | whatever                   | Extra rows so the dashboard has **more than 20** applications (page size is 20)                   |

---

## 0. Route and auth guards (before you have an account)

- [ ] `/admin`, `/admin/new`, `/admin/profile`, `/admin/edit/anything` redirect to **login** when signed out
- [ ] `/login` and `/signup` load
- [ ] `/view/not-a-real-id/not-a-real-slug` shows the **unavailable** empty state (not a generic 404): “This link doesn’t have an active application”, CTA to home, compact footer
- [ ] `/view/only-one-segment` (legacy slug-only path) → unavailable empty state, not a crash / other user’s app
- [ ] `/view/{publicId}/` (missing slug) and trailing slash variants do not 500
- [ ] A nonsense path (e.g. `/this-page-does-not-exist`) shows the generic **404** (deep void stage + missing-application frame, not the landing header/footer shell) with **Take me home**
- [ ] `/how-it-works` and `/blog` are gone (404). How-it-works content lives on the homepage section only
- [ ] `/terms`, `/privacy`, and `/cookies` load draft legal pages on dark themed stages (green / navy / plum) with minimal header — not the landing footer CTA shell
- [ ] `/auth/callback` with **no** `code` → `/login` (not a 500)
- [ ] `/auth/callback?next=https://evil.com` (and `//evil.com`) still lands on a **same-origin** path (default `/admin`), never the attacker URL

---

## 1. Marketing — home (`/`)

Do this signed out (incognito is fine).

### Header

- [ ] Logo / wordmark present
- [ ] Nav includes **How to**, **Pricing**, and **FAQs** (paths `/#how`, `/#pricing`, `/#faq`); logo returns to `/` (smooth-scroll to top when already on home)
- [ ] **Login** goes to `/login` (signed out); when signed in, header shows **Dashboard** → `/admin`
- [ ] Mobile: menu opens those same links plus Login (or Dashboard when signed in); closing it returns to the page
- [ ] Header hides smoothly when scrolling down and reappears when scrolling up (stays visible while the mobile menu is open)
- [ ] Nav / logo in-page links smooth-scroll to the target section (instant if reduced motion is preferred)

### Hero and sections

- [ ] Hero copy and images render
- [ ] **Get started** goes to `/login`
- [ ] How-it-works steps show titles and videos (or a graceful empty media state)
- [ ] **Pricing** (`#pricing`): **Free / Pro / Premium** cards; **Pro** is highlighted
- [ ] Monthly / quarterly toggle (after `E4-116`; no annual): default **quarterly**; switching updates prices; quarterly savings nudge appears on monthly
- [ ] Each tier **Get started** goes to `/login` (checkout is **not** live — `E2-013`)
- [ ] FAQ items expand and collapse
- [ ] Footer: **Terms of Service** → `/terms`; **Privacy Policy** → `/privacy`; **Cookies** → `/cookies`

There is no `/pricing` route and no email-capture form on this page.

---

## 1b. Marketing — legal (`/terms`, `/privacy`, `/cookies`)

- [ ] Each page uses a dark void stage + minimal top chrome (logo, legal nav, Sign in) — not the homepage sticky header / footer CTA
- [ ] Themes differ: **Terms** deep green + lime; **Privacy** navy + sky; **Cookies** plum + pink
- [ ] Body/meta text is clearly readable on the dark panel (high contrast); stamp and accents remain visible
- [ ] Keyboard: **Skip to content** appears on Tab; focus rings visible on links; TOC jumps to sections
- [ ] Draft stamp is visible; sections and TOC are readable on mobile
- [ ] Current legal link is marked in the top nav; other legal links and **Back to home** work

---

## 2. Marketing — pricing (homepage `#pricing`)

Covered in section 1. Do not look for a standalone `/pricing` page; that route should 404.

---

## 3. Waitlist

The homepage no longer includes the waitlist form. `POST /api/waitlist` still exists for a later surface. Do not expect `#early-access` on `/`.

---

## 4. Sign up (Account A)

From `/signup` (login page “create a new account”, or type the URL).

### Validation

- [ ] First name, last name, email, password, confirm password are required
- [ ] Whitespace-only first or last name is rejected (trim, then required)
- [ ] Names with accents / hyphenated last names (e.g. `José`, `García-López`) save and appear later in Name-in-URL
- [ ] Password hint: at least **8** characters including **one special character**
- [ ] Password shorter than 8, or letters/numbers only → client error, no account
- [ ] Password of exactly 8 with a special char succeeds; a huge password (> **72** UTF-8 bytes) is rejected
- [ ] Confirm password mismatch → “Passwords do not match”
- [ ] Show/hide password toggles work on both password fields (and do not copy the other field)
- [ ] Invalid email format is rejected

### Success

- [ ] Valid signup creates the account
- [ ] If confirm-email is **ON**: notice to check email; **no** dashboard session until the callback link; after `/auth/callback`, land on `/admin`
- [ ] If confirm-email is **ON**: logging in **before** confirming fails with a generic error (not a stack trace); `/admin` still redirects to login
- [ ] If confirm-email is **ON**: a **used/expired** confirmation link → `/login?error=confirmation` (page still usable; not a 500)
- [ ] If confirm-email is **OFF**: redirect straight to `/admin`
- [ ] Signing up again with the same email does **not** reveal “already registered”; generic unable-to-create / try-signing-in copy
- [ ] Login page link from signup works both ways

---

## 5. Sign in / sign out / session

- [ ] `/login` with **wrong** password → generic **Invalid email or password** (does not say whether the email exists)
- [ ] `/login` with an email that **has no account** → the **same** generic message
- [ ] Correct credentials → `/admin`
- [ ] Email casing: sign in with a different case than signup if the provider allows it (or a clear error — no 500)
- [ ] Show/hide password on login
- [ ] Refresh `/admin` while signed in → stay signed in
- [ ] While signed in, visiting `/login` or `/signup` **redirects to `/admin`** (no login↔admin loop)
- [ ] **Sign Out** in the admin header → `/login`; `/admin` now redirects to login
- [ ] Sign in again
- [ ] From `/` (signed in): header shows **Dashboard** (links to `/admin`); no avatar / Sign Out on the marketing header — Sign Out is only in the admin header.
- [ ] After sign-out, browser Back does not serve a usable authenticated dashboard (must hit login)
- [ ] Two tabs signed in: Sign Out in tab 1; tab 2’s next `/admin` navigation or refresh sends you to login (no half-authenticated UI)

---

## 6. First-run dashboard (`/admin`)

With **zero** applications:

- [ ] Personalized greeting with first name when known (e.g. **Good afternoon, Joan**) above title **Applications**
- [ ] Lime **+** create button in the header row (tooltip / aria-label: Create new application)
- [ ] Scrolling the list does **not** move the greeting, **Applications** title, legend button (when shown), or **+** create button — they stay put under the admin header from the first pixel of scroll
- [ ] Day labels stick under that toolbar until the next day label reaches them (same stack behavior as before)
- [ ] Empty state: “Create your first application”, short explanation, **New application** link
- [ ] **Search bar is hidden**
- [ ] **What do these icons mean?** is hidden
- [ ] Admin header: logo on the left, **Dashboard** (active), **New Application**, and **Profile** in the center, **Sign Out** on the right. No account email.
- [ ] Active nav underline follows Dashboard / New Application / Profile
- [ ] Right rail: **Summary** counts (All / Live / Draft / Archived), then **Getting started** checklist (unless dismissed)
- [ ] On small screens, Summary + Getting started appear below the empty state / list

---

## 7. Dashboard summary + Getting started checklist

On `/admin` only (right rail under Search / list). Not on profile / new / edit.

- [ ] **Summary** shows All, Live, Draft, Archived; counts update after publish / archive / restore / delete
- [ ] **Summary** and **Getting started** collapse/expand from their headers; choice survives refresh
- [ ] Summary above Getting started; Getting started header is title + **N/6** or **Done** pill only
- [ ] Six steps: **Create your profile**, **Add location or a link**, **Add a profile photo**, **Upload a primary CV**, **Create your first application draft**, **Publish & share**
- [ ] Each incomplete step has **Skip**; **Skip all** is in the footer
- [ ] Step links go to the right page (profile vs new application)
- [ ] Completing a step (save profile, upload photo/CV, create app, publish) ticks it when you are on `/admin` (or after navigating back)
- [ ] Completing a previously skipped step shows **completed**, not Skipped
- [ ] After skip/complete of all six: progress **All set**; footer **Dismiss** (not Skip all)
- [ ] **Dismiss** hides Getting started only; Summary remains; survives refresh
- [ ] A completed step **stays checked** if you later remove the data (e.g. delete the only published app — Publish & share stays done for this browser + account)
- [ ] **Skip all** then complete one step via real data: that step shows completed; others stay skipped
- [ ] Completing via **LinkedIn only** (no location) ticks “Add location or a link”
- [ ] Photo uploaded from `/admin/new` ticks the photo step when you return to `/admin`
- [ ] After **Dismiss**, saving profile/CV/apps does not bring Getting started back
- [ ] Account B (or a new public id) does not inherit Account A’s completed/skipped/dismissed prefs

Optional reset: clear `localStorage` key `myhireview:onboarding-checklist`.

---

## 8. Account settings (`/admin/profile`)

Header nav still says **Profile**. Page title is **Account settings** with tabs: Profile · CVs · Preferences · Billing and plan · Password. URL stays `/admin/profile` (tabs are client state). Application status tallies live on the dashboard Summary rail; **Billing and plan** still shows total application and primary-CV usage vs draft Free caps.

### Tabs chrome

- [ ] Title reads **Account settings** (not only “Profile”)
- [ ] Five tabs are keyboard-navigable (arrow keys move selection; URL stays `/admin/profile`)
- [ ] Default tab is **Profile**
- [ ] **CVs** / **Preferences** / **Billing and plan** / **Password** switch content without a route change
- [ ] **Billing and plan** and **Password** tabs show a tool icon (preview only — not wired yet); Profile / CVs / Preferences do not

### Account (Profile tab)

- [ ] Email matches signup
- [ ] **Member since** is a sensible date
- [ ] **Public id** is an opaque id (not your name); help text + example `/view/{publicId}/…` path

### Profile details (Profile tab)

- [ ] First and last name prefilled from signup
- [ ] First name and last name labels show a required `*`; Save disabled until something changes; disabled reason if names are empty (“First name and last name are required”) or “No changes to save”
- [ ] Clearing a name to spaces-only cannot save
- [ ] Names at **100** chars save; the field does not accept more (or API rejects)
- [ ] Location at **200** chars; over-long location rejected
- [ ] Save location, portfolio URL, LinkedIn URL
- [ ] Portfolio field: paste a LinkedIn URL → soft warning; LinkedIn field: paste a non-LinkedIn URL → soft warning; both still save
- [ ] `http://` and `https://` URLs accepted; `javascript:`, `ftp://`, and bare `not-a-url` rejected
- [ ] Leading/trailing spaces on URLs are trimmed, not stored as-is
- [ ] Changing name updates the account name used in Name-in-URL suggestions
- [ ] Empty location / URLs are allowed (stored as empty/null)
- [ ] **Visible** / **Hidden** sits under Email, Phone, Location, LinkedIn, and Portfolio (and under the picture in the header); no separate “Shown by default” section
- [ ] Toggle is disabled (reads Hidden) until that field has a value / picture; after filling, toggle works and Save persists the default for new applications
- [ ] Completing **only LinkedIn** (no location, no portfolio) still satisfies the checklist “location or a link” step; same for portfolio-only or location-only
- [ ] Success / saving labels: **Uploading…** then **Saving…** when a picture is included

### Profile picture (Profile tab — identity header only)

- [ ] Avatar preview, Change picture / Remove picture (or Choose picture), Visible/Hidden default, and help copy live in the identity header — not a second picture block lower on the page
- [ ] Choose JPEG → preview → Save → thumbnail persists after refresh
- [ ] Replace with PNG (and WebP if you have one) → new image shows (cache-bust, not a stale JPEG)
- [ ] **Remove** picture → Save → initials/placeholder in the header; applications that **show** the picture no longer display an avatar on `/view`
- [ ] Reject GIF, SVG, BMP, non-image, and files **> 5 MB**
- [ ] A `.jpg` that is **not** a real image (wrong magic bytes) is rejected
- [ ] Cancel / don’t save a pending file → original picture unchanged
- [ ] Choosing a new file then **Remove** before Save does not upload
- [ ] Rapid double-Save does not leave two avatars / a broken URL

### Primary CV library (CVs tab)

- [ ] While **Loading…**, **Upload library résumé** is disabled
- [ ] Empty library copy when none exist
- [ ] Upload PDF → listed with filename; **View** opens the PDF
- [ ] PDF whose filename has **spaces** or unicode still Views/downloads
- [ ] Reject non-PDF, files **> 3 MB**, and a renamed fake `.pdf` (not real `%PDF` bytes)
- [ ] Upload until **5** succeed; sixth is blocked (disabled and/or limit error)
- [ ] Delete an **unused** primary → confirm asks if you are sure; **Cancel** keeps it; **Delete** removes it
- [ ] Attach a primary to 1+ applications, then Delete → confirm with **exact count** and company — role preview (and “and N more” if > 10); **Cancel** keeps it
- [ ] Confirm delete (**I Understand — Delete** when referenced) → CV gone; amber **still referenced / CV missing** warning if apps used it
- [ ] Warning **survives** the list refresh; if the refresh fails, the warning is still shown
- [ ] While an upload is in progress, Delete is disabled (and the reverse)
- [ ] After deleting one, a new upload is allowed again (still max 5)
- [ ] Two apps sharing one primary: delete that primary → **both** cards show CV missing; other primaries unchanged

### Preferences tab

- [ ] **About you on applications** → **Collapse About you after your first live application** (default on); toggle saves without visiting Profile, including when Profile has every contact channel Hidden
- [ ] **Status indicators** offers colorful dots vs high-contrast icons with live previews
- [ ] Choice persists across refresh and updates dashboard / legend

### Billing and plan tab

- [ ] **Current plan** shows Free + usage (applications / primary CVs vs draft Free caps)
- [ ] Plan cards for Free / Pro / Premium with monthly ↔ annual toggle
- [ ] Paid **Upgrade** controls are disabled (“coming soon”); Free shows Current plan
- [ ] Draft pricing note is visible

### Password tab

- [ ] Current / new / confirm fields render
- [ ] **Update password** is disabled; tip explains not available yet

---

## 9. Create application (`/admin/new`)

### Page chrome

- [ ] Page title **New application** and its description sit above the sections, no wider than `2xl`. Sections **Your link**, **About you**, **Your résumé**, and **Your pitch** are headings, each above its own card. Each entry has its title on the left and the control on the right; a description sits under the title when there is one. On a narrow screen the title sits above the control. **Your link** defaults to Company, Role, Your application link, and **Customize link** (order/ending hidden until expanded). Your application link is a full-width tinted result under Company/Role. **Cancel** and **Save Draft** stay fixed at the bottom while scrolling. Save is greyed out until the application can be saved, and a line above the buttons names what is still missing (each item scrolls to its field). **Publish** is always visible on create (disabled with a **To publish, add…** line until ready); **Preview** appears when the full set is ready. Intro covers draft vs publish; asterisks mark save-required fields only. There is no chapter checklist. `/admin/wizard` and `/demo/application-form` are gone
- [ ] If location, links, and picture are still empty: nudge to complete profile; arrow goes to Profile
- [ ] After profile has location/link/picture, nudge is gone
- [ ] Form skeleton/pulse while profile loads; then the form

### About you (create)

- [ ] No live apps yet: About you fully expanded. After ≥1 live app (collapse preference on): one-line summary (e.g. Showing photo, name, portfolio) + **Edit**; **Hide details** after expand. Preference off → always expanded
- [ ] Under **About you** when expanded: short note to choose what this page shows from your profile; **Edit profile** / **Hide details** on the right
- [ ] Order: **First name**, **Last name**, **Picture**, then Location / LinkedIn / Portfolio
- [ ] **First name** and **Last name** are read-only; always included when present; there is no show switch for the name; empty says add on Profile; name fields have a slightly stronger fill than show/hide fields
- [ ] **Your link:** Company and Role show a grey status dot before the label until valid, then green. When **Customize link** is open, Link ending does the same and **How the link reads** always shows a green status dot
- [ ] **About you** text fields are read-only: green “From your profile” when a value exists; grey when empty; no yellow write-through tip
- [ ] **Picture** shows green when a profile photo exists, grey when not; toggling show/hide does not turn it yellow
- [ ] **Résumé:** green once a library or role-specific résumé is chosen; grey until then
- [ ] **Pitch:** YouTube is grey until a valid URL is entered, then green
- [ ] With no picture: **Add a picture on your profile** links to Profile. There are no Show / Hide cards
- [ ] With a picture: thumbnail always visible; a right-aligned switch under it turns show on/off; off lowers the thumbnail opacity
- [ ] Without a picture: initials (or avatar icon) show, plus a link to Profile; no show switch
- [ ] Switch off: no avatar on `/view` even if the account still has a picture
- [ ] Email, Phone, Location, **LinkedIn**, and **Portfolio** are read-only (LinkedIn before Portfolio). When non-empty, a **Visible** / **Hidden** switch sits under the value (same as Picture; Hidden is neutral grey, not pink); empty fields link to Profile
- [ ] There is no typing into About you location/link fields on this form (read-only)
- [ ] Soft URL warnings for portfolio/LinkedIn are not shown on About you (those fields are not editable here)
- [ ] There is no collapsible **Info shown to recruiters** block and no `(N/5)` count on create
- [ ] Set location, portfolio, or LinkedIn to **Hidden** → it will not appear on `/view` (verify later)
- [ ] Saving the application does **not** update the profile; it only snapshots shown fields onto the application
- [ ] Adding a picture on Profile ticks the checklist **photo** step. New Application only links there for the picture

### About you (edit)

- [ ] With ≥1 live app: starts collapsed on a summary line with **Edit**; draft-only stays expanded
- [ ] The form waits until the profile request finishes, then shows profile name, location, and links as read-only values when expanded (same as create), plus **Edit profile**
- [ ] A field the saved application left empty starts **Hidden** even when the profile now has a value. The next save includes that value only if you set it to **Visible**
- [ ] **Profile picture:** **Visible** / **Hidden** switch under the preview when a picture exists; Hidden dims the thumbnail
- [ ] With no picture, the row links to Profile. There is no Add / Manage picture control
- [ ] Names are read-only. Saving does not update the profile; it only snapshots shown fields onto the application

### Résumé (create)

- [ ] **Your résumé** has one **File** row: **Use library résumé** / **Upload one for this role**. Filenames truncate with ellipsis + **Preview**. **Manage library** opens the **Résumé library** modal (bordered rows, radio + usage count + ⋯ View/Delete, upload). Role upload uses **Choose a PDF** / **Manage**
- [ ] Selecting a radio in the library modal sets that primary on the form; **Upload one for this role** does not auto-open a dialog — tailored **Choose a PDF** / **Manage** opens its own modal
- [ ] Once a file is chosen, a bottom **Recruiters download it as** row names the generated `{First}-{Last}-{Slug}.pdf` (muted `First` / `Last` / `Company-Role` placeholders until real values exist; a first name alone still shows `Last`); **Original name** switches to the PDF filename
- [ ] There is no separate **Download name for recruiters** heading block on create or edit

### Create Role, preview, and edit notes

- [ ] Default **Your link** shows Company, Role, **Your application link**, and **Customize link**. Expanding Customize reveals **How the link reads** and **Link ending**. **How the link reads** is a custom dropdown (not the browser menu): **Company + Role** is selected, and **Role + Company** is the other choice. An info icon beside the title opens a dialog: choose whether the company or the role comes first. The sentence is not shown under the title. The dialog has a close icon on the right of **How the link reads**, and no Close button. There is no **Order in the link** label, no examples, and no Public id preview
- [ ] **Link ending** (when Customize is open) is its own row. An info icon beside the title opens a dialog: pre-filled for you, edit it if you like, and each ending must be unique. The sentence is not under the title. The dialog closes from an icon on the right of **Link ending**, and has no Close button. **Use the suggested link** appears after the ending is edited, and hides again if the ending matches the suggestion. Link problems stay on this row when open; they do not auto-expand Customize
- [ ] **Your application link** is a full-width tinted row under Company/Role, with **Customize link** beneath the field. The title and a note sit above a read-only field with the not-allowed cursor. From `sm` up it shows the full URL, wrapped so the ending is visible. On create/draft, a broken-link icon replaces Copy once the URL looks ready (**Publish before sharing this link** or **Finish required fields before publishing and sharing**); on a live edit, Copy works when ready
- [ ] With company and role filled, the result field end control shows a spinner while checking and a danger icon when invalid/taken. An invalid, already used, or failed check does not expand Customize by itself; **Checking...** / error copy appear on the ending row when Customize is open. A ready link shows the ending in the path
- [ ] Edit with a custom ending or Role+Company order opens Customize by default
- [ ] On edit, the page matches create’s one-page sections (**Your link**, **About you**, **Your résumé**, **Your pitch**) with title **Edit application** (no Review summary band)
- [ ] On create and draft edit, when the full set is ready, **Preview** opens a dialog with the recruiter page (name and links only when included, profile picture only when shown, résumé including a not-yet-uploaded tailored file, Watch Video Pitch). Preview is look-only (no Publish in the dialog). Footer **Publish** goes live without requiring the dialog. Close, Escape, and the backdrop return to the form without publishing. Preview does not leave the form, save, publish, or count a view

### Company, role, slug, URL segment order

- [ ] Company and role required; Save blocked until valid
- [ ] Whitespace-only company or role cannot save (trim)
- [ ] Special characters (`Acme & Co.`, `Café`, punctuation) produce a lowercase hyphenated slug with extras stripped
- [ ] Auto slug from company + role as you type (live checking); typing faster than the debounce only checks the **final** value
- [ ] Clearing company or role hides the availability indicator (does not leave a stale green tick)
- [ ] **URL segment order: Company then role** → slug is `company-role` style (e.g. `acme-software-engineer`)
- [ ] **Role then company** → slug is `role-company` style (e.g. `software-engineer-acme`)
- [ ] Very long company+role: slug is clamped to **128** chars (no trailing hyphen)
- [ ] Manual slug edit: uppercase, spaces, and trailing hyphens fail **immediately** (no network)
- [ ] Duplicate slug vs another of **your** apps → unavailable (slugs are unique **per user**, not globally — Account B may reuse the same slug)
- [ ] **Reset to suggested** restores the auto slug from current company, role, and segment order
- [ ] After a manual slug, changing segment order or Reset exits manual mode and re-derives
- [ ] Editing an app with an old name-based or custom slug does **not** rewrite the stored slug until Reset or a manual edit
- [ ] **Share link preview** shows `/view/{publicId}/{slug}` and explains Public id
- [ ] Invalid slug characters / empty slug cannot save
- [ ] Save while the slug row still says **checking** is blocked (“wait until the slug has finished updating”)
- [ ] Save while slug is **unavailable** is blocked; no row is created

### CV (shared rules; create uses the résumé cards above)

- [ ] While library is loading (create only), primary / tailored choices are **disabled**
- [ ] If the library request is slow/blocked, choices unlock within ~**12s** so a tailored CV can still be chosen
- [ ] With résumés in the library: create defaults to a library card; edit defaults to **Use a library résumé** with a dropdown
- [ ] **Manage library** opens the same library as Profile; upload/delete there updates the list
- [ ] Uploading the first primary from the modal can switch create to primary (if you had not already chosen tailored)
- [ ] If you already chose **tailored** before adding a primary, mode stays tailored
- [ ] Close the library modal while Loading…, reopen and upload → selection still sticks (late response from the closed modal must not wipe it)
- [ ] Delete the **selected** primary in the modal → selection moves to another primary, or switches to tailored if none remain
- [ ] Tailored PDF: ≤ 3 MB; fake `.pdf` rejected; file itself is **not** restored after refresh — re-choose if you leave
- [ ] Cannot save create with neither a primary selected nor a tailored file
- [ ] Empty library: primary disabled until you upload via Manage library; tailored still works
- [ ] Restore a browser draft whose primary was **deleted** meanwhile: stale id is not saveable; falls back to another primary or tailored
- [ ] Failed Save then retry **the same** tailored file does not upload a second R2 object (idempotency); changing the file does
- [ ] After save, `/view` Download uses the generated `{First}-{Last}-{Slug}.pdf`. An older application keeps its previous download name until the next edit save

### YouTube

- [ ] Valid URL shows full-width playable preview (click play) + title after check; tip turns green
- [ ] Line under the field: unlisted videos work; private / non-embeddable → error (Save blocked while URL remains)
- [ ] **Reuse a video from an earlier application** lists prior apps with videos and fills the URL
- [ ] Valid `youtube.com/watch?v=…` accepted (extra query params like `&t=30` still work)
- [ ] Valid `youtu.be/…` accepted
- [ ] Valid `youtube.com/embed/…` accepted
- [ ] Valid Shorts URL accepted
- [ ] Invalid URL (Vimeo, example.com, garbage) → “Please enter a valid YouTube URL”; Save blocked
- [ ] Non-YouTube host that only embeds `youtube.com/watch` in the path/query is rejected (not treated as a pitch)
- [ ] Empty video is allowed on **draft** save (F40); **Publish** (and saving a live app) still requires YouTube. The create blocked-reason line does not require **YouTube intro** for draft save

### Local browser draft (create only)

- [ ] Fill fields → refresh → values restore (about **7 days** max; scoped to this signed-in user)
- [ ] Personal-only edits (e.g. location) also restore
- [ ] Tailored **file** is not restored; re-select the PDF
- [ ] Dashboard / Profile / Cancel / Edit profile / Back with progress → confirm “Leaving this page will discard unsaved changes…”; without progress, those exits do not confirm. Incomplete company/role → hint to add them; ready draft → in-dialog **Save Draft** then continues to the intended page
- [ ] **No, stay** keeps the form; **Yes, I'm sure** leaves and **clears** the draft — next New Application is empty
- [ ] After confirming leave, Back does **not** return to a filled `/admin/new`
- [ ] Untouched form (prefills only) does **not** prompt on leave
- [ ] Clearing fields back to empty: leave no longer prompts; typing again re-arms the prompt
- [ ] Manual slug edits **are** protected by the leave dialog; auto slug updates from typing company/role alone are **not**
- [ ] Opening `/admin/new` as the first history entry, then confirming Back, still leaves create (falls back to dashboard if needed)
- [ ] Leave a fully empty new form idle: no stale draft on a later visit
- [ ] Successful **Save Draft** clears the browser draft; a **failed** save keeps it
- [ ] Account B on the same browser does **not** see Account A’s create draft

### Save Draft

- [ ] Submit label is **Save Draft**; **Publish** appears only when the full publish set is ready and goes to the live share page
- [ ] Double-click submit does not create two rows
- [ ] Save with the network offline (DevTools) shows an error; **no** application row; browser draft **kept**
- [ ] Session expired mid-form (optional: delete cookies then Save): 401 surfaces in the form/alert; no half-created app; tailored file is not “lost” into an orphan row
- [ ] Success → `/admin/edit/[id]` for the new draft (not the owner preview). Fallback is `/admin` if the create response has no id
- [ ] Two `/admin/new` tabs: save in tab 1; tab 2 save with a **different** slug creates a second draft (or a clear collision error — not a 500 / silent overwrite)
- [ ] Opening the draft’s share link as owner still shows the amber **Draft preview** banner (Edit / Publish / Dashboard); same URL in incognito → **unavailable**
- [ ] Owner draft preview does **not** increment Views

Create applications **#1–#8** (and extras for pagination) using the matrix above. Publish #1, #2, #5, #7 now or in §12; leave #3 and #8 as drafts; publish then archive #4; use #6 for CV missing.

---

## 10. Dashboard with applications

### Chrome

- [ ] Search bar **visible**
- [ ] **What do these icons mean?** **visible**
- [ ] Cards show **company - role**
- [ ] List dims slightly while a search/refetch is in flight (`opacity`)
- [ ] Newest applications appear first
- [ ] Day labels stick under the admin header while that day's cards are on screen, then yield to the next day. A hovered card still slides under the label; its icon tooltip stays visible above the label

### Status legend

- [ ] Button opens modal **Status icons & draft actions**
- [ ] Lists Draft (incomplete), Draft (complete), Active (not viewed yet), Active (viewed), Archived, CV missing, Picture missing — icons match cards
- [ ] Explains **Publish**, **Preview**, **Publish to share**
- [ ] Close via Close, Escape, or backdrop; focus returns; heading focused on open
- [ ] Body scroll locked while open
- [ ] Hover/focus titles on card status icons match the legend

### Card actions by status

- [ ] On desktop, the action row shows on hover and hides again after a click once the pointer leaves the card. Tabbing to an action still shows the row.

**Draft**

- [ ] Amber clock icon
- [ ] Incomplete draft (missing résumé / YouTube / names): orange **Draft (incomplete)** status marker; **no** Publish button (edit via ⋯ or opening the card’s edit action)
- [ ] Complete draft: labeled **Publish** button on the card
- [ ] Share control shows a broken-link icon (not Copy); tooltip explains publish-before-share or finish-required-fields
- [ ] External-link icon tooltip is **Preview**; opens the share URL with the banner
- [ ] **More options** (⋯) tooltip; incomplete: Edit, Delete (no Publish); complete: Edit, Publish, Delete — **no Archive**

**Active, 0 views**

- [ ] Green clock
- [ ] Copy-link icon works; tooltip / `aria-label` shows **Copied!** briefly
- [ ] Copied URL is `…/view/{publicId}/{slug}`
- [ ] If `public_id` were missing, Copy / View icons stay **disabled** with tooltips — no `/view//slug`
- [ ] View-application icon opens a new tab (live page, no draft banner)
- [ ] **More options**: Edit, Archive, Delete

**Active, viewed**

- [ ] Green check after a non-owner view (§14)
- [ ] Copy link / View application icons still work

**Archived**

- [ ] Grey archive icon
- [ ] Copy-link icon disabled (tooltip: restore / link unavailable)
- [ ] View/Preview disabled or empty-state for everyone including owner (no draft banner)
- [ ] **More options**: Edit, **Restore**, Delete — no Archive / no Publish

**CV missing**

- [ ] **CV missing** badge on the card
- [ ] Other actions still work; Edit can fix the CV

### View Insights

- [ ] Insights icon opens a modal per card
- [ ] Opening insights on **two cards** at once works independently
- [ ] **Views**, **CV downloads**, **Created** (date), **Last viewed** (date/time or —)
- [ ] Owner opening their own live page does **not** bump Views or Last viewed
- [ ] Recruiter view (incognito) increments Views by **1 per browser session**; refresh in the same session does not add another
- [ ] Recruiter **Download CV** increments CV downloads once per session; owner download does not
- [ ] Last viewed updates after a recruiter view
- [ ] Collapse hides the row without breaking the card
- [ ] Insights on a **draft** stay 0 until publish + a non-owner view

### 3-dot menu

- [ ] Opens / closes; click outside closes
- [ ] **Delete** → browser confirm; Cancel keeps the app; Confirm removes the card
- [ ] After delete, old share URL shows the **same** unavailable empty state as archive

### Search

- [ ] Field sits at the top of the right rail, above Summary (below the list on small screens)
- [ ] Placeholder: company, role, or slug
- [ ] Debounced (~300 ms); typing does not thrash
- [ ] Match by **company**, **role**, and **slug** (case-insensitive)
- [ ] Apostrophes in names still match; stray quotes / `*` do not break the query (reserved chars are stripped; empty-after-strip does not 500)
- [ ] Unicode company names (Café) are searchable
- [ ] Search that matches **only archived or only drafts** still lists those cards
- [ ] No matches → “No applications match that search” + **Clear search**; legend and search **stay visible**
- [ ] Clear search restores the full list **without** flashing the first-run empty state
- [ ] Search resets to page 1
- [ ] After opening/closing the legend, search still works
- [ ] Deleting the only match while a search is active shows the no-match empty state (not the first-run CTA)

### Pagination (need **> 20** applications)

- [ ] “Showing X–Y of Z”; **Page N of M**
- [ ] **Next** / **Previous**; disabled on first/last and while fetching
- [ ] Page 2 shows the next slice; items do not duplicate page 1
- [ ] Changing search from a later page jumps to page 1
- [ ] Create / delete / archive on a page updates the list without a full site reload
- [ ] Deleting the **last item on the last page** lands on a valid previous page (not an empty page with Next/Prev broken)
- [ ] Deleting the **last remaining application** in the account: search + legend hide; first-run empty CTA returns

---

## 11. Edit application (`/admin/edit/[id]`)

- [ ] From 3-dot **Edit**
- [ ] One-page edit layout matches create (sections + `2xl` width); title **Edit application**; no wizard Continue / step rail / split bands
- [ ] Form shows **live profile** name/location/links; a previously hidden field starts **Hidden**; saving writes profile then snapshots shown fields
- [ ] Changing Profile alone does **not** change a saved application’s public text until you edit and save here
- [ ] Changing the profile picture **does** show on `/view` if this app has show-picture on (no need to re-save the app)
- [ ] Submit label **Save Draft** (draft) or **Save application** (active); Save disabled with **No changes to save.** until something changes; successful save stays on edit (not dashboard); draft with full set shows **Publish** → live share page
- [ ] Save a **draft** → stays draft (not auto-published)
- [ ] Save an **active** app → stays active
- [ ] Company/role change does **not** rewrite a saved slug until Reset / suggested or a manual ending edit
- [ ] **Reset to suggested** / Use suggested after a custom ending
- [ ] Switch primary A → primary B → public PDF changes; library still has both
- [ ] Switch primary → tailored (upload) → save → tailored PDF on `/view`; old primary remains in library
- [ ] Switch tailored → primary → confirm that the tailored file will be deleted → after save, tailored R2 object is gone; public view uses the primary
- [ ] **Cancel** that confirm → stays on tailored; tailored file still there after save
- [ ] Toggle show/hide on location/links and picture; `/view` matches after save
- [ ] Missing picture links to Profile (no upload modal on the edit form)
- [ ] Invalid / foreign / Account B’s edit id → redirected to dashboard (no crash, no leak)
- [ ] **Check again** on a missing CV shows **Checking…**, then either the warning clears or **Checked just now. The file is still not in storage.** A failed check says to try again. No full-page spinner
- [ ] No leave-confirm browser draft on edit (create-only feature)
- [ ] Edit radios stay **usable** while the primary library loads (saved source is not overwritten)
- [ ] Save stays unavailable until a usable CV is confirmed (library still loading does not unlock a missing primary)
- [ ] Edit has **no** Review summary band (same one-page sections as create). Footer **Preview** (when ready) is look-only and does not save; missing required items are scroll-to-field links / **To publish, add…**, not Required chips
- [ ] Two tabs editing the **same** app: last save wins; no 500; reload shows one consistent row

---

## 12. Publish, archive, restore

- [ ] Publish from **draft banner** → banner gone; page is the live public view; dashboard card becomes active; Copy Link enabled
- [ ] Publish from **card button** and from **3-dot** both work (only when the draft is complete)
- [ ] Incomplete draft card shows orange status (not gold) and no Publish button; complete draft shows gold + Publish
- [ ] Publishing twice (button mash / two tabs) does not error; stays active once
- [ ] Archive only for **active** apps → public URL unavailable for everyone (including owner)
- [ ] Restore → live again with the **same slug, CV, video**, and **insights counts preserved**
- [ ] Re-archive resets the archive clock (new `archived_at` if you check the DB)
- [ ] Cannot archive a draft (menu shows Publish, not Archive)
- [ ] Cannot publish an already-active or archived app from the card (no Publish)
- [ ] Delete a tailored-CV app → tailored file removed from storage; primaries untouched
- [ ] Delete a primary-CV app → primary **stays** in the library and on other apps
- [ ] Confirm dialogs: Cancel does not mutate; Confirm does
- [ ] Edit an **archived** app, save, stay archived (save does not silently restore or publish)
- [ ] After delete, dashboard list updates immediately (no ghost card)

---

## 13. Public view (`/view/{publicId}/{slug}`) — recruiter

Use incognito / signed-out (and owner, where noted).

### Live active application (full — app #1)

- [ ] MyHireView wordmark → home
- [ ] Company and role
- [ ] Candidate name, location, LinkedIn and Portfolio buttons only for **included** fields (LinkedIn before Portfolio when both show)
- [ ] Profile picture when show-picture is on
- [ ] **Watch Video Pitch** opens the YouTube modal; video plays; close via X, backdrop, and **Escape**
- [ ] Opening/closing the video modal does **not** increment Views
- [ ] PDF viewer loads all pages (multi-page PDF if you have one)
- [ ] **View CV** / open-in-tab works
- [ ] **Download CV** downloads; filename is original **or** `{First}-{Last}-{Slug}.pdf` per the toggle
- [ ] Download failure (block the PDF URL once) does not crash the page
- [ ] Compact footer: MyHireView, Terms, Privacy, Cookies, © — present for owners and recruiters
- [ ] Page is `noindex` / does not invite indexing (optional: view source / head)

### Variants

- [ ] Picture off / no picture → no avatar; layout still balanced
- [ ] All candidate toggles off → header still shows company/role; no name/location/links
- [ ] Segment order company-role / role-company → URL shape matches; page still resolves; old name-based slugs still open until changed
- [ ] Custom slug resolves; a typo slug → unavailable empty state (not another user’s app)
- [ ] Wrong **publicId** with a valid-looking slug → unavailable (no leak of another account)
- [ ] Extra query string or hash on the share URL still resolves (`?utm=…`, `#section`)
- [ ] Slug is **case-sensitive** as stored (wrong case → unavailable, not a silent remap) — confirm actual behaviour
- [ ] Primary vs tailored PDF is the file you attached to **that** app
- [ ] CV missing / deleted object → “CV is not available” + **Try again**; retry does not crash
- [ ] Unavailable empty state: home CTA **See how candidates stand out**; dark compact footer
- [ ] Owner signed in on the public URL, then **Sign Out** in another tab and refresh the view tab → live apps still show (public); drafts become unavailable

### Owner vs recruiter

- [ ] Owner, **draft**: banner + full content; recruiter: unavailable
- [ ] Owner, **active**: same content as recruiter, **no** banner
- [ ] Owner, **archived**: unavailable (no banner)
- [ ] Draft banner **Edit** → edit form; **Dashboard** → `/admin`; **Publish** as in §12

---

## 14. Recruiter insights (end-to-end)

On a published app with 0 views:

1. Owner opens View Application → insights stay **0** / Last viewed **—**
2. Incognito opens the link → Views **1**, Last viewed set
3. Refresh incognito → still **1**
4. New private session (or another browser) → Views **2**
5. Incognito Download CV → CV downloads **1**; owner download does not add
6. Same incognito session Download again → still **1**
7. **Account B signed in** opens Account A’s published URL → counts as a recruiter view (B is not the owner)
8. Close incognito and reopen **immediately** (new sessionStorage, cookie may still apply ~24h) — count must **not** jump twice from cookie+storage disagreement; note what you see

- [ ] Steps 1–7 pass
- [ ] Step 8 noted (cookie vs sessionStorage); file a ticket only if counts go wild
- [ ] Counts on the card match after a dashboard refresh
- [ ] View/download on **draft / archived / deleted** URLs do not increment (404/unavailable; insights unchanged)

---

## 15. Cross-account isolation (Account B)

- [ ] Sign up / sign in as B (same browser after A signs out, or another profile)
- [ ] B’s dashboard does not list A’s applications
- [ ] B can reuse a slug A already used (per-user uniqueness)
- [ ] B cannot open `/admin/edit/{A's application id}` (404 / redirect to B’s dashboard)
- [ ] B cannot copy-link or guess A’s **publicId** from B’s own profile
- [ ] B’s public URLs use **B’s** public id
- [ ] Opening A’s share link while signed in as B shows A’s **public** content only (no draft banner, no edit)
- [ ] B’s onboarding checklist starts fresh
- [ ] B’s create-form draft does not restore A’s fields
- [ ] A’s primary CVs / picture are not in B’s library
- [ ] B uploading a primary does not appear in A’s library after switching back

---

## 16. Navigation, loading, and errors

- [ ] Admin pages show loading skeletons (dashboard, new, edit) on slow networks (optional throttle)
- [ ] Dashboard fetch error shows the dashboard error state (optional: block `/api/applications` once)
- [ ] Logo in admin header does not navigate away unexpectedly
- [ ] Deep-link `/admin/new` and `/admin/profile` while signed in works
- [ ] After login, landing on `/admin` (not a blank page)
- [ ] Public view loading state (`app/view/.../loading`) appears on a slow load (optional)
- [ ] `/` and `/#pricing` (direct load) still render the homepage; `#pricing` scrolls to the tier cards
- [ ] Browser Back/Forward between `/` and `/login` does not duplicate headers or leave a stuck mobile menu
- [ ] Confirm dialogs (leave create, delete primary, switch CV): **Escape** and backdrop/cancel are equivalent; they do not submit the parent form

---

## 17. Responsive smoke

Repeat a short path (dashboard cards, create form, public view, marketing header) at:

- [ ] Desktop (≥ 1024)
- [ ] Tablet (~ 768)
- [ ] Mobile (~ 390)
- [ ] Optional: zoom 200% on desktop — form and cards remain usable (no overlapping 3-dot menus)

Check: card actions wrap instead of overflowing; 3-dot menu is not clipped; create form fields usable; public header/CV/video usable; marketing mobile menu works.

---

## 18. Remaining edge cases

These are easy to skip on the happy path. Do them once you have applications in place.

### Stored HTML / special characters

- [ ] Create (or edit) an app with company `Acme <script>alert(1)</script>` and role `Engineer & QA` — dashboard and `/view` show the **text**, never execute script
- [ ] Location / first name with `<img onerror>` or quotes do not break attributes on `/view`
- [ ] Search for `Acme` still finds that card; search for `<script>` does not 500

### Two tabs / concurrency

- [ ] Dashboard open in two tabs: publish/archive/delete in tab 1; tab 2 refresh shows the new status (no duplicate cards)
- [ ] Profile picture: start Save in tab 1 and tab 2 with different files — one URL wins; `/view` and Profile show the **same** picture after refresh (no mix of old/new)
- [ ] Manage-library modal: upload in one tab while deleting in another — list stays at most 5; no orphan “ghost” filename

### Uploads & retries

- [ ] Fail a tailored upload (offline), then go online and Save again **without** re-picking the file — succeeds or asks to re-choose; does not create an application with a broken `cv_url`
- [ ] **409** on tailored reuse: two apps must not share one tailored R2 object (re-upload the same PDF for a second app → distinct object, both views work)
- [ ] Upload progress / **Uploading…** copy appears; **429** (if you hit a rate limit) shows a retryable message, not a raw stack

### Session & clipboard

- [ ] Copy Link with clipboard permission **denied** does not crash; you can still View Application and copy from the address bar
- [ ] Idle until the session is stale, then click Save on edit — sign-in error, application not partially updated
- [ ] After that 401, signing in again and retrying Save works

### Marketing / pricing leftovers

- [ ] Pricing monthly ↔ quarterly toggle several times does not glitch prices or highlight the wrong tier
- [ ] Homepage **Get started** and tier **Get started** go to `/login`

### Keyboard / focus

- [ ] Tab through login, create form, and dashboard cards; focus rings visible
- [ ] Enter in the search bar does not navigate away
- [ ] Legend modal and video modal trap/restore focus reasonably (Escape closes)

### Rate limits (optional — don’t lock yourself out)

- [ ] Rapid waitlist or login attempts eventually return **429** with a retry message (stop as soon as you see it)
- [ ] After waiting, a normal request succeeds again

---

## 19. Known not shipped — do **not** fail the pass for these

Tracked in [Backlog.md](../product/Backlog.md):

| Item                                                    | Ticket                                                      |
| ------------------------------------------------------- | ----------------------------------------------------------- |
| Terms / Privacy / Cookies pages                         | Draft UI shipped (`F20-019`); final counsel copy still open |
| Delete account from profile                             | `F21-020`                                                   |
| In-app forgot password                                  | `L4-098`                                                    |
| Stripe / plan gates                                     | `E1-012`, `E2-013`                                          |
| `/admin` + `/view` + auth visual rebrand (warm palette) | ~~`F17-017`~~, ~~`F17-018`~~ (shipped)                      |
| Product UI aligned with marketing brand                 | ~~`F34-118`~~ (shipped)                                     |
| 90-day archive purge, retention tooltip, emails         | After launch G\*                                            |
| In-app video recording / teleprompter                   | `H1-065`, `H2-066`                                          |
| Dashboard stats above search                            | `L7-080`                                                    |
| Product tour                                            | `F31-105`                                                   |

If any of these have shipped by the time you run this pass, add a short note in the ticket and test them.

---

## Done when

- [ ] Account A completed the journey: signup → profile (picture + ≥1 primary CV) → several applications covering the matrix in the table → search, pagination, legend, insights
- [ ] Recruiter (signed-out) path verified for live, draft, archived, deleted, and mistyped URLs
- [ ] Account B isolation checked
- [ ] Checklist / picture / CV add-and-delete paths checked
- [ ] **§18 remaining edge cases** (HTML escaping, two tabs, fake files, session, analytics) checked
- [ ] Failures filed as new backlog tickets (do not silently skip)

Optional: `pnpm test:ci` green on the same commit you intend to launch.
