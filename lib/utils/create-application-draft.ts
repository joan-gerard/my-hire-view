/**
 * Local draft for `/admin/new` so refresh / navigation does not wipe progress
 * (F15-045). File selections are not persisted (browser File objects).
 *
 * Drafts are keyed by authenticated `user.id` only — never a shared fallback.
 */

import type { ApplicationCvType } from "@/lib/types/application";
import {
  isSlugSegmentOrder,
  SLUG_SEGMENT_ORDER_DEFAULT,
  type SlugSegmentOrder,
} from "@/lib/utils/slug-generate";

export const CREATE_APPLICATION_DRAFT_VERSION = 3 as const;

/** Drop drafts older than this so stale PII does not linger indefinitely. */
export const CREATE_APPLICATION_DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const STORAGE_PREFIX = "myhireview:create-application-draft:";

/** Matches CandidateFieldsSection keys without importing the client component. */
export type CreateApplicationDraftFieldKey =
  | "first_name"
  | "last_name"
  | "email"
  | "phone"
  | "location"
  | "portfolio_url"
  | "linkedin_url";

export type CreateApplicationDraftInclude = Record<
  CreateApplicationDraftFieldKey,
  boolean
>;

export type CreateApplicationDraft = {
  v: typeof CREATE_APPLICATION_DRAFT_VERSION;
  savedAt: string;
  company: string;
  role: string;
  slug: string;
  video_url: string;
  first_name: string;
  last_name: string;
  location: string;
  portfolio_url: string;
  linkedin_url: string;
  /**
   * Show/hide flags. Email and phone values are omitted from the draft.
   * First name, last name, location, portfolio, and LinkedIn are still saved
   * so create can restore them.
   */
  include: CreateApplicationDraftInclude;
  slugSegmentOrder: "company_role" | "role_company";
  slugManuallyEdited: boolean;
  showProfilePicture: boolean;
  /**
   * True when the user explicitly set show/hide picture (vs the default that
   * follows whether a live photo exists). Keeps a create draft when No is the
   * only change.
   */
  showProfilePictureUserChosen: boolean;
  cvMode: ApplicationCvType;
  /** True only when the user (or an explicit prior choice) picked the CV source. */
  cvModeUserChosen: boolean;
  selectedPrimaryId: string | null;
  use_original_cv_filename: boolean;
};

export type CreateApplicationDraftInput = Omit<
  CreateApplicationDraft,
  "v" | "savedAt"
> & {
  savedAt?: string;
};

/**
 * Build a per-user storage key. Returns null when `userId` is empty so callers
 * never share a `"local"` bucket across signed-in accounts.
 */
export function createApplicationDraftStorageKey(
  userId: string,
): string | null {
  const trimmed = userId.trim();
  if (!trimmed) return null;
  return `${STORAGE_PREFIX}${trimmed}`;
}

/** Resolve localStorage without throwing when access is denied. */
function getBrowserLocalStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isDraftFieldKey(key: string): key is CreateApplicationDraftFieldKey {
  return (
    key === "first_name" ||
    key === "last_name" ||
    key === "email" ||
    key === "phone" ||
    key === "location" ||
    key === "portfolio_url" ||
    key === "linkedin_url"
  );
}

const LEGACY_DRAFT_FIELD_KEYS = new Set([
  "first_name",
  "last_name",
  "location",
  "portfolio_url",
  "linkedin_url",
]);

function parseInclude(
  raw: unknown,
  version: number,
): CreateApplicationDraftInclude | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const include: CreateApplicationDraftInclude = {
    first_name: false,
    last_name: false,
    email: false,
    phone: false,
    location: false,
    portfolio_url: false,
    linkedin_url: false,
  };

  for (const key of Object.keys(include) as CreateApplicationDraftFieldKey[]) {
    if (typeof obj[key] === "boolean") {
      include[key] = obj[key];
      continue;
    }
    // v1/v2 drafts omit email/phone — default hidden until user sets them.
    if (version < 3 && (key === "email" || key === "phone")) {
      include[key] = false;
      continue;
    }
    return null;
  }

  for (const key of Object.keys(obj)) {
    if (version < 3 && LEGACY_DRAFT_FIELD_KEYS.has(key)) continue;
    if (!isDraftFieldKey(key)) return null;
  }
  return include;
}

function isCvMode(value: unknown): value is ApplicationCvType {
  return value === "primary" || value === "tailored";
}

function defaultIncludeFromValues(
  draft: Pick<
    CreateApplicationDraftInput,
    "first_name" | "last_name" | "location" | "portfolio_url" | "linkedin_url"
  >,
): CreateApplicationDraftInclude {
  return {
    first_name: draft.first_name.trim() !== "",
    last_name: draft.last_name.trim() !== "",
    // Email/phone values are not drafted; flags default off without a baseline.
    email: false,
    phone: false,
    location: draft.location.trim() !== "",
    portfolio_url: draft.portfolio_url.trim() !== "",
    linkedin_url: draft.linkedin_url.trim() !== "",
  };
}

function includeMatchesDefault(
  draft: CreateApplicationDraftInput,
  /**
   * Starting show/hide from the create form (Profile defaults). When set, an
   * untouched form that already differs from “on if the box has text” stays blank.
   */
  includeBaseline?: CreateApplicationDraftInclude,
): boolean {
  const expected = includeBaseline ?? defaultIncludeFromValues(draft);
  return (
    Object.keys(expected) as CreateApplicationDraftFieldKey[]
  ).every((key) => draft.include[key] === expected[key]);
}

/** Validate and normalize a parsed JSON value into a draft, or null. */
export function parseCreateApplicationDraft(
  raw: unknown,
  nowMs: number = Date.now(),
): CreateApplicationDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const version = obj.v;
  // Accept v1/v2 and migrate; require current fields on v3+.
  if (
    version !== 1 &&
    version !== 2 &&
    version !== CREATE_APPLICATION_DRAFT_VERSION
  ) {
    return null;
  }
  if (typeof obj.savedAt !== "string") return null;
  const savedAtMs = Date.parse(obj.savedAt);
  if (!Number.isFinite(savedAtMs)) return null;
  if (nowMs - savedAtMs > CREATE_APPLICATION_DRAFT_MAX_AGE_MS) return null;
  if (nowMs < savedAtMs - 60_000) return null; // clock skew / future junk

  const include = parseInclude(obj.include, version);
  if (!include) return null;

  const str = (key: string): string | null =>
    typeof obj[key] === "string" ? (obj[key] as string) : null;

  const company = str("company");
  const role = str("role");
  const slug = str("slug");
  const video_url = str("video_url");
  const first_name = str("first_name");
  const last_name = str("last_name");
  const location = str("location");
  const portfolio_url = str("portfolio_url");
  const linkedin_url = str("linkedin_url");
  // Legacy drafts may still carry email/phone strings — ignore (not restored).
  if (
    company === null ||
    role === null ||
    slug === null ||
    video_url === null ||
    first_name === null ||
    last_name === null ||
    location === null ||
    portfolio_url === null ||
    linkedin_url === null
  ) {
    return null;
  }

  if (typeof obj.slugManuallyEdited !== "boolean") return null;
  if (typeof obj.showProfilePicture !== "boolean") return null;
  if (typeof obj.use_original_cv_filename !== "boolean") return null;
  if (!isCvMode(obj.cvMode)) return null;
  if (
    obj.selectedPrimaryId !== null &&
    typeof obj.selectedPrimaryId !== "string"
  ) {
    return null;
  }

  let slugSegmentOrder: SlugSegmentOrder;
  if (isSlugSegmentOrder(obj.slugSegmentOrder)) {
    slugSegmentOrder = obj.slugSegmentOrder;
  } else if (version === 1 && obj.slugSegmentOrder === undefined) {
    // v1 drafts predated company/role order. Name-in-URL (`slugNamePosition`)
    // did not encode segment order — default to company then role.
    slugSegmentOrder = SLUG_SEGMENT_ORDER_DEFAULT;
  } else {
    return null;
  }

  let cvModeUserChosen: boolean;
  if (version >= 2) {
    if (typeof obj.cvModeUserChosen !== "boolean") return null;
    cvModeUserChosen = obj.cvModeUserChosen;
  } else {
    // v1 had no flag. Tailored in a saved draft was almost always an explicit
    // choice — preserve it so a late library load cannot flip back to primary.
    cvModeUserChosen = obj.cvMode === "tailored";
  }

  // Older drafts omit the flag; treat as not explicitly chosen.
  const showProfilePictureUserChosen =
    typeof obj.showProfilePictureUserChosen === "boolean"
      ? obj.showProfilePictureUserChosen
      : false;

  return {
    v: CREATE_APPLICATION_DRAFT_VERSION,
    savedAt: obj.savedAt,
    company,
    role,
    slug,
    video_url,
    first_name,
    last_name,
    location,
    portfolio_url,
    linkedin_url,
    include,
    slugSegmentOrder,
    slugManuallyEdited: obj.slugManuallyEdited,
    showProfilePicture: obj.showProfilePicture,
    showProfilePictureUserChosen,
    cvMode: obj.cvMode,
    cvModeUserChosen,
    selectedPrimaryId: obj.selectedPrimaryId,
    use_original_cv_filename: obj.use_original_cv_filename,
  };
}

/**
 * True when there is nothing worth restoring (avoid writing empty noise).
 * About you identity text is profile-owned and read-only on create, so
 * prefilled name/location/links alone are not progress. User-changed
 * include / picture / CV / role fields still count (aligned with leave
 * confirm).
 *
 * Pass `includeBaseline` from the create form’s starting show/hide (Profile
 * defaults) so Hidden-with-value does not count as progress on an untouched page.
 */
export function isCreateApplicationDraftBlank(
  draft: CreateApplicationDraftInput,
  includeBaseline?: CreateApplicationDraftInclude,
): boolean {
  // Ignore use_original_cv_filename: the form default is off, but older drafts
  // defaulted it on. That alone must not keep a profile-only leftover.
  const noCoreProgress =
    !draft.company.trim() &&
    !draft.role.trim() &&
    !draft.video_url.trim() &&
    !draft.cvModeUserChosen &&
    !draft.showProfilePictureUserChosen &&
    !draft.slugManuallyEdited &&
    draft.slugSegmentOrder === "company_role";

  // Names/links values are ignored; only show/hide include deltas count.
  const noAboutYouProgress = includeMatchesDefault(draft, includeBaseline);

  return noCoreProgress && noAboutYouProgress;
}

export function loadCreateApplicationDraft(
  storageKey: string,
  storage: Pick<Storage, "getItem" | "removeItem"> | null = getBrowserLocalStorage(),
  nowMs: number = Date.now(),
  includeBaseline?: CreateApplicationDraftInclude,
): CreateApplicationDraft | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const draft = parseCreateApplicationDraft(parsed, nowMs);
    if (!draft) {
      storage.removeItem(storageKey);
      return null;
    }
    // Drop profile-only / empty leftovers so leave confirm does not arm on open.
    if (isCreateApplicationDraftBlank(draft, includeBaseline)) {
      storage.removeItem(storageKey);
      return null;
    }
    return draft;
  } catch {
    try {
      storage.removeItem(storageKey);
    } catch {
      // ignore
    }
    return null;
  }
}

export function saveCreateApplicationDraft(
  storageKey: string,
  draft: CreateApplicationDraftInput,
  storage: Pick<Storage, "setItem" | "removeItem"> | null = getBrowserLocalStorage(),
  includeBaseline?: CreateApplicationDraftInclude,
): void {
  if (!storage) return;
  try {
    if (isCreateApplicationDraftBlank(draft, includeBaseline)) {
      storage.removeItem(storageKey);
      return;
    }
    const payload: CreateApplicationDraft = {
      v: CREATE_APPLICATION_DRAFT_VERSION,
      savedAt: draft.savedAt ?? new Date().toISOString(),
      company: draft.company,
      role: draft.role,
      slug: draft.slug,
      video_url: draft.video_url,
      first_name: draft.first_name,
      last_name: draft.last_name,
      location: draft.location,
      portfolio_url: draft.portfolio_url,
      linkedin_url: draft.linkedin_url,
      include: draft.include,
      slugSegmentOrder: draft.slugSegmentOrder,
      slugManuallyEdited: draft.slugManuallyEdited,
      showProfilePicture: draft.showProfilePicture,
      showProfilePictureUserChosen: draft.showProfilePictureUserChosen,
      cvMode: draft.cvMode,
      cvModeUserChosen: draft.cvModeUserChosen,
      selectedPrimaryId: draft.selectedPrimaryId,
      use_original_cv_filename: draft.use_original_cv_filename,
    };
    storage.setItem(storageKey, JSON.stringify(payload));
  } catch {
    // Quota / private mode — fail soft; form still works without persistence.
  }
}

export function clearCreateApplicationDraft(
  storageKey: string,
  storage: Pick<Storage, "removeItem"> | null = getBrowserLocalStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(storageKey);
  } catch {
    // ignore
  }
}
