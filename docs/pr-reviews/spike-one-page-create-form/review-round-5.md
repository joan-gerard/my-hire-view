# Review: one-page create form feedback (round 5)

Reviewed 5 comments on branch `spike-one-page-create-form` against the code and the docs. Nothing here was taken on trust. Source: [feedback-round-5.md](./feedback-round-5.md).

After checking for duplicates:

| | Count |
| --- | ---: |
| Valid issues | 4 |
| Invalid issues | 1 |
| Unclear | 0 |

No comments described the same problem. One comment does not match how URL errors are reported today.

**How to cite issues**

- Valid issues use `V01`–`V04`.
- Invalid issues use `I01`.

**How to update this review**

- Keep the original feedback text for each issue. Do not delete or rewrite it when work lands.
- Append outcomes under the entry: **Status**, **Product decision**, **Fix**, or a short cleanup note.
- Only change the original feedback when asked to clarify that feedback (for example after a product question).

**How to read severity**

- **High.** People hit this in normal use. It blocks a main action, or it shows contact the person meant to hide.
- **Medium.** Real, on a specific path, or it makes the page slower or confusing.
- **Low.** Wording, polish, or a rare edge.

**How to read effort**

- **Small.** A focused change.
- **Medium.** More than one screen, or a new way to load data.
- **Large.** A redesign. None of these are large.

One issue is high: `V01`. Two are medium: `V02` and `V03`.

---

## Keyboard and screen readers

### V01 — Library row menu closes before View or Delete can run

**Severity:** High. **Effort:** Small.
**Status:** Done.

On Safari and other macOS and iOS browsers, a click inside the open ⋯ menu fires a focus-leave with no next target. The menu treats that as “focus left” and closes on mouse down, so View and Delete never receive the click.

If we leave it, people on those browsers cannot open a résumé or delete it from the row menu.

Ignore a focus-leave that has no next target. Outside clicks are already closed by the document click handler.

**Fix:** A focus-leave with no next target leaves the menu open. A click outside still closes it.

### V02 — Cancelling delete on the library page drops keyboard focus

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

On the profile library page, Cancel on the delete confirmation only clears the pending delete. It does not return focus to that row’s More options button. The inline confirm inside the application form already does.

If we leave it, keyboard users land on the page body after cancelling and have to find the row again.

Use the same cancel path as the inline confirm so focus returns to the row button.

**Fix:** The page confirmation uses the same cancel path, which returns focus to that row’s More options button.

---

## Forms and product behavior

### V03 — A missing résumé file can still go live

**Severity:** Medium. **Effort:** Medium.
**Status:** Done.

The publish checklist treats any non-empty résumé URL as a usable file. The dashboard list already treats a confirmed-missing file as no résumé. Create and update, when going live, do not pass that check, so an active save can publish a page whose file is gone from storage.

If we leave it, recruiters can open a live page with a broken résumé download.

When the server has checked the file and found it missing, block publish the same way the dashboard list does.

**Fix:** Active create and live save check the résumé file. A confirmed-missing file blocks publish. An unchecked file does not.

---

## Written guides

### V04 — Download count still names the old route

**Severity:** Low. **Effort:** Small.
**Status:** Done.

The data-flow note for CV download count says the client calls `POST /api/applications/[slug]/download`. The live route, and the API reference, use `POST /api/applications/[publicId]/[slug]/download`.

If we leave it, readers copy a path that 404s.

Update the path in that note.

**Fix:** The data-flow note uses `POST /api/applications/[publicId]/[slug]/download`.

---

## Invalid

**I01 — Video URL errors are not the generic “Invalid input” the comment describes.** A bad URL string (including a non-http scheme) still reports **Video URL: Please enter a valid URL** as the first error. An overlong http(s) URL still reports the length message. The generic union message **Invalid input** shows up when the value is not a string at all, not when someone types a bad URL. No change from this comment.

---

## Unclear

None. Every comment could be checked against the code or the docs.
