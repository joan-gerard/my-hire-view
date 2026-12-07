# MyHireView — User Guide

**MyHireView** is a platform that transforms traditional job applications into dynamic, personalized landing pages. Instead of sending a static PDF resume, candidates create a unique, shareable page for each job application that combines their CV, a video pitch, and optional profile information (portfolio, LinkedIn, location). Each application gets its own custom URL that can be shared with recruiters—no login required for them to view it. Candidates can track when their applications are viewed, manage multiple applications from a central dashboard, and tailor each application to the specific role and company. MyHireView helps job seekers stand out by showcasing their personality and communication skills through video while providing visibility into application engagement.

This guide describes what you can do with MyHireView as a **candidate** (job seeker) or as a **recruiter** (someone viewing an application).

---

## For candidates (job seekers)

### Getting started

- **Sign up:** On the home page, use “Get Started” or go to **Sign up**. Enter your first name, last name, email, password, and confirm password. Confirm your email if your Supabase project requires it. Your name is stored on your account and a profile record is created with that name (you can add location, links, and a picture later).
- **Sign in:** Use **Sign in** and enter your email and password. After signing in, you are taken to your **Dashboard** (`/admin`).
- **Getting started checklist:** On the dashboard (`/admin`), a **Getting started** panel in the right rail guides new accounts until you: create your profile (name), add location or a link (LinkedIn or portfolio), add a profile photo, upload a primary CV, create your first application, and **publish** so you can share the link. Steps tick off as you complete them (no refresh needed) and stay checked in this browser for your account (Public id, or user id before a profile exists) even if you later remove the data that completed them. You can **Skip** individual steps or **Skip all**, and minimize it to a compact control (prefs are remembered per account in this browser). When everything is done or skipped, **Skip all** becomes **Dismiss** — use that to hide the panel. Recreating an account starts the checklist fresh.

### Account settings (Profile)

From the header, open **Profile** (`/admin/profile`). The page title is **Account settings** with tabs:

- **Profile** — identity header with **profile picture** (preview + Change picture / Remove picture; uploaded on Save), **account email**, **member since**, and **Public id** (the private account segment in every share link — not your name). Edit **profile details** (first name, last name, email prefilled from your account email, phone, location, LinkedIn URL, portfolio URL). **Visible** / **Hidden** next to picture, email, phone, location, LinkedIn, and portfolio sets the default on new applications (names are always shown). At least one of email, phone, or LinkedIn must stay filled and Visible by default so new applications have a recruiter contact path. A LinkedIn URL in the portfolio field, a non-LinkedIn URL in the LinkedIn field, or a URL missing `http://`/`https://`, shows a soft warning under the field (not the browser URL bubble). Mix-up warnings still allow save; save still requires a valid URL. Changing your name also updates the name stored on your account. Location, phone, email, and URLs can be left blank. New and Edit applications show About you as read-only profile values with show/hide (including email and phone). Saving an application snapshots the shown values onto that application. The picture is added and changed on Profile.
- **CVs** — manage your **Résumé library** (up to 5 résumé PDFs; the tab label still says CVs). The same library is available from **New** / **Edit** via **Manage library**.
- **Preferences** — **Collapse About you after your first live application** (saved on your profile; on by default) and how dashboard **status indicators** look (colorful dots or high-contrast icons; browser-local).
- **Billing and plan** — current Free plan, usage vs draft caps, and Free / Pro / Premium comparison. Marked with a tool icon as a **preview** (paid checkout is not live; upgrade actions stay disabled until membership ships).
- **Password** — change-password form preview (tool icon; submit disabled until auth wiring). Forgot-password will land here later.

Active / draft / archived application totals live in the dashboard **Summary** (not on Account settings). Extra stats such as viewed-at-least-once are still planned (`L7-080`). **Billing and plan** still shows total application count (and primary-CV count) against draft Free caps.

### Dashboard

At **Dashboard** (`/admin`) you can:

- See a personalized greeting (**Good morning/afternoon/evening, {name}**) above the **Applications** title when your first name is known.
- See all your applications in horizontal cards, grouped by day. The day label stays under the header until the next day reaches it. Cards show: status icon, company, role, and action buttons. If you have none yet, the dashboard explains the next step and links to **New application** (legend and search stay hidden until you have at least one application); a search with no matches offers **Clear search**.
- On the right (below the list on small screens): **Search** (once you have at least one application), then a **Summary** of counts (**All**, **Live**, **Draft**, **Archived**), then the **Getting started** checklist (while not dismissed). Search stays put while Summary and the checklist scroll. Both panels are collapsible (choice remembered in this browser). You can skip checklist steps or skip all, then dismiss when done.
- Once you have applications, open **What do these icons mean?** (header button) for a modal legend of status icons (**draft**, **active not viewed**, **active viewed**, **archived**, **CV missing**, and **Picture missing**) and a short explanation of draft actions (**Publish**, **Preview**, **Publish to share** vs **Copy Link**).
- **Search** by company, role, or slug from that rail field (hidden until the first application; kept while a search is in flight or has no matches).
- **Create** a new application via the lime **+** button (tooltip: Create new application), or **New Application** in the admin header.
- On each card, **Copy link**, **View insights**, and **View application** (or **Preview** for drafts) are icon-only buttons — hover or focus shows an instant custom tooltip. **Copy link** copies the shareable URL after the application is published; **View insights** opens view count, CV downloads, creation date, and last viewed; **View application** opens the live page in a new tab.
- Use **More options** (⋯; tooltip on hover/focus) on each card to **Edit**, **Archive** (or **Restore** if archived), **Publish** (complete drafts), or **Delete**. Draft cards use two status colors: orange for incomplete, gold for ready to publish. **Publish** appears only when every required field is filled.

### Creating an application

1. Click **New Application** (`/admin/new`).
2. If optional profile fields (location, links) are still empty, a short notice recommends completing your profile for richer prefills (arrow icon opens Profile).
3. **About you** on create and edit shows profile values as **read-only**. When open, a short note says to choose what this page shows from your profile, with **Edit profile** (and **Hide details** when relevant) on the right. After your first **live** application, the section collapses to one line (e.g. **Showing photo, name, portfolio**) with **Edit** on the right — drafts alone keep it open; turn off **Collapse About you after your first live application** under Preferences to always show the full section. Expanded order: **First name** and **Last name** (always shown when present; required to publish), then **Picture** (photo or initials; **Visible** / **Hidden** switch under it, or a link to Profile when missing), then Email, Phone, Location, **LinkedIn**, and **Portfolio** with the same **Visible** / **Hidden** switch when non-empty (neutral grey when Hidden). Empty optional fields point you to Profile. At least one of email, phone, or LinkedIn must be Visible (and filled) to **Publish** or save a live page — drafts can still save with a warning when none are reachable. Saving snapshots what this page shows — it does not update your profile. Status dots: green “From your profile” when a value exists, grey when empty. Picture is green when a photo exists. Résumé is green once a library or role-specific CV is chosen.
4. Fill in the **application form**. **New application** is no wider than a `2xl` column. The title and description sit at the top. Sections are **Your link**, **About you**, **Your résumé**, and **Your pitch**, each a heading above its own card. Each entry puts its title on the left and the control on the right (on a narrow screen the title sits above). A short description sits under the title when there is one. **Your link** defaults to company, role, and **Your application link** (result + copy), then **Customize link**. The link updates as you type company and role. **Customize link** expands **How the link reads** and **Link ending**; it opens by default when those were already customized. Required fields show a red asterisk. While the link is being checked, the result field shows a spinner instead of Copy; when the ending is invalid or taken, Copy becomes a danger icon and Customize gets a trailing danger icon without auto-expanding. Opening Customize shows the detail on the ending row. **Use the suggested link** appears after the ending is changed. **Cancel** returns to the dashboard. **Save Draft** sits at the bottom and is greyed out until the application is ready. A line above the buttons names what is still missing. Create and edit share this layout — see [APPLICATION_FORM_WORKFLOW.md](../product/APPLICATION_FORM_WORKFLOW.md).
   - **Company name** and **Role/Position** (required).
   - **Your application link** under those fields: full width, title above a read-only URL. Wider screens show the full URL, wrapped so the ending stays visible. A narrow screen shows the `/view/…` path so the ending is not crowded out. The copy icon works only after the application is live; on create or draft a broken-link icon replaces it, with **Publish before sharing this link** (or **Finish required fields before publishing and sharing** when Publish is not ready yet).
   - **Customize link** reveals **How the link reads** (dropdown of **Company + Role** or **Role + Company**; info dialog) and **Link ending** (pre-filled; info dialog; **Use the suggested link** after a manual change).
   - **Your résumé**: one row with **Use library résumé** (create default, including when the library is empty — Free path) or **Upload one for this role** (**Pro** — replaces the library résumé on this application only). An empty library still shows **No résumés…** and **Manage library** under the library option. Choosing the tailored radio switches mode only; **Manage library** / **Choose a PDF** open the modals (**Résumé library**). Filenames truncate with an ellipsis and offer **Preview**. Once a file is chosen, **Recruiters download it as** shows the generated `{First}-{Last}-{Slug}.pdf` name (a missing first or last name stays as **First** or **Last**; also truncated); turn on **Original name** to keep the PDF’s filename. Picking a library résumé while a saved per-role PDF is in use asks before that file would be removed on save. Source options stay locked briefly while your library loads (create).
   - **YouTube URL** for your video pitch. Once the link parses, you get a full-width playable preview and the title. Unlisted videos work; private or non-embeddable videos show an error. If the check itself fails (temporary outage), you get **Try again** — that does not block saving a draft the way a private video does. You can reuse a video from one of your recent applications. You can save a **draft** without a URL; **Publish** (and saving a live application) requires a usable YouTube link.
   - Create and edit share this layout. The intro explains draft vs publish: company and role to save a draft; résumé and video to publish. Asterisks mark save-required fields only (on create/draft: Company and Role). Create’s button is **Save Draft**. Edit’s button is **Save Draft** or **Save application**. On create/draft, **Publish** is always visible (disabled with a **To publish, add…** line until names, résumé, and video are ready); **Preview** appears when that set is complete. **Preview** opens an in-form recruiter preview (look-only — close with the X); footer **Publish** goes live. On edit, Save stays off until something changes, and a successful Save stays on the edit page.
5. Progress on this form is **remembered in this browser** if you refresh (up to about a week). These browser drafts are stored per signed-in account (separate from a saved application draft). Profile name and links alone do not count as progress. If you leave with unsaved changes (Cancel, Edit profile, another admin link, or browser Back), you are asked to confirm. The dialog suggests adding company and role when those are missing so you can save; when a draft can be saved, **Save Draft** is available in the dialog and then continues to the page you were heading to. Confirming leave without saving **discards** the browser draft so the next New Application starts clean. After a successful **Save Draft**, the browser draft is cleared; a failed save keeps it. A tailored PDF file itself is not restored — re-choose the file if you had one selected.
6. Click **Save Draft** to save and open the **edit** page (`/admin/edit/[id]`). On create/draft, **Publish** is always in the footer (disabled with **To publish, add…** until ready); **Preview** appears once the full set is ready. Use Preview to check the recruiter page, then **Publish** to go live. Recruiters cannot see the page until you publish. You can also **Preview** or **Publish** from the dashboard card (or the preview banner on the share link). Until published, the card shows **Publish to share** instead of **Copy Link**.

### Editing an application

1. On the dashboard, open the **3-dot menu** on the application card and click **Edit**.
2. Name, location, and links are read-only from your profile; use **Edit profile** to change them. Location, LinkedIn, and Portfolio stay hidden on this application when the saved page did not include them (switch off). A later profile-only change does not update an already saved application until you save that application again.
3. Company, role, the share link, the résumé, and the video come from **that application**. Changing the company or role does not change a share link you already saved. **Use the suggested link**, a new segment order, or typing a new ending does. Existing shared links keep working until you save that new slug. Saving does not change your profile.
4. Change any fields or toggles, then click **Save Draft** while the application is still a draft, or **Save application** once it is live. Save stays disabled with **No changes to save.** until something differs from the last save; after saving you stay on the edit page. On a draft, **Publish** stays in the footer (disabled until ready); **Preview** appears when the full set is ready; footer **Publish** goes live (opens the share page). Active apps stay active.

### Sharing with recruiters

- Each application has a **unique link** for that user. The shape is `https://yoursite.com/view/{publicId}/{slug}` — for example `https://yoursite.com/view/k7x2m9ab/acme-software-engineer`. The middle segment is an opaque id assigned to your account (username/handle planned for all tiers). The last segment is company and role in your chosen order (company-role or role-company).
- **Publish** the application first (from the draft preview banner or the dashboard). Then use **Copy Link** on the dashboard card and send it by email, LinkedIn, or job portal.
- Recruiters can open the link without signing in. You can see how many times the page was viewed and when it was last viewed (view count and last viewed date in View Insights; one count per recruiter session).

### Archiving and deleting

- **Archive:** Only for published (active) applications. The link still opens, but recruiters see that it **doesn’t have an active application** (no CV, video, or candidate details). You can **Restore** later to make it active again.
- **Delete:** The application is removed. Opening the old link shows the **same** empty-state message.

---

## For recruiters

### Viewing an application

- Open the **shareable link** the candidate sent (e.g. `https://yoursite.com/view/k7x2m9ab/acme-software-engineer`).
- You do **not** need to sign in.

You will see:

- **Header:** Company name, role, and (if the candidate chose to share them) their name, location, and buttons for **LinkedIn** and **Portfolio**.
- **Resume:** A PDF viewer with the candidate’s CV.
- **Video pitch:** An embedded YouTube video.

If the application was **archived** or **deleted** (or the link is invalid / mistyped), you will see that the link **doesn’t have an active application** — the CV and video are not shown.

### View count and last viewed

- Opening the link counts as one **view** per browser session. The candidate sees the total view count and the last viewed date/time on their dashboard (View Insights on each card).

---

## Summary

| Who           | What they can do                                                                                                                                                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Candidate** | Sign up, sign in, edit profile (name, email, phone, location, portfolio, LinkedIn), create applications (company, role, CV, video, candidate toggles), edit or archive or delete applications, copy shareable links, see view counts. |
| **Recruiter** | Open shareable link (no login), see candidate name/email/phone/location/portfolio/LinkedIn when shared, view CV and video pitch.                                                                                                    |

For setup and technical details, see [README.md](../../README.md), [ARCHITECTURE.md](../architecture/ARCHITECTURE.md), and [API_REFERENCE.md](../architecture/API_REFERENCE.md).
