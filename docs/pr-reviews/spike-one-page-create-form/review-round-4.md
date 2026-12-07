# Review: one-page create form feedback (round 4)

Reviewed 9 comments on branch `spike-one-page-create-form` against the code and the docs. Nothing here was taken on trust. Source: [feedback-round-4.md](./feedback-round-4.md).

After checking for duplicates:

| | Count |
| --- | ---: |
| Valid issues | 9 |
| Invalid issues | 0 |
| Unclear | 0 |

No comments described the same problem, so each comment is its own issue.

**How to cite issues**

- Valid issues use `V01`–`V09`.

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

No high issues in this round. Five are medium: `V01`, `V02`, `V03`, `V04`, and `V05`.

---

## Keyboard and screen readers

### V01 — Library row menu claims arrow keys it does not support

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

In Manage library, the ⋯ overflow uses menu roles. Escape closes it and Tab can leave, but ArrowUp / ArrowDown do not move between items, and opening does not move focus into the first item.

If we leave it, assistive tech announces a menu that does not behave like one.

Add roving focus with arrow keys and move focus to the first item on open, **or** drop the menu roles and keep a plain disclosure with buttons.

**Fix:** Opening the library row menu focuses the first item. Arrow keys, Home, and End move between items. Escape still closes and returns focus to the trigger.

### V02 — Library résumé radios sit under a conflicting list role

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

When the person picks a library résumé for an application, the list uses a radio-group role on the same element that wraps list items. Screen readers may not expose those radios as one group.

If we leave it, the control can be harder to understand with a screen reader.

Drop the radio-group role and keep native radios in the list, **or** put the radios directly under a radio-group container without list-item wrappers.

**Fix:** The list no longer uses a radio-group role. When choosing a résumé, a fieldset and visually hidden legend name the native radio group.

---

## Forms and product behavior

### V03 — Profile Save lights up dirty when a channel has no value

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

Dirty-checking for Visible / Hidden defaults compares the availability-adjusted values (forced off when empty) to the raw stored defaults. An empty phone (or similar) with a stored “show by default” leaves Save enabled on load even though nothing was edited.

If we leave it, people can hit Save with no real change, or think they changed something they did not.

Compare each form toggle to the stored default, not the availability-adjusted value used on write.

**Fix:** Profile dirty-checking compares each Visible / Hidden toggle to the stored default. Save still writes the availability-adjusted value.

### V04 — Publish gate accepts any non-empty video URL as a YouTube intro

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

The publish checklist treats any non-empty video URL as a ready YouTube intro. A Vimeo (or other) URL can clear that blocker and go live from the dashboard or API, while the form still expects YouTube.

If we leave it, live pages can claim a YouTube intro they do not have.

Require the same YouTube URL check the form uses before clearing that blocker.

**Fix:** `getApplicationPublishBlockers` requires `validateYouTubeUrl` before treating the intro as ready.

### V05 — Active create docs omit the recruiter contact requirement

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

The create-application API summary says going live needs names, résumé, and YouTube. Active creates also need at least one visible, filled email, phone, or LinkedIn value.

If we leave it, callers can send an otherwise complete body and get a 400 without knowing contact was required.

Add the contact requirement to that completeness-gate summary.

**Fix:** The create-as-active summary includes a visible email, phone, or LinkedIn value.

---

## Written guides and comments

### V06 — Reuse-video list can fill slots with non-YouTube URLs

**Severity:** Low. **Effort:** Small.
**Status:** Done.

Prior videos come from the five newest applications with any non-empty video URL. The reuse UI then keeps only URLs that resolve to a YouTube id, so non-YouTube rows still consume a slot.

If we leave it, someone with mixed video history can see fewer than five reusable YouTube options.

Filter to YouTube hosts in the query, **or** fetch extra rows and filter before slicing to five.

**Fix:** Prior-videos scans a wider recent set, keeps URLs that resolve to a YouTube id, then returns at most five.

### V07 — Data flow understates fail-closed profile snapshot flags

**Severity:** Low. **Effort:** Small.
**Status:** Done.

The missing-profile row says the profile snapshot returns all-null fields. The empty snapshot also turns email and phone visibility off.

If we leave it, readers miss that fail-closed hides contact, not only clears values.

Name those visibility toggles in the row so the fail-closed behaviour is accurate.

**Fix:** The data-flow row names `showEmail` and `showPhone` as off on the empty snapshot.

### V08 — Draft comment says profile fields stay out of storage

**Severity:** Low. **Effort:** Small.
**Status:** Done.

A comment on the create-draft type says contact values stay on the profile and out of localStorage. Only email and phone are omitted; first name, last name, location, portfolio, and LinkedIn are still written on save.

If we leave it, the comment oversells how little PII the draft holds.

Reword the comment to match the payload, **or** stop persisting those other profile-owned fields.

**Fix:** The draft comment says only email and phone values are omitted; name, location, portfolio, and LinkedIn are still saved.

### V09 — Draft blank test comment names the wrong fields

**Severity:** Low. **Effort:** Small.
**Status:** Done.

A blank-draft test comment says value-presence would treat Hidden email/phone as progress. The fixture has no email or phone values; the no-baseline assertion fails because location, portfolio, and LinkedIn have values while their include flags are false.

If we leave it, the comment teaches the wrong reason the assertion fails.

Reword the comment to name those fields.

**Fix:** The blank-draft comment names location, portfolio, and LinkedIn.

---

## Invalid

None. Every comment matched the code or the docs and needs a fix.

---

## Unclear

None. Every comment could be checked against the code or the docs.
