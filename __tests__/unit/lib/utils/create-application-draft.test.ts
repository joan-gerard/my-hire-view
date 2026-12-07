/**
 * Tests for /admin/new localStorage draft helpers (F15-045).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CREATE_APPLICATION_DRAFT_MAX_AGE_MS,
  CREATE_APPLICATION_DRAFT_VERSION,
  clearCreateApplicationDraft,
  createApplicationDraftStorageKey,
  isCreateApplicationDraftBlank,
  loadCreateApplicationDraft,
  parseCreateApplicationDraft,
  saveCreateApplicationDraft,
  type CreateApplicationDraft,
} from "@/lib/utils/create-application-draft";

function sampleDraft(
  overrides: Partial<CreateApplicationDraft> = {},
): CreateApplicationDraft {
  return {
    v: CREATE_APPLICATION_DRAFT_VERSION,
    savedAt: new Date().toISOString(),
    company: "Acme",
    role: "Engineer",
    slug: "acme-engineer",
    video_url: "https://youtu.be/abc",
    first_name: "Ada",
    last_name: "Lovelace",
    email: "",
    phone: "",
    location: "",
    portfolio_url: "",
    linkedin_url: "",
    include: {
      first_name: true,
      last_name: true,
      email: false,
      phone: false,
      location: false,
      portfolio_url: false,
      linkedin_url: false,
    },
    slugSegmentOrder: "company_role",
    slugManuallyEdited: false,
    showProfilePicture: true,
    showProfilePictureUserChosen: false,
    cvMode: "primary",
    cvModeUserChosen: false,
    selectedPrimaryId: "cv-1",
    use_original_cv_filename: false,
    ...overrides,
  };
}

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    _map: map,
  };
}

describe("createApplicationDraftStorageKey", () => {
  it("scopes keys by user id and refuses a shared fallback", () => {
    expect(createApplicationDraftStorageKey("abc123")).toBe(
      "myhireview:create-application-draft:abc123",
    );
    expect(createApplicationDraftStorageKey("  ")).toBeNull();
    expect(createApplicationDraftStorageKey("")).toBeNull();
  });
});

describe("parseCreateApplicationDraft", () => {
  it("accepts a valid v2 draft", () => {
    const draft = sampleDraft({
      cvMode: "tailored",
      selectedPrimaryId: null,
      cvModeUserChosen: true,
    });
    expect(parseCreateApplicationDraft(draft)?.cvModeUserChosen).toBe(true);
  });

  it("defaults omitted showProfilePictureUserChosen to false on v2 payloads", () => {
    const draft = { ...sampleDraft({ showProfilePictureUserChosen: true }) };
    delete (draft as { showProfilePictureUserChosen?: boolean })
      .showProfilePictureUserChosen;
    expect(
      parseCreateApplicationDraft(draft)?.showProfilePictureUserChosen,
    ).toBe(false);
  });

  it("migrates v1 tailored drafts as user-chosen and primary as automatic", () => {
    const v1Tailored = {
      ...sampleDraft({
        cvMode: "tailored",
        selectedPrimaryId: null,
        cvModeUserChosen: true,
      }),
      v: 1,
    };
    delete (v1Tailored as { cvModeUserChosen?: boolean }).cvModeUserChosen;
    const tailored = parseCreateApplicationDraft(v1Tailored);
    expect(tailored?.v).toBe(CREATE_APPLICATION_DRAFT_VERSION);
    expect(tailored?.cvModeUserChosen).toBe(true);

    const v1Primary = {
      ...sampleDraft({ cvMode: "primary", cvModeUserChosen: true }),
      v: 1,
    };
    delete (v1Primary as { cvModeUserChosen?: boolean }).cvModeUserChosen;
    expect(parseCreateApplicationDraft(v1Primary)?.cvModeUserChosen).toBe(
      false,
    );
  });

  it("migrates v1 drafts that omit slugSegmentOrder to company_role", () => {
    const v1 = {
      ...sampleDraft({ slugSegmentOrder: "role_company" }),
      v: 1,
    };
    delete (v1 as { slugSegmentOrder?: string }).slugSegmentOrder;
    const parsed = parseCreateApplicationDraft(v1);
    expect(parsed?.v).toBe(CREATE_APPLICATION_DRAFT_VERSION);
    expect(parsed?.slugSegmentOrder).toBe("company_role");
  });

  it("migrates v2 drafts without email/phone to empty contact fields", () => {
    const { email: _e, phone: _p, ...rest } = sampleDraft();
    const v2Include = {
      first_name: true,
      last_name: true,
      location: false,
      portfolio_url: false,
      linkedin_url: false,
    };
    const v2 = {
      ...rest,
      v: 2 as const,
      include: v2Include,
    };
    const parsed = parseCreateApplicationDraft(v2);
    expect(parsed?.v).toBe(CREATE_APPLICATION_DRAFT_VERSION);
    expect(parsed?.email).toBe("");
    expect(parsed?.phone).toBe("");
    expect(parsed?.include.email).toBe(false);
    expect(parsed?.include.phone).toBe(false);
  });

  it("rejects wrong version, corrupt include, expired, and future-dated drafts", () => {
    expect(
      parseCreateApplicationDraft({ ...sampleDraft(), v: 999 }),
    ).toBeNull();
    expect(
      parseCreateApplicationDraft({
        ...sampleDraft(),
        include: { first_name: true },
      }),
    ).toBeNull();
    const old = sampleDraft({
      savedAt: new Date(
        Date.now() - CREATE_APPLICATION_DRAFT_MAX_AGE_MS - 1,
      ).toISOString(),
    });
    expect(parseCreateApplicationDraft(old)).toBeNull();
    const future = sampleDraft({
      savedAt: new Date(Date.now() + 2 * 60_000).toISOString(),
    });
    expect(parseCreateApplicationDraft(future)).toBeNull();
  });
});

describe("isCreateApplicationDraftBlank", () => {
  it("treats a fully empty create form as blank", () => {
    expect(
      isCreateApplicationDraftBlank({
        company: "",
        role: "",
        slug: "",
        video_url: "",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        location: "",
        portfolio_url: "",
        linkedin_url: "",
        include: {
          first_name: false,
          last_name: false,
          email: false,
          phone: false,
          location: false,
          portfolio_url: false,
          linkedin_url: false,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: true,
        showProfilePictureUserChosen: false,
        cvMode: "primary",
        cvModeUserChosen: false,
        selectedPrimaryId: null,
        use_original_cv_filename: false,
      }),
    ).toBe(true);
  });

  it("treats empty create form as blank when showProfilePicture is false without an explicit choice", () => {
    expect(
      isCreateApplicationDraftBlank({
        company: "",
        role: "",
        slug: "",
        video_url: "",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        location: "",
        portfolio_url: "",
        linkedin_url: "",
        include: {
          first_name: false,
          last_name: false,
          email: false,
          phone: false,
          location: false,
          portfolio_url: false,
          linkedin_url: false,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: false,
        showProfilePictureUserChosen: false,
        cvMode: "primary",
        cvModeUserChosen: false,
        selectedPrimaryId: null,
        use_original_cv_filename: false,
      }),
    ).toBe(true);
  });

  it("keeps a draft when showProfilePicture No was explicitly chosen", () => {
    expect(
      isCreateApplicationDraftBlank({
        company: "",
        role: "",
        slug: "",
        video_url: "",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        location: "",
        portfolio_url: "",
        linkedin_url: "",
        include: {
          first_name: false,
          last_name: false,
          email: false,
          phone: false,
          location: false,
          portfolio_url: false,
          linkedin_url: false,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: false,
        showProfilePictureUserChosen: true,
        cvMode: "primary",
        cvModeUserChosen: false,
        selectedPrimaryId: null,
        use_original_cv_filename: false,
      }),
    ).toBe(false);
  });

  it("treats auto slug and automatic primary selection as blank", () => {
    expect(
      isCreateApplicationDraftBlank({
        company: "",
        role: "",
        slug: "acme-engineer-auto",
        video_url: "",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        location: "",
        portfolio_url: "",
        linkedin_url: "",
        include: {
          first_name: false,
          last_name: false,
          email: false,
          phone: false,
          location: false,
          portfolio_url: false,
          linkedin_url: false,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: true,
        showProfilePictureUserChosen: false,
        cvMode: "primary",
        cvModeUserChosen: false,
        selectedPrimaryId: "cv-auto",
        use_original_cv_filename: false,
      }),
    ).toBe(true);
  });

  it("ignores profile-prefilled About you text as blank", () => {
    expect(
      isCreateApplicationDraftBlank({
        company: "",
        role: "",
        slug: "",
        video_url: "",
        first_name: "Ada",
        last_name: "Lovelace",
        email: "",
        phone: "",
        location: "London",
        portfolio_url: "https://example.com",
        linkedin_url: "https://linkedin.com/in/ada",
        include: {
          first_name: true,
          last_name: true,
          email: false,
          phone: false,
          location: true,
          portfolio_url: true,
          linkedin_url: true,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: true,
        showProfilePictureUserChosen: false,
        cvMode: "primary",
        cvModeUserChosen: false,
        selectedPrimaryId: null,
        use_original_cv_filename: false,
      }),
    ).toBe(true);
  });

  it("keeps a draft when About you show/hide differs from the default", () => {
    expect(
      isCreateApplicationDraftBlank({
        company: "",
        role: "",
        slug: "",
        video_url: "",
        first_name: "Ada",
        last_name: "",
        email: "",
        phone: "",
        location: "London",
        portfolio_url: "",
        linkedin_url: "",
        include: {
          first_name: true,
          last_name: false,
          email: false,
          phone: false,
          location: false,
          portfolio_url: false,
          linkedin_url: false,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: true,
        showProfilePictureUserChosen: false,
        cvMode: "primary",
        cvModeUserChosen: false,
        selectedPrimaryId: null,
        use_original_cv_filename: false,
      }),
    ).toBe(false);
  });

  it("treats Profile Hidden-with-value as blank when includeBaseline matches", () => {
    const hiddenWithValue = {
      company: "",
      role: "",
      slug: "",
      video_url: "",
      first_name: "Ada",
      last_name: "Lovelace",
      email: "ada@example.com",
      phone: "+1 555 0100",
      location: "London",
      portfolio_url: "https://example.com",
      linkedin_url: "https://linkedin.com/in/ada",
      include: {
        first_name: true,
        last_name: true,
        email: false,
        phone: false,
        location: false,
        portfolio_url: false,
        linkedin_url: false,
      },
      slugSegmentOrder: "company_role" as const,
      slugManuallyEdited: false,
      showProfilePicture: true,
      showProfilePictureUserChosen: false,
      cvMode: "primary" as const,
      cvModeUserChosen: false,
      selectedPrimaryId: null,
      use_original_cv_filename: false,
    };
    const profileBaseline = {
      first_name: true,
      last_name: true,
      email: false,
      phone: false,
      location: false,
      portfolio_url: false,
      linkedin_url: false,
    };

    // Value-presence default would treat Hidden email/phone as progress.
    expect(isCreateApplicationDraftBlank(hiddenWithValue)).toBe(false);
    expect(
      isCreateApplicationDraftBlank(hiddenWithValue, profileBaseline),
    ).toBe(true);
    expect(
      isCreateApplicationDraftBlank(
        {
          ...hiddenWithValue,
          include: { ...hiddenWithValue.include, email: true },
        },
        profileBaseline,
      ),
    ).toBe(false);
  });

  it("keeps drafts with explicit CV choice", () => {
    expect(
      isCreateApplicationDraftBlank({
        company: "",
        role: "",
        slug: "",
        video_url: "",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        location: "",
        portfolio_url: "",
        linkedin_url: "",
        include: {
          first_name: false,
          last_name: false,
          email: false,
          phone: false,
          location: false,
          portfolio_url: false,
          linkedin_url: false,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: true,
        showProfilePictureUserChosen: false,
        cvMode: "tailored",
        cvModeUserChosen: true,
        selectedPrimaryId: null,
        use_original_cv_filename: false,
      }),
    ).toBe(false);

    // Auto-default tailored (empty library) with no other edits is still blank.
    expect(
      isCreateApplicationDraftBlank({
        company: "",
        role: "",
        slug: "",
        video_url: "",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        location: "",
        portfolio_url: "",
        linkedin_url: "",
        include: {
          first_name: false,
          last_name: false,
          email: false,
          phone: false,
          location: false,
          portfolio_url: false,
          linkedin_url: false,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: true,
        showProfilePictureUserChosen: false,
        cvMode: "tailored",
        cvModeUserChosen: false,
        selectedPrimaryId: null,
        use_original_cv_filename: false,
      }),
    ).toBe(true);
  });

  it("treats legacy Original name on as blank when nothing else changed", () => {
    expect(
      isCreateApplicationDraftBlank({
        company: "",
        role: "",
        slug: "",
        video_url: "",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        location: "",
        portfolio_url: "",
        linkedin_url: "",
        include: {
          first_name: false,
          last_name: false,
          email: false,
          phone: false,
          location: false,
          portfolio_url: false,
          linkedin_url: false,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: true,
        showProfilePictureUserChosen: false,
        cvMode: "primary",
        cvModeUserChosen: false,
        selectedPrimaryId: null,
        use_original_cv_filename: true,
      }),
    ).toBe(true);
  });

  it("keeps drafts with company", () => {
    expect(
      isCreateApplicationDraftBlank({
        company: "Acme",
        role: "",
        slug: "",
        video_url: "",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        location: "",
        portfolio_url: "",
        linkedin_url: "",
        include: {
          first_name: false,
          last_name: false,
          email: false,
          phone: false,
          location: false,
          portfolio_url: false,
          linkedin_url: false,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: true,
        showProfilePictureUserChosen: false,
        cvMode: "primary",
        cvModeUserChosen: false,
        selectedPrimaryId: null,
        use_original_cv_filename: false,
      }),
    ).toBe(false);
  });
});

describe("load/save/clearCreateApplicationDraft", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("round-trips through storage and clears blank payloads", () => {
    const storage = memoryStorage();
    const key = createApplicationDraftStorageKey("user-1");
    expect(key).not.toBeNull();
    saveCreateApplicationDraft(key!, sampleDraft(), storage);
    expect(loadCreateApplicationDraft(key!, storage)?.company).toBe("Acme");

    saveCreateApplicationDraft(
      key!,
      {
        company: "",
        role: "",
        slug: "",
        video_url: "",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        location: "",
        portfolio_url: "",
        linkedin_url: "",
        include: {
          first_name: false,
          last_name: false,
          email: false,
          phone: false,
          location: false,
          portfolio_url: false,
          linkedin_url: false,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: true,
        showProfilePictureUserChosen: false,
        cvMode: "primary",
        cvModeUserChosen: false,
        selectedPrimaryId: null,
        use_original_cv_filename: false,
      },
      storage,
    );
    expect(storage.getItem(key!)).toBeNull();

    // Legacy empty drafts defaulted Original name on — still drop on load.
    storage.setItem(
      key!,
      JSON.stringify({
        v: 3,
        savedAt: new Date().toISOString(),
        company: "",
        role: "",
        slug: "",
        video_url: "",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        location: "",
        portfolio_url: "",
        linkedin_url: "",
        include: {
          first_name: false,
          last_name: false,
          email: false,
          phone: false,
          location: false,
          portfolio_url: false,
          linkedin_url: false,
        },
        slugSegmentOrder: "company_role",
        slugManuallyEdited: false,
        showProfilePicture: true,
        showProfilePictureUserChosen: false,
        cvMode: "primary",
        cvModeUserChosen: false,
        selectedPrimaryId: null,
        use_original_cv_filename: true,
      }),
    );
    expect(loadCreateApplicationDraft(key!, storage)).toBeNull();
    expect(storage.getItem(key!)).toBeNull();

    saveCreateApplicationDraft(key!, sampleDraft(), storage);
    clearCreateApplicationDraft(key!, storage);
    expect(loadCreateApplicationDraft(key!, storage)).toBeNull();
  });

  it("removes corrupt JSON on load", () => {
    const key = createApplicationDraftStorageKey("user-2");
    expect(key).not.toBeNull();
    const storage = memoryStorage({ [key!]: "{not-json" });
    expect(loadCreateApplicationDraft(key!, storage)).toBeNull();
    expect(storage.getItem(key!)).toBeNull();
  });

  it("removes profile-only drafts on load so leave confirm stays quiet", () => {
    const key = createApplicationDraftStorageKey("user-3");
    expect(key).not.toBeNull();
    const profileOnly = sampleDraft({
      company: "",
      role: "",
      slug: "",
      video_url: "",
      first_name: "Ada",
      last_name: "Lovelace",
      location: "London",
      portfolio_url: "",
      linkedin_url: "",
      include: {
        first_name: true,
        last_name: true,
        email: false,
        phone: false,
        location: true,
        portfolio_url: false,
        linkedin_url: false,
      },
      selectedPrimaryId: null,
      cvModeUserChosen: false,
    });
    const storage = memoryStorage({
      [key!]: JSON.stringify(profileOnly),
    });
    expect(loadCreateApplicationDraft(key!, storage)).toBeNull();
    expect(storage.getItem(key!)).toBeNull();
  });

  it("does not persist or restore Hidden-with-value when includeBaseline matches", () => {
    const key = createApplicationDraftStorageKey("user-4");
    expect(key).not.toBeNull();
    const storage = memoryStorage();
    const profileBaseline = {
      first_name: true,
      last_name: true,
      email: false,
      phone: false,
      location: true,
      portfolio_url: false,
      linkedin_url: false,
    };
    const untouchedHiddenEmail = {
      company: "",
      role: "",
      slug: "",
      video_url: "",
      first_name: "Ada",
      last_name: "Lovelace",
      email: "ada@example.com",
      phone: "",
      location: "London",
      portfolio_url: "",
      linkedin_url: "",
      include: {
        first_name: true,
        last_name: true,
        email: false,
        phone: false,
        location: true,
        portfolio_url: false,
        linkedin_url: false,
      },
      slugSegmentOrder: "company_role" as const,
      slugManuallyEdited: false,
      showProfilePicture: true,
      showProfilePictureUserChosen: false,
      cvMode: "primary" as const,
      cvModeUserChosen: false,
      selectedPrimaryId: null,
      use_original_cv_filename: false,
    };

    saveCreateApplicationDraft(
      key!,
      untouchedHiddenEmail,
      storage,
      profileBaseline,
    );
    expect(storage.getItem(key!)).toBeNull();

    const storageWithStale = memoryStorage({
      [key!]: JSON.stringify(
        sampleDraft({
          ...untouchedHiddenEmail,
          savedAt: new Date().toISOString(),
        }),
      ),
    });
    expect(
      loadCreateApplicationDraft(
        key!,
        storageWithStale,
        Date.now(),
        profileBaseline,
      ),
    ).toBeNull();
    expect(storageWithStale.getItem(key!)).toBeNull();
  });
});
