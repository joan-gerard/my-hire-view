Number of issues: 9

<file name="app/api/applications/prior-videos/route.ts">

<violation number="1" location="app/api/applications/prior-videos/route.ts:51">
P3: This query counts non-YouTube `video_url` values toward the 5-item limit, but the client later discards them. Either filter to YouTube hosts in the query, or fetch extra rows and filter before slicing to five.</violation>
</file>

<file name="__tests__/unit/lib/utils/create-application-draft.test.ts">

<violation number="1" location="__tests__/unit/lib/utils/create-application-draft.test.ts:415">
P3: This comment is inaccurate: the fixture has no email or phone values. The no-baseline assertion fails because location, portfolio_url and linkedin_url have values while their include flags are false. Reword it to name those fields.</violation>
</file>

<file name="docs/architecture/DATA_FLOW.md">

<violation number="1" location="docs/architecture/DATA_FLOW.md:618">
P3: The row says `getProfileSnapshot` returns "all-null fields", but `EMPTY_PROFILE_SNAPSHOT` also sets `showEmail` and `showPhone` to `false`. Name the visibility toggles as well so the fail-closed behaviour is documented accurately.</violation>
</file>

<file name="lib/utils/create-application-draft.ts">

<violation number="1" location="lib/utils/create-application-draft.ts:49">
P3: This comment overstates what the draft omits. Only email and phone are kept out of storage. first_name, last_name, location, portfolio_url and linkedin_url are still persisted by `saveCreateApplicationDraft`. Reword the comment to match the payload, or stop persisting those profile-owned fields.</violation>
</file>

<file name="components/forms/PrimaryCvLibrarySection.tsx">

<violation number="1" location="components/forms/PrimaryCvLibrarySection.tsx:149">
P2: `role="menu"` promises arrow-key navigation, but this menu only supports Tab and Escape. Either implement roving focus with ArrowUp/ArrowDown and move focus to the first `menuitem` on open, or drop the menu roles and use a plain disclosure with buttons.</violation>

<violation number="2" location="components/forms/PrimaryCvLibrarySection.tsx:451">
P2: `role="radiogroup"` on this `<ul>` conflicts with its `<li>` children. Screen readers may not expose these as one radio group. Either drop the radiogroup role and keep the native radios inside the list, or put the radios directly under a `role="radiogroup"` container.</violation>
</file>

<file name="components/forms/ProfileForm.tsx">

<violation number="1" location="components/forms/ProfileForm.tsx:264">
P2: `isDirty` compares the availability-adjusted `persistedShow*` values against the raw stored defaults. Unavailable channels (e.g. no phone) make `persistedShow*` false while the stored default is `true`, so the form reads as dirty on load. Compare the raw form toggle to the stored value instead, so Save is only enabled after a real edit.</violation>
</file>

<file name="docs/architecture/API_REFERENCE.md">

<violation number="1" location="docs/architecture/API_REFERENCE.md:240">
P2: Active creates also require at least one visible, non-empty email, phone, or LinkedIn value. Add this contact requirement to the completeness-gate summary so API callers know why an otherwise complete request can return 400.</violation>
</file>

<file name="lib/validation/application.ts">

<violation number="1" location="lib/validation/application.ts:364">
P2: `getApplicationPublishBlockers` treats any non-empty URL as a ready YouTube intro, so a Vimeo URL can clear the blockers and be published from the dashboard or API. Require `validateYouTubeUrl` here.</violation>
</file>
