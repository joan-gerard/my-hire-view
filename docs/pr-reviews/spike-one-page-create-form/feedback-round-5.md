Number of issues: 5

<file name="lib/validation/application.ts">

<violation number="1" location="lib/validation/application.ts:208">
P2: The `video_url` validation now returns a generic \"Invalid input\" message for a bad URL, and the length message is lost. The `z.union` wrapper hides the custom `httpUrl` error, so the response reads \"Video URL: Invalid input\" instead of \"Video URL: Please enter a valid URL\". Add the message to the union itself, e.g. pass `{ error: `${FIELD_LABELS.video_url}: Please enter a valid URL` }` as the union's params, or validate the empty-string case outside the union.</violation>

<violation number="2" location="lib/validation/application.ts:364">
P2: This gate treats any non-empty `cv_url` as a usable résumé, so an active create or update can publish an application whose R2 object is missing. Pass a server-verified `cv_exists` value into publish gating and block when it is `false`.</violation>
</file>

<file name="docs/architecture/DATA_FLOW.md">

<violation number="1" location="docs/architecture/DATA_FLOW.md:541">
P3: This line was rewritten in this PR but still names the route as `POST /api/applications/[slug]/download`. The real route is `POST /api/applications/[publicId]/[slug]/download`, as API_REFERENCE.md documents. Update the path so readers do not copy a URL that 404s.</violation>
</file>

<file name="components/forms/PrimaryCvLibrarySection.tsx">

<violation number="1" location="components/forms/PrimaryCvLibrarySection.tsx:150">
P1: In Safari and other macOS/iOS browsers, clicking Delete or View closes the row menu on mousedown, so the click never reaches the item. The focusout handler treats a null `relatedTarget` as leaving the menu. Ignore null so outside clicks are still handled by `handleClickOutside`.</violation>

<violation number="2" location="components/forms/PrimaryCvLibrarySection.tsx:448">
P2: On the non-embedded page, cancelling the delete confirm drops keyboard focus to the body. Route the ConfirmDialog `onCancel` through `cancelPendingDelete` so focus returns to the row's More options button.</violation>
</file>
