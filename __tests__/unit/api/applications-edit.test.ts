/**
 * Tests for PUT /api/applications and GET /api/applications/by-id/[id]
 * — flow #5 (Edit application).
 *
 * PUT covers:
 * - Happy path: ownership check passes → updates row → 200.
 * - Schema validation (UUID id, strict keys).
 * - Old tailored CV deleted from R2 only after a successful update.
 * - Primary CVs are not deleted from R2 when switching away.
 * - Filename-only PUT on primary apps preserves existing primary_cv_id (B2-006).
 * - 404 when application not found or belongs to another user.
 * - Slug collision → 409; other DB update errors → 400.
 * - Auth / rate-limit guards; unexpected errors → 500.
 * - Archive sets status + archived_at.
 *
 * GET by-id covers:
 * - Returns 200 + application data (incl. cv_exists) for the owner.
 * - Attaches profile_picture_url when show_profile_picture is true (F16 draft preview).
 * - Returns 404 when not found or not owned.
 * - Returns 401 for unauthenticated requests.
 * - Returns 400 for invalid UUID; 429 when rate limited.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { authOk, authUnauthorized } from "../../helpers/auth-mock";

const {
  mockWithAuth,
  mockCreateClient,
  mockCheckRateLimit,
  mockDeleteCvIfOurs,
  mockCheckCvObjectExists,
  mockIsOwnedTailoredCvUrl,
  mockGetCvObjectKeyFromPublicUrl,
  mockToCanonicalCvPublicUrl,
  mockValidateSlugForApplication,
  SLUG_COLLISION_USER_MESSAGE,
} = vi.hoisted(() => ({
  mockWithAuth: vi.fn(),
  mockCreateClient: vi.fn(),
  mockCheckRateLimit: vi.fn(),
  mockDeleteCvIfOurs: vi.fn(),
  mockCheckCvObjectExists: vi.fn(),
  mockIsOwnedTailoredCvUrl: vi.fn().mockReturnValue(true),
  mockGetCvObjectKeyFromPublicUrl: vi.fn(
    (url: string | null | undefined) =>
      typeof url === "string" && url.length > 0 ? `key:${url}` : null,
  ),
  mockToCanonicalCvPublicUrl: vi.fn(
    (url: string | null | undefined) =>
      typeof url === "string" && url.length > 0 ? url : null,
  ),
  mockValidateSlugForApplication: vi.fn(),
  SLUG_COLLISION_USER_MESSAGE:
    "You already have an application with this slug. Change the text slightly or pick another slug.",
}));

vi.mock("@/lib/api/with-auth", () => ({ withAuth: mockWithAuth }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mockCreateClient }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mockCheckRateLimit,
  DEFAULT_API_RATE_LIMIT: { limit: 60, windowMs: 60_000 },
  rateLimit429: vi.fn().mockReturnValue(
    new Response(JSON.stringify({ error: "Too many requests" }), {
      status: 429,
    }),
  ),
}));
vi.mock("@/lib/utils/cv-storage", () => ({
  deleteCvIfOurs: mockDeleteCvIfOurs,
  deleteApplicationCvIfTailored: mockDeleteCvIfOurs,
  checkCvObjectExists: mockCheckCvObjectExists,
  isOwnedTailoredCvUrl: mockIsOwnedTailoredCvUrl,
  getCvObjectKeyFromPublicUrl: mockGetCvObjectKeyFromPublicUrl,
  toCanonicalCvPublicUrl: mockToCanonicalCvPublicUrl,
}));
vi.mock("@/lib/utils/slug", () => ({
  SLUG_COLLISION_USER_MESSAGE,
  validateSlugForApplication: mockValidateSlugForApplication,
}));

import { PUT } from "@/app/api/applications/route";
import { GET as getById } from "@/app/api/applications/by-id/[id]/route";
import {
  ok,
  okWithCount,
  dbError,
  makeSupabaseClient,
} from "../../helpers/supabase-mock";

const MOCK_USER = { id: "user-abc" };
const APP_ID = "22222222-2222-4222-8222-222222222222";
const PRIMARY_CV_ID = "33333333-3333-4333-8333-333333333333";

const EXISTING_APP = {
  id: APP_ID,
  user_id: MOCK_USER.id,
  company: "Volvo",
  role: "Engineer",
  slug: "volvo-engineer",
  cv_url: "https://r2.example.com/old-cv.pdf",
  cv_type: "tailored",
  video_url: "https://youtube.com/watch?v=old",
  first_name: "Joan",
  last_name: "Gerard",
  email: "joan@example.com",
  phone: null as string | null,
  linkedin_url: null as string | null,
  primary_cv_id: null as string | null,
  status: "active",
};

function ownershipRow(
  overrides: Partial<{
    user_id: string;
    company: string;
    role: string;
    slug: string;
    cv_url: string | null;
    video_url: string;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    phone: string | null;
    linkedin_url: string | null;
    cv_type: string;
    primary_cv_id: string | null;
    status: string;
  }> = {},
) {
  return {
    user_id: MOCK_USER.id,
    company: EXISTING_APP.company,
    role: EXISTING_APP.role,
    slug: EXISTING_APP.slug,
    cv_url: EXISTING_APP.cv_url,
    video_url: EXISTING_APP.video_url,
    first_name: EXISTING_APP.first_name,
    last_name: EXISTING_APP.last_name,
    email: EXISTING_APP.email,
    phone: EXISTING_APP.phone,
    linkedin_url: EXISTING_APP.linkedin_url,
    cv_type: "tailored",
    primary_cv_id: null as string | null,
    status: "active",
    ...overrides,
  };
}

function makePutRequest(body: object): NextRequest {
  return new NextRequest("http://localhost/api/applications", {
    method: "PUT",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

function makeGetRequest(): NextRequest {
  return new NextRequest(`http://localhost/api/applications/by-id/${APP_ID}`, {
    method: "GET",
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockWithAuth.mockResolvedValue(authOk(MOCK_USER));
  mockIsOwnedTailoredCvUrl.mockReturnValue(true);
  mockValidateSlugForApplication.mockResolvedValue({ ok: true });
  mockCheckRateLimit.mockReturnValue({
    success: true,
    remaining: 59,
    resetAt: Date.now() + 60_000,
  });
  mockDeleteCvIfOurs.mockResolvedValue(undefined);
  mockCheckCvObjectExists.mockResolvedValue(true);
});

describe("PUT /api/applications", () => {
  it("returns 200 with the updated application on success", async () => {
    const updatedApp = { ...EXISTING_APP, company: "Scania" };
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(ownershipRow()), ok(updatedApp)]),
    );

    const response = await PUT(
      makePutRequest({ id: APP_ID, company: "Scania" }),
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toMatchObject({ company: "Scania" });
  });

  it("returns 400 for unrecognized keys (mass-assignment blocked by schema)", async () => {
    const response = await PUT(
      makePutRequest({
        id: APP_ID,
        company: "Scania",
        user_id: "attacker",
        view_count: 99999,
      }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toMatch(/unrecognized key/i);
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it("returns 400 when id is not a UUID", async () => {
    const response = await PUT(
      makePutRequest({ id: "app-42", company: "Scania" }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toMatch(/UUID/i);
  });

  it("returns 404 when the application does not exist", async () => {
    mockCreateClient.mockResolvedValue(makeSupabaseClient([ok(null)]));

    const response = await PUT(
      makePutRequest({ id: APP_ID, company: "X" }),
    );
    expect(response.status).toBe(404);
    const json = await response.json();
    expect(json.error).toContain("unauthorized");
  });

  it("returns 404 when the application belongs to another user", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(ownershipRow({ user_id: "other-user" }))]),
    );

    const response = await PUT(
      makePutRequest({ id: APP_ID, company: "X" }),
    );
    expect(response.status).toBe(404);
  });

  it("deletes the old tailored CV from R2 only after a successful update", async () => {
    const newCvUrl = "https://r2.example.com/new-cv.pdf";
    const callOrder: string[] = [];
    mockDeleteCvIfOurs.mockImplementation(async () => {
      callOrder.push("delete");
    });

    const client = makeSupabaseClient([
      ok(ownershipRow()),
      okWithCount(null, 0),
      ok([]),
      ok({ ...EXISTING_APP, cv_url: newCvUrl }),
    ]);
    const originalFrom = client.from as (
      table: string,
    ) => ReturnType<typeof ok>;
    client.from = vi.fn((table: string) => {
      const chain = originalFrom(table);
      const originalUpdate = chain.update as (payload: unknown) => unknown;
      chain.update = vi.fn((payload: unknown) => {
        callOrder.push("update");
        return originalUpdate(payload);
      });
      return chain;
    }) as typeof client.from;
    mockCreateClient.mockResolvedValue(client);

    await PUT(makePutRequest({ id: APP_ID, cv_url: newCvUrl }));
    expect(mockDeleteCvIfOurs).toHaveBeenCalledWith(
      EXISTING_APP.cv_url,
      "tailored",
      MOCK_USER.id,
      { onError: "log" },
    );
    expect(callOrder.indexOf("update")).toBeLessThan(
      callOrder.indexOf("delete"),
    );
  });

  it("does not delete R2 when the DB update fails after a CV change", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(ownershipRow()),
        okWithCount(null, 0),
        ok([]),
        dbError("Update failed"),
      ]),
    );

    const response = await PUT(
      makePutRequest({
        id: APP_ID,
        cv_url: "https://r2.example.com/new-cv.pdf",
      }),
    );
    expect(response.status).toBe(400);
    expect(mockDeleteCvIfOurs).not.toHaveBeenCalled();
  });

  it("does not delete R2 when leaving a primary CV (deleteApplicationCvIfTailored no-ops)", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(ownershipRow({ cv_type: "primary", primary_cv_id: PRIMARY_CV_ID })),
        ok({
          url: "https://r2.example.com/cvs/user-abc/primary/cv-2.pdf",
          filename: "primary2.pdf",
        }),
        ok({
          ...EXISTING_APP,
          cv_type: "primary",
          cv_url: "https://r2.example.com/cvs/user-abc/primary/cv-2.pdf",
        }),
      ]),
    );

    await PUT(
      makePutRequest({
        id: APP_ID,
        cv_type: "primary",
        primary_cv_id: PRIMARY_CV_ID,
      }),
    );
    expect(mockDeleteCvIfOurs).toHaveBeenCalledWith(
      EXISTING_APP.cv_url,
      "primary",
      MOCK_USER.id,
      { onError: "log" },
    );
  });

  it("allows filename-only PUT on a primary CV app without primary_cv_id (B2-006)", async () => {
    const primaryUrl =
      "https://r2.example.com/cvs/user-abc/primary/cv-1.pdf";
    const updatedApp = {
      ...EXISTING_APP,
      cv_type: "primary",
      primary_cv_id: PRIMARY_CV_ID,
      cv_url: primaryUrl,
      cv_filename: "Recruiter-Friendly.pdf",
    };

    const client = makeSupabaseClient([
      ok(
        ownershipRow({
          cv_type: "primary",
          primary_cv_id: PRIMARY_CV_ID,
          cv_url: primaryUrl,
        }),
      ),
      ok(updatedApp),
    ]);
    const updateSpy = vi.fn();
    const originalFrom = client.from as (table: string) => {
      update: (payload: unknown) => unknown;
    };
    client.from = vi.fn((table: string) => {
      const chain = originalFrom(table);
      const originalUpdate = chain.update.bind(chain);
      chain.update = vi.fn((payload: unknown) => {
        updateSpy(payload);
        return originalUpdate(payload);
      });
      return chain;
    }) as typeof client.from;
    mockCreateClient.mockResolvedValue(client);

    const response = await PUT(
      makePutRequest({
        id: APP_ID,
        cv_filename: "Recruiter-Friendly.pdf",
      }),
    );
    expect(response.status).toBe(200);
    expect(updateSpy).toHaveBeenCalledWith({
      cv_filename: "Recruiter-Friendly.pdf",
    });
    expect(mockDeleteCvIfOurs).not.toHaveBeenCalled();
  });

  it("reuses existing primary_cv_id when switching filename with cv_type primary (B2-006)", async () => {
    const primaryUrl =
      "https://r2.example.com/cvs/user-abc/primary/cv-1.pdf";
    const updatedApp = {
      ...EXISTING_APP,
      cv_type: "primary",
      primary_cv_id: PRIMARY_CV_ID,
      cv_url: primaryUrl,
      cv_filename: "Custom-Name.pdf",
    };

    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(
          ownershipRow({
            cv_type: "primary",
            primary_cv_id: PRIMARY_CV_ID,
            cv_url: primaryUrl,
          }),
        ),
        ok({ url: primaryUrl, filename: "library-name.pdf" }),
        ok(updatedApp),
      ]),
    );

    const response = await PUT(
      makePutRequest({
        id: APP_ID,
        cv_type: "primary",
        cv_filename: "Custom-Name.pdf",
      }),
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toMatchObject({
      primary_cv_id: PRIMARY_CV_ID,
      cv_filename: "Custom-Name.pdf",
    });
  });

  it("does NOT delete the CV when cv_url is unchanged", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(ownershipRow()),
        okWithCount(null, 0),
        ok([]),
        ok(EXISTING_APP),
      ]),
    );

    await PUT(
      makePutRequest({ id: APP_ID, cv_url: EXISTING_APP.cv_url }),
    );
    expect(mockDeleteCvIfOurs).not.toHaveBeenCalled();
  });

  it("returns 400 when the new tailored cv_url is not a caller-owned tailored upload", async () => {
    mockIsOwnedTailoredCvUrl.mockReturnValue(false);
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(ownershipRow())]),
    );

    const response = await PUT(
      makePutRequest({
        id: APP_ID,
        cv_url: "https://r2.example.com/cvs/other-user/tailored/x.pdf",
      }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toBe(
      "CV URL must be a tailored upload you created for this application",
    );
    expect(mockDeleteCvIfOurs).not.toHaveBeenCalled();
  });

  it("returns 409 when tailored cv_url is already used by another application", async () => {
    const sharedUrl =
      "https://r2.example.com/cvs/user-abc/tailored/shared.pdf";
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(ownershipRow()), okWithCount(null, 1)]),
    );

    const response = await PUT(
      makePutRequest({
        id: APP_ID,
        cv_url: sharedUrl,
      }),
    );
    expect(response.status).toBe(409);
    const json = await response.json();
    expect(json.error).toBe(
      "This tailored CV is already used by another application",
    );
    expect(mockDeleteCvIfOurs).not.toHaveBeenCalled();
  });

  it("returns 409 when a URL-equivalent tailored CV is found via keyset scan", async () => {
    const requestedUrl =
      "https://r2.example.com/cvs/user-abc/tailored/shared.pdf";
    const legacyVariant =
      "https://r2.example.com/cvs/user-abc/tailored/shared.pdf?download=1";
    mockGetCvObjectKeyFromPublicUrl.mockImplementation((url) => {
      if (typeof url !== "string" || url.length === 0) return null;
      return `key:${url.split("?")[0]}`;
    });
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(ownershipRow()),
        okWithCount(null, 0),
        ok([{ id: "other-app", cv_url: legacyVariant }]),
      ]),
    );

    const response = await PUT(
      makePutRequest({
        id: APP_ID,
        cv_url: requestedUrl,
      }),
    );
    expect(response.status).toBe(409);
    const json = await response.json();
    expect(json.error).toBe(
      "This tailored CV is already used by another application",
    );
    expect(mockDeleteCvIfOurs).not.toHaveBeenCalled();
  });

  it("returns 409 when validateSlugForApplication reports a collision", async () => {
    mockValidateSlugForApplication.mockResolvedValue({
      ok: false,
      error: SLUG_COLLISION_USER_MESSAGE,
    });

    const response = await PUT(
      makePutRequest({ id: APP_ID, slug: "taken-slug" }),
    );
    expect(response.status).toBe(409);
    const json = await response.json();
    expect(json.error).toBe(SLUG_COLLISION_USER_MESSAGE);
    expect(mockValidateSlugForApplication).toHaveBeenCalledWith(
      "taken-slug",
      MOCK_USER.id,
      APP_ID,
    );
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it("returns 409 when the DB unique constraint fails", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(ownershipRow()),
        dbError("duplicate key value", "23505"),
      ]),
    );

    const response = await PUT(
      makePutRequest({ id: APP_ID, company: "X" }),
    );
    expect(response.status).toBe(409);
    const json = await response.json();
    expect(json.error).toBe(SLUG_COLLISION_USER_MESSAGE);
  });

  it("returns 400 when the DB update fails for a non-unique reason", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(ownershipRow()), dbError("Update failed")]),
    );

    const response = await PUT(makePutRequest({ id: APP_ID, company: "X" }));
    expect(response.status).toBe(400);
  });

  it("rejects publishing an incomplete draft (F40)", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(
          ownershipRow({
            status: "draft",
            cv_url: null,
            video_url: "",
            first_name: null,
            last_name: null,
          }),
        ),
      ]),
    );

    const response = await PUT(
      makePutRequest({ id: APP_ID, status: "active" }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toMatch(/Required before publishing/);
    expect(json.error).toMatch(/Your résumé/);
    expect(json.error).toMatch(/YouTube intro/);
  });

  it("rejects a live save when the résumé file is confirmed missing", async () => {
    mockCheckCvObjectExists.mockResolvedValueOnce(false);
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(ownershipRow()), ok(EXISTING_APP)]),
    );

    const response = await PUT(
      makePutRequest({ id: APP_ID, company: "Scania" }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toMatch(/Your résumé/);
  });

  it("rejects live save when no visible recruiter contact remains", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(
          ownershipRow({
            email: null,
            phone: null,
            linkedin_url: null,
          }),
        ),
      ]),
    );

    const response = await PUT(
      makePutRequest({
        id: APP_ID,
        email: null,
        phone: null,
        linkedin_url: null,
      }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toMatch(/Contact method/);
  });

  it("sets status archived on archive", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(ownershipRow()),
        ok({
          ...EXISTING_APP,
          status: "archived",
          archived_at: "2026-07-27T12:00:00.000Z",
        }),
      ]),
    );

    const response = await PUT(
      makePutRequest({ id: APP_ID, status: "archived" }),
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data.status).toBe("archived");
  });

  it("returns 429 when rate limited", async () => {
    mockCheckRateLimit.mockReturnValue({
      success: false,
      remaining: 0,
      resetAt: Date.now() + 30_000,
    });

    const response = await PUT(makePutRequest({ id: APP_ID }));
    expect(response.status).toBe(429);
  });

  it("returns 401 when not authenticated", async () => {
    mockWithAuth.mockResolvedValue(authUnauthorized());

    const response = await PUT(makePutRequest({ id: APP_ID }));
    expect(response.status).toBe(401);
  });

  it("returns 500 when an unexpected error occurs after auth", async () => {
    mockCreateClient.mockRejectedValue(new Error("supabase down"));

    const response = await PUT(makePutRequest({ id: APP_ID, company: "X" }));
    expect(response.status).toBe(500);
    const json = await response.json();
    expect(json.error).toBe("Failed to update application");
  });
});

describe("GET /api/applications/by-id/[id]", () => {
  it("returns 200 with the application data (cv_exists included)", async () => {
    mockCheckCvObjectExists.mockResolvedValue(true);
    mockCreateClient.mockResolvedValue(makeSupabaseClient([ok(EXISTING_APP)]));

    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: APP_ID }),
    });
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toMatchObject({
      id: APP_ID,
      slug: "volvo-engineer",
      profile_picture_url: null,
    });
    expect(json.data.cv_exists).toBe(true);
  });

  it("attaches cache-busted profile_picture_url when show_profile_picture is true", async () => {
    mockCheckCvObjectExists.mockResolvedValue(true);
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok({ ...EXISTING_APP, show_profile_picture: true }),
        ok({
          profile_picture_url: "https://example.supabase.co/storage/v1/object/public/profile-pictures/user/avatar.jpg",
          updated_at: "2026-01-02T00:00:00.000Z",
        }),
      ]),
    );

    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: APP_ID }),
    });
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data.profile_picture_url).toBe(
      "https://example.supabase.co/storage/v1/object/public/profile-pictures/user/avatar.jpg?v=2026-01-02T00%3A00%3A00.000Z",
    );
  });

  it("returns 500 when the profile lookup fails (does not silently drop the avatar)", async () => {
    mockCheckCvObjectExists.mockResolvedValue(true);
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok({ ...EXISTING_APP, show_profile_picture: true }),
        dbError("profiles unavailable"),
      ]),
    );

    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: APP_ID }),
    });
    expect(response.status).toBe(500);
    const json = await response.json();
    expect(json.error).toBe("Failed to fetch application");
  });

  it("returns null profile_picture_url when show_profile_picture is true but no profile row exists", async () => {
    mockCheckCvObjectExists.mockResolvedValue(true);
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok({ ...EXISTING_APP, show_profile_picture: true }),
        ok(null),
      ]),
    );

    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: APP_ID }),
    });
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data.profile_picture_url).toBeNull();
  });

  it("returns cv_exists:false when the CV file is missing", async () => {
    mockCheckCvObjectExists.mockResolvedValue(false);
    mockCreateClient.mockResolvedValue(makeSupabaseClient([ok(EXISTING_APP)]));

    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: APP_ID }),
    });
    const json = await response.json();
    expect(json.data.cv_exists).toBe(false);
  });

  it("omits cv_exists when the URL is outside our R2 public base", async () => {
    mockCheckCvObjectExists.mockResolvedValue(undefined);
    mockCreateClient.mockResolvedValue(makeSupabaseClient([ok(EXISTING_APP)]));

    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: APP_ID }),
    });
    const json = await response.json();
    expect(json.data).toMatchObject({ id: APP_ID, cv_url: EXISTING_APP.cv_url });
    expect(json.data.cv_exists).toBeUndefined();
  });

  it("returns 404 when the application is not found or not owned by user", async () => {
    mockCreateClient.mockResolvedValue(makeSupabaseClient([ok(null)]));

    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: APP_ID }),
    });
    expect(response.status).toBe(404);
  });

  it("returns 404 when the DB returns an error", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([dbError("Not found")]),
    );

    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: APP_ID }),
    });
    expect(response.status).toBe(404);
  });

  it("returns 401 when not authenticated", async () => {
    mockWithAuth.mockResolvedValue(authUnauthorized());

    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: APP_ID }),
    });
    expect(response.status).toBe(401);
  });

  it("returns 400 when id is not a valid UUID", async () => {
    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: "not-a-uuid" }),
    });
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toBe("Application ID must be a valid UUID");
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it("returns 429 when rate limited", async () => {
    mockCheckRateLimit.mockReturnValue({
      success: false,
      remaining: 0,
      resetAt: Date.now() + 30_000,
    });

    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: APP_ID }),
    });
    expect(response.status).toBe(429);
    expect(mockWithAuth).not.toHaveBeenCalled();
  });

  it("returns 500 when an unexpected error occurs after auth", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockCreateClient.mockRejectedValue(new Error("supabase down"));

    const response = await getById(makeGetRequest(), {
      params: Promise.resolve({ id: APP_ID }),
    });
    expect(response.status).toBe(500);
    const json = await response.json();
    expect(json.error).toBe("Failed to fetch application");
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
