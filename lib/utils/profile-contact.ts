/**
 * Resolve the recruiter-facing email from profile contact_email + Auth account email.
 * Applications snapshot this string (or null when hidden / unavailable).
 */

export type ProfileContactEmailSource = {
  contact_email?: string | null;
};

/** Profile PUT keys that set a recruiter contact value or a default-show flag. */
const PROFILE_CONTACT_GATE_KEYS = [
  "contact_email",
  "phone",
  "linkedin_url",
  "default_show_email",
  "default_show_phone",
  "default_show_profile_picture",
  "default_show_location",
  "default_show_linkedin",
  "default_show_portfolio",
] as const;

/**
 * True when this profile update includes a contact value or a default-show flag.
 * Preference-only bodies (for example collapse About you) stay outside the gate.
 */
export function profileUpdateTouchesContactDefaults(
  body: Partial<
    Record<(typeof PROFILE_CONTACT_GATE_KEYS)[number], unknown>
  >,
): boolean {
  return PROFILE_CONTACT_GATE_KEYS.some((key) => body[key] !== undefined);
}

/**
 * True when the live email field and the saved contact email resolve to the
 * same recruiter address (empty contact falls back to the account email).
 */
export function sameResolvedContactEmail(
  liveContactEmail: string | null | undefined,
  savedContactEmail: string | null | undefined,
  accountEmail: string | null | undefined,
): boolean {
  return (
    resolveApplicationContactEmail(
      { contact_email: liveContactEmail },
      accountEmail,
    ) ===
    resolveApplicationContactEmail(
      { contact_email: savedContactEmail },
      accountEmail,
    )
  );
}

/**
 * Effective contact email for applications / About you display.
 * Prefers the saved profile `contact_email`; falls back to the Auth account email.
 */
export function resolveApplicationContactEmail(
  profile: ProfileContactEmailSource | null | undefined,
  accountEmail: string | null | undefined,
): string | null {
  const contact = profile?.contact_email?.trim() ?? "";
  if (contact) return contact;
  const account = accountEmail?.trim() ?? "";
  return account || null;
}

/** True when a non-empty string is present. */
export function hasContactValue(value: string | null | undefined): boolean {
  return Boolean(value?.trim());
}

/**
 * Channels recruiters can use to reach a candidate (portfolio is not enough).
 * `show*` is the Visible toggle / default_show flag for that channel.
 */
export type RecruiterContactVisibility = {
  email?: string | null;
  phone?: string | null;
  linkedin_url?: string | null;
  showEmail: boolean;
  showPhone: boolean;
  showLinkedin: boolean;
};

/** Short footer / publish-blocker label. */
export const RECRUITER_CONTACT_BLOCKER_NAME = "Contact method";

/** Publish footer note (“To publish, add …”). */
export const RECRUITER_CONTACT_PUBLISH_NOTE =
  "a way to reach you (email, phone, or LinkedIn)";

/** Inline warning on create/edit About you. */
export const RECRUITER_CONTACT_APPLICATION_WARNING =
  "Recruiters need a way to reach you. Show email, phone, or LinkedIn on this page — or add a missing value on Edit profile.";

/** Inline warning + save gate on Profile defaults. */
export const RECRUITER_CONTACT_PROFILE_WARNING =
  "New applications need at least one visible contact method by default (email, phone, or LinkedIn). Turn one Visible, or add the missing value.";

/**
 * True when at least one of email, phone, or LinkedIn is both filled and shown.
 */
export function hasVisibleRecruiterContact(
  channels: RecruiterContactVisibility,
): boolean {
  if (channels.showEmail && hasContactValue(channels.email)) return true;
  if (channels.showPhone && hasContactValue(channels.phone)) return true;
  if (channels.showLinkedin && hasContactValue(channels.linkedin_url)) {
    return true;
  }
  return false;
}

/**
 * Value to persist for a Profile “show on new applications” switch.
 * When the control is forced Hidden (nothing valid to show), save off so the
 * stored default matches what the person saw.
 */
export function persistedDefaultShow(available: boolean, checked: boolean): boolean {
  return available && checked;
}

/**
 * Applications store null for hidden fields, so a non-empty stored value means
 * that channel is visible on the public page.
 */
export function applicationHasVisibleRecruiterContact(app: {
  email?: string | null;
  phone?: string | null;
  linkedin_url?: string | null;
}): boolean {
  return hasVisibleRecruiterContact({
    email: app.email,
    phone: app.phone,
    linkedin_url: app.linkedin_url,
    showEmail: true,
    showPhone: true,
    showLinkedin: true,
  });
}
