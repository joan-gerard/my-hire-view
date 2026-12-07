# Review: one-page create form feedback (round 3)

Reviewed 11 comments on branch `spike-one-page-create-form` against the code and the docs. Nothing here was taken on trust. Source: [feedback-round-3.md](./feedback-round-3.md).

After checking for duplicates:

| | Count |
| --- | ---: |
| Valid issues | 11 |
| Invalid issues | 0 |
| Unclear | 0 |

No comments described the same problem, so each comment is its own issue.

**How to cite issues**

- Valid issues use `V01`–`V11`.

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

No high issues in this round. Three are medium: `V06`, `V07`, and `V08`.

---

## Review hygiene

### V01 — Round 2 says 18 issues but only defines V01–V17

**Severity:** Low. **Effort:** Small.
**Status:** Done.

The round-2 summary table says 18 valid issues and the cite line says `V01`–`V18`. The body only has seventeen entries (`V01`–`V17`; there is no `V18`).

If we leave it, readers hunt for a missing issue and mistrust the counts.

Add the missing issue, or correct the count and the ID range to `V01`–`V17` / 17.

**Fix:** Round-2 summary is 17 valid issues, cite range `V01`–`V17`.

### V02 — Round 1 keeps V03 in the valid list after calling it invalid by design

**Severity:** Low. **Effort:** Small.
**Status:** Done.

Round 1 counts **28** valid and **11** invalid. `V03` (live save still runs the full publish checklist) sits in the valid section with status **Invalid for now (by design)** and a product decision of no code change. It is not listed under Invalid.

If we leave it, the 28 / 11 tallies disagree with how the issue is treated.

Move `V03` into the invalid list and adjust the counts, **or** keep it valid and mark a deliberate no-change outcome (for example Done / accepted by design) so the status matches the list it sits in.

**Fix:** Former V03 is **I12** under Invalid; tallies are 27 valid / 12 invalid. Product decision unchanged (strict live save).

---

## Written guides

### V03 — User guide summary omits email and phone

**Severity:** Low. **Effort:** Small.
**Status:** Done.

The Candidate row in the user-guide summary table still lists profile edits as name, location, portfolio, and LinkedIn. The Profile section above already includes email and phone.

If we leave it, the summary undersells what Profile can edit.

Add email and phone to that Candidate row.

**Fix:** Candidate and Recruiter summary rows include email and phone.

### V04 — Applications list example omits contact fields

**Severity:** Low. **Effort:** Small.
**Status:** Done.

The GET applications prose and JSON example leave out `email`, `phone`, and `linkedin_url`. The field table and the select projection include them (for card publish).

If we leave it, readers think the list response has no contact columns.

Mention those three fields in the prose and add them to the example object.

**Fix:** List prose and JSON example include `email`, `phone`, and `linkedin_url`.

### V05 — Data flow implies the generated download name is stored in `cv_filename`

**Severity:** Low. **Effort:** Small.
**Status:** Done.

The download-count note says the generated `{First}-{Last}-{Slug}.pdf` name and the original upload name “both live on” `cv_filename` and `use_original_cv_filename`. `cv_filename` stores the original upload name; the generated name is computed at download time from names and slug.

If we leave it, readers think the generated filename is a column value.

Clarify which value each column stores, and that the generated name is computed when needed.

**Fix:** Data flow states `cv_filename` is the original upload name; the generated name is computed at download time.

---

## Forms and product behavior

### V06 — Re-picking the same link order clears a custom ending

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

**How the link reads** always calls `onChange` when an option is chosen, even if it is already selected. The parent then clears manual / pinned slug state and re-derives the ending. A custom link ending can be overwritten; on edit, saving can change a link the person meant to keep.

If we leave it, opening the menu and confirming the current choice (or pressing Enter on the active option) can wipe a custom ending.

Only call `onChange` when the chosen value differs from the current value.

**Fix:** `SlugOrderDropdown` notifies the parent only when the chosen order differs from the current value.

### V07 — Phone, location, and picture defaults skip the availability check

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

On Profile Save, email, LinkedIn, and portfolio use `persistedDefaultShow` so a forced-Hidden control stores off. Phone, location, and picture send the raw toggle values. Clearing one of those fields can still save `true` while the control shows Hidden. Re-adding the value later makes it default-visible without the person choosing that.

If we leave it, Hidden can mean “show next time” for those three channels.

Wrap phone, location, and picture defaults in the same availability helper the other channels use.

**Fix:** Phone, location, and picture defaults use `persistedDefaultShow` like email, LinkedIn, and portfolio.

### V08 — Bare YouTube hosts look ready but cannot save

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

Video helpers accept bare hosts such as `youtu.be/ID` by assuming https for preview. Application save validates `video_url` with `z.httpUrl()`, which rejects schemeless values. The field can look ready for a URL Save will reject.

If we leave it, preview and Save disagree again (same class of bug as non-http schemes in round 2).

Reject schemeless input in the helper so preview matches save, **or** prepend `https://` before the value is saved.

**Fix:** Create/update video URL schema runs `canonicalizeYouTubeUrlInput` so bare YouTube hosts get `https://` before `httpUrl` validation.

### V09 — Reuse-video list can drop to four options on edit

**Severity:** Low. **Effort:** Small.
**Status:** Done.

Prior videos come from the five newest applications that have a video. The current application is filtered out only after that limit, so editing one of those five leaves at most four reuse choices.

If we leave it, edit shows a thinner reuse list than create for no product reason.

Exclude the current id in the prior-videos query, or fetch one extra row and filter before slicing to five.

**Fix:** Prior-videos accepts `excludeId`; the edit form passes the current application id so the API still returns up to five others.

### V10 — Library radiogroup still says “Primary CVs”

**Severity:** Low. **Effort:** Small.
**Status:** Done.

When Manage library offers a radio list, the accessible name is still “Primary CVs for this application.” Visible copy in this spike uses résumé / library wording.

If we leave it, screen-reader labels disagree with what people see.

Use the new library terminology in that label.

**Fix:** Radiogroup label is **Library résumés for this application**.

### V11 — Create draft stores email and phone that restore never uses

**Severity:** Low. **Effort:** Small.
**Status:** Done.

The browser create draft writes `email` and `phone` into localStorage. On restore, those values come from the profile / form seed, not from the draft. Only the show/hide flags are read back for contact.

If we leave it, profile contact details sit in localStorage with no restore benefit.

Drop email and phone from the saved payload and the draft type (keep include flags if they are still needed).

**Fix:** Draft type and localStorage payload omit email/phone values; legacy keys are ignored on parse. Include flags remain.

---

## Invalid

None. Every comment matched the code or the docs and needs a fix (or a deliberate review-hygiene cleanup).

---

## Unclear

None. Every comment could be checked against the code or the docs.
