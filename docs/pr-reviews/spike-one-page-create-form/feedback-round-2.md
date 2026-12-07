Number of issues: 20

<file name="components/forms/PrimaryCvLibrarySection.tsx">

<violation number="1" location="components/forms/PrimaryCvLibrarySection.tsx:62">
P2: The row menu does not close on Escape, and focus can leave it by Tab while it stays open. Add a keydown handler that closes the menu on Escape and returns focus to the trigger.</violation>

<violation number="2" location="components/forms/PrimaryCvLibrarySection.tsx:470">
P3: `aria-label` on a bare `<span>` with no role is not reliably announced, so screen readers may read only the bare count. The count also has no visible label or header. Use visually hidden text inside the span, or a labelled element with a role.</violation>

<violation number="3" location="components/forms/PrimaryCvLibrarySection.tsx:491">
P2: The inline delete confirm lost its visible heading and now uses its message as the dialog name. Restore a title element such as "Delete library résumé?" with its own id, and point `aria-labelledby` at that id.</violation>
</file>

<file name="app/api/applications/route.ts">

<violation number="1" location="app/api/applications/route.ts:203">
P2: `getProfileSnapshot` ignores the profiles query error. On a failed or missing lookup, `showEmail` falls back to `true`, so the account email gets snapshotted and published even if the user turned email visibility off. Fail closed when no profile was loaded.</violation>
</file>

<file name="docs/manual-testing/MANUAL_TEST_PRE_LAUNCH_E2E.md">

<violation number="1" location="docs/manual-testing/MANUAL_TEST_PRE_LAUNCH_E2E.md:352">
P3: This new check says edit has no Review summary band, but §11 still asks testers to verify that Review Summary stays open with Required chips. Remove or update that stale check so the manual script has one expected edit layout.</violation>
</file>

<file name="docs/product/CREATE_FORM_FIELD_TRIM.md">

<violation number="1" location="docs/product/CREATE_FORM_FIELD_TRIM.md:64">
P3: The quoted link label “Add on Profile” does not match the UI. The picture fallback renders “Add a picture on your profile”, so quote that exact text here.</violation>
</file>

<file name="docs/product/APPLICATION_FORM_WORKFLOW.md">

<violation number="1" location="docs/product/APPLICATION_FORM_WORKFLOW.md:3">
P2: The publish/live-save checklist omits the required visible contact method. The field-trim decision and API reference require at least one visible email, phone, or LinkedIn value; add that requirement here so readers do not treat a contactless application as publish-ready.</violation>

<violation number="2" location="docs/product/APPLICATION_FORM_WORKFLOW.md:83">
P2: This section contradicts the new Edit behavior above it. It still says Save returns to the dashboard and that a successful save leaves the page. Either remove these wizard-era lines or mark the `## Create`, `## Edit`, and `## Step by step` sections as historical like the journey section.</violation>
</file>

<file name="__tests__/unit/api/applications-list.test.ts">

<violation number="1" location="__tests__/unit/api/applications-list.test.ts:186">
P2: This test can't catch a regression in the select projection. The mock returns the contact fields regardless of what `APPLICATION_LIST_SELECT` requests, and the `toHaveBeenCalledWith` check compares against the same constant. Assert that the projection contains the contact columns so the test fails if they are dropped.</violation>
</file>

<file name="docs/engineering/USER_GUIDE.md">

<violation number="1" location="docs/engineering/USER_GUIDE.md:55">
P3: Step 6 says Publish appears "when they appear", but the layout bullet above says Publish is always visible on create/draft (disabled until ready). Only Preview is conditional there. Reword step 6 so it matches.</violation>
</file>

<file name="components/forms/SlugOrderDropdown.tsx">

<violation number="1" location="components/forms/SlugOrderDropdown.tsx:96">
P2: Tabbing out of the open dropdown leaves the list open and overlapping the next field, since only pointer clicks close it. Close the list on Tab as well as Escape.</violation>
</file>

<file name="components/forms/YouTubeUrlInput.tsx">

<violation number="1" location="components/forms/YouTubeUrlInput.tsx:242">
P2: The 450 ms debounce is skipped for the rest of this component's life after the first "Try again" click. `retryNonce` only grows, so `retryNonce > 0` stays true and each later edit fires a preview request immediately. Typing a URL then sends a request per keystroke and can exhaust the 30/min preview rate limit. Track retries separately: record the last handled nonce in a ref and use the debounce unless this effect run came from a retry.</violation>
</file>

<file name="app/api/profile/route.ts">

<violation number="1" location="app/api/profile/route.ts:268">
P2: This gate runs on every PUT, so requests that touch no contact fields are rejected too. The Account settings collapse toggle sends only `collapse_about_you`, so a user with all contact channels hidden gets the Profile-defaults warning and cannot save that preference. Run the gate only when the request changes contact or default-show fields.</violation>
</file>

<file name="docs/product/BEFORE_LAUNCH_PR_ORDER.md">

<violation number="1" location="docs/product/BEFORE_LAUNCH_PR_ORDER.md:19">
P2: F35 is still counted as open here, but Backlog.md (`F35-119`) marks it shipped and this PR delivers its one-page layout. Move F35 into the shipped list and update the open count, effort-4 row, and weighted average (about 2.50). Also drop `F35 / F38` from the open sequence.</violation>
</file>

<file name="docs/product/Backlog.md">

<violation number="1" location="docs/product/Backlog.md:50">
P2: The F35-119 note says create final-step preview/publish 'remains `F41-127`', but the F41-127 row is now marked shipped. Update the F35 note to reflect that F41 shipped, or drop the F41 strikethrough.</violation>

<violation number="2" location="docs/product/Backlog.md:232">
P3: The sprint-plan rows for F35 and F40 are not struck through, but their Should/Could rows now say shipped. The F41 row was updated, so these should match. Strike through the F35 and F40 sprint rows, and update the sequencing note and the F32-115 'at least `F35`' reference.</violation>
</file>

<file name="components/public/ApplicationPageHeader.tsx">

<violation number="1" location="components/public/ApplicationPageHeader.tsx:57">
P3: This keeps every `+` in the phone value, so an accepted value like `+1 555+1234` produces an invalid `tel:` link. Preserve `+` only when it is the first character.</violation>
</file>

<file name="lib/utils/youtube.ts">

<violation number="1" location="lib/utils/youtube.ts:13">
P3: This accepts non-HTTP schemes such as `ftp://youtube.com/watch?v=...`, but application saves validate `video_url` with `z.httpUrl()` and reject them. Reject non-HTTP(S) protocols here so the form does not report a ready preview for a value it cannot save.</violation>
</file>

<file name="components/forms/ProfileForm.tsx">

<violation number="1" location="components/forms/ProfileForm.tsx:241">
P2: Clearing a custom email reverts it to the sign-in email, but this raw-value comparison keeps the form dirty after the successful save. Compare the resolved email for the form and `initialData` instead, so the saved fallback state is clean.</violation>
</file>

<file name="lib/utils/create-application-draft.ts">

<violation number="1" location="lib/utils/create-application-draft.ts:328">
P3: Pre-v3 forms defaulted this flag to `true`, so this check classifies otherwise-empty legacy drafts as progress and `loadCreateApplicationDraft` retains them instead of dropping profile-only leftovers. Handle the legacy default during migration or blank detection.</violation>
</file>
