# Review: one-page create form feedback (round 2)

Reviewed 20 comments on branch `spike-one-page-create-form` against the code and the docs. Nothing here was taken on trust. Source: [feedback-round-2.md](./feedback-round-2.md).

After merging comments that describe the same problem:

| | Count |
| --- | ---: |
| Valid issues | 18 |
| Invalid issues | 0 |
| Unclear | 0 |

The 18 valid issues come from 20 comments. Three planning-doc comments about F35 / F40 / F41 shipping are one issue.

**How to cite issues**

- Valid issues use `V01`–`V18`.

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

Two issues are high: `V04` and `V11`.

---

## Keyboard and screen readers

### V01 — The library row menu ignores Escape and Tab

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

In Manage library, the ⋯ menu closes on outside click. Escape does not close it. Tab can move focus out while the menu stays open.

If we leave it, keyboard users get stuck with an open menu over the list, or lose their place without a clear way back.

Close the menu on Escape and return focus to the ⋯ button. Prefer also closing when focus leaves the menu (for example on Tab out).

**Fix:** Escape closes the menu and returns focus to More options. Focus leaving the menu (Tab out) also closes it.

### V02 — The usage count is a number without a reliable name

**Severity:** Low. **Effort:** Small.
**Status:** Done.

Each library row shows how many applications use that résumé. The count sits in a plain span with an `aria-label`. A bare span with no role often does not announce that label, so assistive technology may only hear the digit. There is also no visible word such as “applications” next to the number.

If we leave it, screen-reader users may not learn what the number means.

Put the meaning in visible or visually hidden text inside the span, or use an element with a role that can carry the name.

**Fix:** The visible digit is decorative for assistive tech; a screen-reader-only “Used by N application(s)” phrase carries the meaning.

### V03 — Delete confirm lost its visible title

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

The inline delete confirm is an alert dialog. Its accessible name is the long message paragraph. There is no short heading such as “Delete library résumé?”

If we leave it, screen readers announce a long body as the dialog name, and the visual hierarchy is weaker.

Restore a short title with its own id, and point the dialog’s labelled-by at that title.

**Fix:** Inline confirm shows **Delete library résumé?** as the dialog name; the longer warning is the description.

---

## Contact, profile, and publishing rules

### V04 — A failed profile load can publish the account email anyway

**Severity:** High. **Effort:** Small.
**Status:** Done.

When creating or updating an application, the server loads the profile to decide which contact values to snapshot. If that lookup fails or returns no row, the code still treats “show email” as on. The account email can then be stored on the application and shown to recruiters even when the person had turned email visibility off — or when we never successfully read that preference.

If we leave it, a blip loading the profile can expose a contact channel the person meant to hide.

Fail closed when no profile was loaded: do not assume show-email is on, and do not invent a public email from the account alone without a successful profile read.

**Fix:** A missing or failed profile read snapshots null contact fields. The account email is used only after a successful profile load, and only when show-email is on.

### V11 — Preferences cannot save if every contact channel is Hidden

**Severity:** High. **Effort:** Small.
**Status:** Done.

Saving the profile always checks that at least one of email, phone, or LinkedIn is filled and shown by default. Account settings can send a request that only changes **Collapse About you**. That request still hits the contact gate. Someone who already hid every contact channel cannot save the collapse preference without also fixing contact defaults.

If we leave it, an unrelated preference is blocked by a rule that belongs to contact editing.

Run the contact gate only when the request changes contact values or the default-show flags — not on every profile PUT.

**Fix:** The contact check runs only when the save includes a contact value or a default-show flag. Collapse About you can save on its own.

### V16 — Clearing a custom email leaves Profile looking unsaved

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

On Profile, clearing the contact email falls back to the sign-in email for what applications use. Dirty detection compares the raw field text to the saved custom email (or the account email when none was saved). After a successful save of the empty/fallback state, the form can still look dirty because the resolved value and the stored empty value are not compared the same way.

If we leave it, Save stays enabled after a clean save, which teaches the wrong mental model.

Compare the resolved contact email for the live form and for the last-saved data so the fallback state counts as clean.

**Fix:** Dirty detection compares the resolved recruiter email (profile value, else sign-in email) for the field and for the last save. Clearing the fallback address no longer looks unsaved.

---

## YouTube, links, and phone

### V10 — After Try again, every YouTube keystroke hits the preview API

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

The video field waits briefly before checking a new URL. Clicking **Try again** skips that wait once. The skip is tied to a counter that only goes up, so after the first retry every later edit also skips the wait. Typing then fires a preview request per keystroke and can burn through the rate limit.

If we leave it, a temporary check failure followed by normal typing can lock the person out of preview for a while.

Treat retry as a one-shot skip: remember which retry was handled, and keep the debounce for ordinary typing.

**Fix:** Only the Try again click that raised the retry counter skips the wait. Later typing keeps the debounce.

### V14 — A phone with an extra plus becomes a bad call link

**Severity:** Low. **Effort:** Small.
**Status:** Done.

The public page builds a `tel:` link by keeping every digit and every plus. A value such as `+1 555+1234` keeps both plus signs and is not a valid dial target.

If we leave it, an odd but accepted phone string opens a broken call link.

Keep a leading plus only when it is the first character; strip other plus signs.

**Fix:** `tel:` keeps a leading plus only when the value starts with `+`; other pluses are stripped with non-digits.

### V15 — Non-web YouTube URLs look ready but cannot save

**Severity:** Low. **Effort:** Small.
**Status:** Done.

Video id parsing accepts any scheme the browser URL parser understands, including `ftp://youtube.com/…`. Application save only allows http(s) video URLs. The form can show a ready preview for a link that Save will reject.

If we leave it, the field looks ready until the person tries to save.

Accept only http and https (and bare hosts that become https) when extracting a video id.

**Fix:** Video id helpers accept http(s) only (bare hosts still become https), so preview and Save agree.

---

## Create draft and leave

### V17 — An old empty draft can look like progress because of Original name

**Severity:** Low. **Effort:** Small.
**Status:** Done.

The browser create draft treats “Original name” off as part of a blank draft. Older drafts defaulted that flag to on. An otherwise empty legacy draft then fails the blank check and gets restored, so leave confirm and restore can wake up for profile-only leftovers.

If we leave it, some people see a restored empty create form or a leave prompt they did not earn.

During load or blank detection, treat the old default as blank (or migrate it) so legacy empty drafts drop.

**Fix:** Blank detection and leave-relevant changes ignore Original name. An otherwise empty legacy draft with that flag on is dropped instead of restored.

---

## Dropdowns

### V09 — Tab leaves the link-order menu open

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

**How the link reads** closes on outside click and Escape. Tabbing away leaves the list open over the next field.

If we leave it, keyboard users cover the next control with a stale menu.

Close the list on Tab as well as Escape.

**Fix:** Tab (and Escape) close the open list so focus can move to the next field without a stale overlay.

---

## Tests

### V08 — The list test would not catch dropping contact columns

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

The dashboard list test checks that the select was called with the shared list projection constant, and that the mock response includes email, phone, and LinkedIn. The mock always returns those fields. If someone removes the contact columns from the constant, the call still “matches” the constant, and the response assertions still pass.

If we leave it, a regression that undoes the card publish fix would not fail CI.

Assert that the projection string itself still contains the contact columns (or otherwise pin the expected select text independently of a soft mock).

**Fix:** The list test asserts the projection string still includes `email, phone, linkedin_url`, not only that select was called with the shared constant.

---

## Written guides

### V05 — The pre-launch script still asks for Review Summary on edit

**Severity:** Low. **Effort:** Small.
**Status:** Done.

One edit check correctly says there is no Review summary band. A later edit section still asks testers to verify that Review Summary stays open with Required chips.

If we leave it, manual QA fails for the wrong reason on the live one-page edit form.

Remove or rewrite the stale Review Summary check so the script has one expected edit layout.

**Fix:** Edit §11 now expects no Review summary band and looks for scroll-to-field / **To publish, add…** plus look-only Preview.

### V06 — Field-trim quotes the wrong empty-picture link

**Severity:** Low. **Effort:** Small.
**Status:** Done.

The field-trim note says the missing picture link is “Add on Profile”. The UI says “Add a picture on your profile”.

If we leave it, readers hunt for copy that is not on the screen.

Quote the exact UI string.

**Fix:** Field-trim quotes **Add a picture on your profile**.

### V07 — Workflow omits the contact method from publish, and still teaches the wizard

**Severity:** Medium. **Effort:** Small.
**Status:** Done.

This covers both workflow comments.

The opening publish checklist lists company, role, share link, names, résumé, and YouTube. It does not mention a visible email, phone, or LinkedIn, even though the field-trim decision and the API require one. Lower in the same doc, wizard-era **Edit** and **Step by step** sections still say Save returns to the dashboard and that a successful save leaves the page, which contradicts the live one-page edit behavior above.

If we leave it, readers treat a contactless page as publish-ready, and testers follow leave/save steps that no longer match the product.

Add the contact method to the publish set at the top. Mark or remove the wizard-era Create / Edit / Step by step sections so they cannot be read as current behavior.

**Fix:** Publish set includes a visible contact method. Wizard Create / Edit / Step by step (and related) sections are marked historical; After save matches the live footer.

### V12 — User guide says Publish appears with Preview

**Severity:** Low. **Effort:** Small.
**Status:** Done.

An earlier bullet correctly says Publish is always visible on create/draft (disabled until ready) and only Preview appears when the set is complete. Step 6 still says to use Preview / Publish “when they appear.”

If we leave it, candidates look for Publish to show up instead of noticing a disabled control and the **To publish, add…** line.

Reword step 6 so Publish is always there on create/draft, and only Preview is conditional.

**Fix:** Step 6 (and edit step 4) say Publish stays in the footer; only Preview is conditional.

### V13 — Planning docs still treat F35 (and related rows) as open

**Severity:** Low. **Effort:** Small.
**Status:** Done.

This covers the before-launch rollup and both backlog comments.

| Where | What it says now | What is true |
| --- | --- | --- |
| Before-launch open rollup | F35 is still in the open effort-4 list and sequence | F35 (one-page create/edit) is shipped; this spike is that layout. Move F35 to shipped, update the open count and weighted average (about 2.50), and drop it from the open sequence |
| Backlog F35-119 note | Create preview/publish “remains F41-127” | F41 is marked shipped. Say F41 shipped, or drop the outdated remains line |
| Backlog sprint table | F35 and F40 rows are not struck through; sequencing still points at them as next | Should/Could rows already say shipped. Strike the sprint rows and update the sequencing / F32 “at least F35” notes to match |

If we leave them, planning still counts finished layout and draft/publish work as open.

Bring each line in line with the shipped backlog rows.

**Fix:** Before-launch rollup is 20 open (≈ 2.50); F35 is shipped. Backlog F35 note and sprint rows for F35/F40 match shipped F41; next user-facing work is F38.

---

## Invalid

None. Every comment matched the code or the docs and needs a fix (or a deliberate product decision).

---

## Unclear

None. Every comment could be checked against the code or the docs.
