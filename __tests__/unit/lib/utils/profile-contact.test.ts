import {
  applicationHasVisibleRecruiterContact,
  persistedDefaultShow,
  hasVisibleRecruiterContact,
  profileUpdateTouchesContactDefaults,
  resolveApplicationContactEmail,
  sameResolvedContactEmail,
} from "@/lib/utils/profile-contact";

describe("resolveApplicationContactEmail", () => {
  it("prefers contact_email when set", () => {
    expect(
      resolveApplicationContactEmail(
        { contact_email: "hire@example.com" },
        "account@example.com",
      ),
    ).toBe("hire@example.com");
  });

  it("falls back to the account email when contact_email is empty", () => {
    expect(
      resolveApplicationContactEmail(
        { contact_email: null },
        "account@example.com",
      ),
    ).toBe("account@example.com");
    expect(
      resolveApplicationContactEmail({}, "  account@example.com  "),
    ).toBe("account@example.com");
    expect(
      resolveApplicationContactEmail(null, "account@example.com"),
    ).toBe("account@example.com");
  });

  it("returns null when neither source has a value", () => {
    expect(resolveApplicationContactEmail({ contact_email: "  " }, "")).toBeNull();
    expect(resolveApplicationContactEmail(null, null)).toBeNull();
  });
});

describe("sameResolvedContactEmail", () => {
  it("treats a cleared field as the account email when nothing custom is saved", () => {
    expect(
      sameResolvedContactEmail("", null, "account@example.com"),
    ).toBe(true);
    expect(
      sameResolvedContactEmail("  ", "  ", "account@example.com"),
    ).toBe(true);
  });

  it("stays different when a custom email is cleared back to the account", () => {
    expect(
      sameResolvedContactEmail("", "hire@example.com", "account@example.com"),
    ).toBe(false);
  });
});

describe("profileUpdateTouchesContactDefaults", () => {
  it("ignores preference-only bodies", () => {
    const collapseOnly = { collapse_about_you: false };
    expect(profileUpdateTouchesContactDefaults(collapseOnly)).toBe(false);
  });

  it("matches contact values and default-show flags", () => {
    expect(profileUpdateTouchesContactDefaults({ phone: null })).toBe(true);
    expect(
      profileUpdateTouchesContactDefaults({ default_show_location: false }),
    ).toBe(true);
  });
});

describe("hasVisibleRecruiterContact", () => {
  it("accepts a shown email, phone, or LinkedIn", () => {
    expect(
      hasVisibleRecruiterContact({
        email: "a@b.com",
        phone: null,
        linkedin_url: null,
        showEmail: true,
        showPhone: false,
        showLinkedin: false,
      }),
    ).toBe(true);
    expect(
      hasVisibleRecruiterContact({
        email: null,
        phone: "+1 555",
        linkedin_url: null,
        showEmail: false,
        showPhone: true,
        showLinkedin: false,
      }),
    ).toBe(true);
    expect(
      hasVisibleRecruiterContact({
        email: null,
        phone: null,
        linkedin_url: "https://linkedin.com/in/x",
        showEmail: false,
        showPhone: false,
        showLinkedin: true,
      }),
    ).toBe(true);
  });

  it("rejects hidden or empty contact channels", () => {
    expect(
      hasVisibleRecruiterContact({
        email: "a@b.com",
        phone: "+1 555",
        linkedin_url: null,
        showEmail: false,
        showPhone: false,
        showLinkedin: false,
      }),
    ).toBe(false);
    expect(
      hasVisibleRecruiterContact({
        email: "",
        phone: "  ",
        linkedin_url: null,
        showEmail: true,
        showPhone: true,
        showLinkedin: true,
      }),
    ).toBe(false);
  });
});

describe("persistedDefaultShow", () => {
  it("saves off when the switch is forced Hidden", () => {
    expect(persistedDefaultShow(false, true)).toBe(false);
    expect(persistedDefaultShow(false, false)).toBe(false);
  });

  it("saves the person’s choice when the switch can change", () => {
    expect(persistedDefaultShow(true, true)).toBe(true);
    expect(persistedDefaultShow(true, false)).toBe(false);
  });
});

describe("applicationHasVisibleRecruiterContact", () => {
  it("treats stored values as visible", () => {
    expect(
      applicationHasVisibleRecruiterContact({
        email: null,
        phone: null,
        linkedin_url: "https://linkedin.com/in/x",
      }),
    ).toBe(true);
    expect(
      applicationHasVisibleRecruiterContact({
        email: null,
        phone: null,
        linkedin_url: null,
      }),
    ).toBe(false);
  });
});
