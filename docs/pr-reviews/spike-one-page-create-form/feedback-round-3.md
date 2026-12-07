Number of issues: 11

<file name="docs/pr-reviews/spike-one-page-create-form/review-round-2.md">

<violation number="1" location="docs/pr-reviews/spike-one-page-create-form/review-round-2.md:17">
P2: The summary count and ID range don't match the document. Only V01–V17 have entries, so the table says 18 but the body has 17, and V18 is cited but never defined. Add the missing issue or correct the count and the `V01`–`V17` range.</violation>
</file>

<file name="docs/engineering/USER_GUIDE.md">

<violation number="1" location="docs/engineering/USER_GUIDE.md:103">
P3: The Candidate row in this table still lists only name, location, portfolio, and LinkedIn for profile edits. Add email and phone to match the Profile section above.</violation>
</file>

<file name="docs/architecture/API_REFERENCE.md">

<violation number="1" location="docs/architecture/API_REFERENCE.md:69">
P3: The prose and JSON example leave out `email`, `phone` and `linkedin_url`, but the field table and the select list include them. Add those three fields to the example and mention them in the prose so the doc matches the response.</violation>
</file>

<file name="docs/pr-reviews/spike-one-page-create-form/review-round-1.md">

<violation number="1" location="docs/pr-reviews/spike-one-page-create-form/review-round-1.md:71">
P3: V03 is counted as a valid issue, but its status is 'Invalid for now (by design)' and the product decision is 'No code change.' Move it to the invalid list or mark it as a valid issue with a deliberate no-change outcome, and adjust the 28/11 counts to match.</violation>
</file>

<file name="components/forms/YouTubeUrlInput.tsx">

<violation number="1" location="components/forms/YouTubeUrlInput.tsx:121">
P3: The reuse list is built from the server's 5 most recent video apps, and the current application is dropped only after that limit. Editing one of those apps leaves at most 4 options. Exclude the current id in the prior-videos query, or fetch one extra row and filter before slicing.</violation>
</file>

<file name="components/forms/PrimaryCvLibrarySection.tsx">

<violation number="1" location="components/forms/PrimaryCvLibrarySection.tsx:452">
P3: This accessible name still uses the old "Primary CVs" term that the rest of this PR removes from visible copy. Use the new library terminology so screen-reader and visual labels match.</violation>
</file>

<file name="components/forms/SlugOrderDropdown.tsx">

<violation number="1" location="components/forms/SlugOrderDropdown.tsx:50">
P2: Re-selecting the option that is already checked still calls `onChange`. The parent then clears the manual/pinned slug state, so a custom link ending gets overwritten by the derived one, and on edit the saved link can change on save. Only call `onChange` when the chosen value differs from `value`.</violation>
</file>

<file name="components/forms/ProfileForm.tsx">

<violation number="1" location="components/forms/ProfileForm.tsx:353">
P2: Phone, location and picture defaults are saved without the availability check that email, LinkedIn and portfolio use. Clearing one of these fields saves `true` while the toggle shows Hidden, so re-adding the value later makes it default-visible without the user choosing that. Wrap these three in `persistedDefaultShow(defaultShowAvailability.<key>, formData.<key>)`, as the other channels already do.</violation>
</file>

<file name="lib/utils/youtube.ts">

<violation number="1" location="lib/utils/youtube.ts:21">
P2: Bare hosts like `youtu.be/ID` pass the preview check, but the save schema's `z.httpUrl()` rejects them without a scheme. Either reject schemeless input here so preview matches save, or prepend `https://` before the value is saved.</violation>
</file>

<file name="lib/utils/create-application-draft.ts">

<violation number="1" location="lib/utils/create-application-draft.ts:390">
P3: `email` and `phone` are written to localStorage but never read back on restore, since the form takes them from the profile. Persisting profile contact details adds PII with no restore benefit. Drop them from the saved payload and the draft type.</violation>
</file>

<file name="docs/architecture/DATA_FLOW.md">

<violation number="1" location="docs/architecture/DATA_FLOW.md:541">
P3: The generated download name is not stored in `cv_filename`; that column stores the original upload name, while the generated name is computed from the application’s names and slug. Clarify which value each column stores.</violation>
</file>
