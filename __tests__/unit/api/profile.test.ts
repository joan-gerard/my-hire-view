/**
 * Tests for /api/profile — flow #3 (Profile read and update).
 *
 * GET  — returns existing profile or 404 when missing (read-only; no insert),
 *        enforces rate limiting, rejects unauthenticated callers.
 * PUT  — upserts profile (creates on first save; seeds names/public_id from
 *        Auth metadata when the row is missing so picture-only first save works),
 *        syncs Auth user_metadata names (and repairs stale Auth on same-name
 *        save — F12-031), validates URL fields, enforces rate limiting, rejects
 *        unauthenticated callers.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { authOk, authUnauthorized } from "../../helpers/auth-mock";

const {
  mockWithAuth,
  mockCreateClient,
  mockCheckRateLimit,
  mockDeleteProfilePicture,
  mockRemoveOther,
  mockTryAcquirePictureSlot,
  mockReleasePictureSlot,
} = vi.hoisted(() => ({
  mockWithAuth: vi.fn(),
  mockCreateClient: vi.fn(),
  mockCheckRateLimit: vi.fn(),
  mockDeleteProfilePicture: vi.fn(),
  mockRemoveOther: vi.fn(),
  mockTryAcquirePictureSlot: vi.fn(),
  mockReleasePictureSlot: vi.fn(),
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
  tryAcquireUserProfilePictureSlot: mockTryAcquirePictureSlot,
  releaseUserProfilePictureSlot: mockReleasePictureSlot,
}));
vi.mock("@/lib/utils/profile-picture-storage", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/utils/profile-picture-storage")>();
  return {
    ...actual,
    deleteProfilePictureIfOurs: mockDeleteProfilePicture,
    removeOtherProfilePicturesInFolder: mockRemoveOther,
  };
});

import { GET, PUT } from "@/app/api/profile/route";
import { ok, dbError, makeSupabaseClient } from "../../helpers/supabase-mock";

const MOCK_USER = { id: "user-123", email: "jane@example.com" };
const EXISTING_PROFILE = {
  user_id: "user-123",
  public_id: "k7x2m9ab",
  first_name: "Jane",
  last_name: "Doe",
  location: "Stockholm",
  portfolio_url: null,
  linkedin_url: null,
  profile_picture_url: null,
  contact_email: "jane@example.com",
  phone: null,
  default_show_email: true,
  default_show_phone: true,
  default_show_linkedin: true,
};

function makeGetRequest(): NextRequest {
  return new NextRequest("http://localhost/api/profile", { method: "GET" });
}

function makePutRequest(body: object): NextRequest {
  return new NextRequest("http://localhost/api/profile", {
    method: "PUT",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
  mockWithAuth.mockResolvedValue(authOk(MOCK_USER));
  mockCheckRateLimit.mockReturnValue({
    success: true,
    remaining: 59,
    resetAt: Date.now() + 60_000,
  });
  mockDeleteProfilePicture.mockResolvedValue({ ok: true });
  mockRemoveOther.mockResolvedValue({ ok: true });
  mockTryAcquirePictureSlot.mockReturnValue(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/profile", () => {
  it("returns 200 with the existing profile", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(EXISTING_PROFILE)]),
    );

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toMatchObject({ user_id: "user-123", first_name: "Jane" });
  });

  it("returns 404 when no profile row exists (PGRST116)", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([dbError("No rows found", "PGRST116")]),
    );

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(404);
    const json = await response.json();
    expect(json.error).toBe("Profile not found");
  });

  it("returns 500 for unexpected DB errors", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([dbError("Internal DB error")]),
    );

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(500);
    const json = await response.json();
    expect(json.error).toBe("Internal DB error");
  });

  it("returns 500 when an unexpected error is thrown after auth", async () => {
    mockCreateClient.mockRejectedValue(new Error("client boom"));

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(500);
    const json = await response.json();
    expect(json.error).toBe("Failed to fetch profile");
  });

  it("returns 429 when the rate limit is exceeded", async () => {
    mockCheckRateLimit.mockReturnValue({
      success: false,
      remaining: 0,
      resetAt: Date.now() + 30_000,
    });

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(429);
  });

  it("returns 401 when not authenticated", async () => {
    mockWithAuth.mockResolvedValue(authUnauthorized());

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(401);
    const json = await response.json();
    expect(json.error).toBe("Unauthorized");
  });
});

describe("PUT /api/profile", () => {
  it("returns 200 with updated profile data on success", async () => {
    const updatedProfile = { ...EXISTING_PROFILE, first_name: "Updated" };
    const client = makeSupabaseClient([
      ok(EXISTING_PROFILE),
      ok(updatedProfile),
      ok(null),
    ]);
    mockCreateClient.mockResolvedValue(client);

    const response = await PUT(makePutRequest({ first_name: "Updated" }));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toMatchObject({ first_name: "Updated" });
    expect(client.auth.updateUser).toHaveBeenCalledWith({
      data: {
        first_name: "Updated",
        last_name: "Doe",
        public_id: "k7x2m9ab",
      },
    });
  });

  it("re-syncs Auth names on same-name PUT when metadata is stale (F12-031)", async () => {
    mockWithAuth.mockResolvedValue(
      authOk({
        id: "user-123",
        email: "jane@example.com",
        user_metadata: {
          first_name: "Old",
          last_name: "Name",
          public_id: "k7x2m9ab",
        },
      }),
    );
    const client = makeSupabaseClient([
      ok(EXISTING_PROFILE),
      ok(EXISTING_PROFILE),
      ok(null),
    ]);
    mockCreateClient.mockResolvedValue(client);

    const response = await PUT(
      makePutRequest({ first_name: "Jane", last_name: "Doe" }),
    );
    expect(response.status).toBe(200);
    expect(client.auth.updateUser).toHaveBeenCalledWith({
      data: {
        first_name: "Jane",
        last_name: "Doe",
        public_id: "k7x2m9ab",
      },
    });
  });

  it("skips Auth sync when profile names and Auth metadata already match", async () => {
    mockWithAuth.mockResolvedValue(
      authOk({
        id: "user-123",
        email: "jane@example.com",
        user_metadata: {
          first_name: "Jane",
          last_name: "Doe",
          public_id: "k7x2m9ab",
        },
      }),
    );
    const updated = { ...EXISTING_PROFILE, location: "Oslo" };
    const client = makeSupabaseClient([
      ok(EXISTING_PROFILE),
      ok(updated),
      ok(null),
    ]);
    mockCreateClient.mockResolvedValue(client);

    const response = await PUT(makePutRequest({ location: "Oslo" }));
    expect(response.status).toBe(200);
    expect(client.auth.updateUser).not.toHaveBeenCalled();
  });

  it("returns warnings when Auth name sync fails on repair (F12-031)", async () => {
    mockWithAuth.mockResolvedValue(
      authOk({
        id: "user-123",
        email: "jane@example.com",
        user_metadata: {
          first_name: "Stale",
          last_name: "Doe",
          public_id: "k7x2m9ab",
        },
      }),
    );
    const client = makeSupabaseClient([
      ok(EXISTING_PROFILE),
      ok(EXISTING_PROFILE),
      ok(null),
    ]);
    client.auth.updateUser.mockResolvedValue({
      data: { user: null },
      error: { message: "Auth unavailable" },
    });
    mockCreateClient.mockResolvedValue(client);

    const response = await PUT(
      makePutRequest({ first_name: "Jane", last_name: "Doe" }),
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toMatchObject({ first_name: "Jane" });
    expect(json.warnings?.[0]).toMatch(/failed to sync name/i);
  });

  it("creates a profile on first PUT when none exists and syncs metadata", async () => {
    const created = {
      user_id: "user-123",
      first_name: "Jane",
      last_name: "Doe",
      location: null,
      portfolio_url: null,
      linkedin_url: null,
      profile_picture_url: null,
    };
    const client = makeSupabaseClient([
      dbError("No rows found", "PGRST116"),
      ok(created),
    ]);
    mockCreateClient.mockResolvedValue(client);

    const response = await PUT(
      makePutRequest({ first_name: "Jane", last_name: "Doe" }),
    );
    expect(response.status).toBe(200);
    expect(client.auth.updateUser).toHaveBeenCalledWith({
      data: expect.objectContaining({
        first_name: "Jane",
        last_name: "Doe",
        public_id: expect.stringMatching(/^[a-z0-9]{8}$/),
      }),
    });
  });

  it("returns 500 when the existing-profile read fails for a reason other than missing row", async () => {
    const client = makeSupabaseClient([dbError("db down", "57014")]);
    mockCreateClient.mockResolvedValue(client);

    const response = await PUT(
      makePutRequest({ first_name: "Jane", last_name: "Doe" }),
    );
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: "db down" });
    // Must not upsert with empty defaults over a real row we failed to load.
    expect(client.from).toHaveBeenCalledTimes(1);
  });

  it("creates profile from Auth metadata on picture-only first save (C3-026)", async () => {
    const ownedUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    mockWithAuth.mockResolvedValue(authOk({
      id: "user-123",
      email: "jane@example.com",
      user_metadata: {
        first_name: "Jane",
        last_name: "Doe",
        public_id: "k7x2m9ab",
      },
    }));
    const created = {
      user_id: "user-123",
      public_id: "k7x2m9ab",
      first_name: "Jane",
      last_name: "Doe",
      location: null,
      portfolio_url: null,
      linkedin_url: null,
      profile_picture_url: ownedUrl,
    };
    const upsertChain = ok(created);
    const client = makeSupabaseClient([
      dbError("No rows found", "PGRST116"),
      upsertChain,
    ]);
    mockCreateClient.mockResolvedValue(client);

    const response = await PUT(
      makePutRequest({ profile_picture_url: ownedUrl }),
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toMatchObject({
      first_name: "Jane",
      last_name: "Doe",
      public_id: "k7x2m9ab",
      profile_picture_url: ownedUrl,
    });
    expect(upsertChain.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        first_name: "Jane",
        last_name: "Doe",
        public_id: "k7x2m9ab",
        profile_picture_url: ownedUrl,
      }),
      { onConflict: "user_id" },
    );
  });

  it("returns 400 on picture-only first save when Auth metadata has no names", async () => {
    const ownedUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    mockWithAuth.mockResolvedValue(authOk({
      id: "user-123",
      email: "jane@example.com",
      user_metadata: { public_id: "k7x2m9ab" },
    }));
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([dbError("No rows found", "PGRST116")]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: ownedUrl }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toContain("First name and last name");
  });

  it("backfills null names from Auth metadata on picture-only PUT (C3-026)", async () => {
    const ownedUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    mockWithAuth.mockResolvedValue(authOk({
      id: "user-123",
      email: "jane@example.com",
      user_metadata: {
        first_name: "Jane",
        last_name: "Doe",
        public_id: "k7x2m9ab",
      },
    }));
    const existingWithoutNames = {
      user_id: "user-123",
      public_id: "k7x2m9ab",
      first_name: null,
      last_name: null,
      location: null,
      portfolio_url: null,
      linkedin_url: null,
      profile_picture_url: null,
    };
    const updated = {
      ...existingWithoutNames,
      first_name: "Jane",
      last_name: "Doe",
      profile_picture_url: ownedUrl,
    };
    const upsertChain = ok(updated);
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(existingWithoutNames), upsertChain]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: ownedUrl }),
    );
    expect(response.status).toBe(200);
    expect(upsertChain.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        first_name: "Jane",
        last_name: "Doe",
        public_id: "k7x2m9ab",
        profile_picture_url: ownedUrl,
      }),
      { onConflict: "user_id" },
    );
  });

  it("backfills blank-string names from Auth metadata on picture-only PUT", async () => {
    const ownedUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    mockWithAuth.mockResolvedValue(authOk({
      id: "user-123",
      email: "jane@example.com",
      user_metadata: {
        first_name: "Jane",
        last_name: "Doe",
        public_id: "k7x2m9ab",
      },
    }));
    const existingWithBlankNames = {
      user_id: "user-123",
      public_id: "k7x2m9ab",
      first_name: "",
      last_name: "   ",
      location: null,
      portfolio_url: null,
      linkedin_url: null,
      profile_picture_url: null,
    };
    const updated = {
      ...existingWithBlankNames,
      first_name: "Jane",
      last_name: "Doe",
      profile_picture_url: ownedUrl,
    };
    const upsertChain = ok(updated);
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(existingWithBlankNames), upsertChain]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: ownedUrl }),
    );
    expect(response.status).toBe(200);
    expect(upsertChain.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        first_name: "Jane",
        last_name: "Doe",
        profile_picture_url: ownedUrl,
      }),
      { onConflict: "user_id" },
    );
  });

  it("returns 400 when Auth metadata name exceeds max length on picture-only first save", async () => {
    const ownedUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    mockWithAuth.mockResolvedValue(authOk({
      id: "user-123",
      email: "jane@example.com",
      user_metadata: {
        first_name: "A".repeat(101),
        last_name: "Doe",
        public_id: "k7x2m9ab",
      },
    }));
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([dbError("No rows found", "PGRST116")]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: ownedUrl }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toMatch(/First name.*100/);
  });

  it("preserves an existing over-long stored name on picture-only PUT", async () => {
    const ownedUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    const longFirst = "A".repeat(101);
    const existingWithLongName = {
      user_id: "user-123",
      public_id: "k7x2m9ab",
      first_name: longFirst,
      last_name: "Doe",
      location: null,
      portfolio_url: null,
      linkedin_url: null,
      profile_picture_url: null,
    };
    const updated = {
      ...existingWithLongName,
      profile_picture_url: ownedUrl,
    };
    const upsertChain = ok(updated);
    const client = makeSupabaseClient([
      ok(existingWithLongName),
      upsertChain,
    ]);
    mockCreateClient.mockResolvedValue(client);

    const response = await PUT(
      makePutRequest({ profile_picture_url: ownedUrl }),
    );
    expect(response.status).toBe(200);
    expect(upsertChain.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        first_name: longFirst,
        last_name: "Doe",
        profile_picture_url: ownedUrl,
      }),
      { onConflict: "user_id" },
    );
    // Auth metadata must not be poisoned with the over-long stored name.
    expect(client.auth.updateUser).toHaveBeenCalledWith({
      data: {
        first_name: "A".repeat(100),
        last_name: "Doe",
        public_id: "k7x2m9ab",
      },
    });
  });

  it("returns 400 for an invalid portfolio URL", async () => {
    const response = await PUT(
      makePutRequest({ portfolio_url: "not-a-url" }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toContain("Portfolio URL");
  });

  it("returns 400 for an invalid LinkedIn URL", async () => {
    const response = await PUT(
      makePutRequest({ linkedin_url: "ftp://example.com" }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toContain("LinkedIn URL");
  });

  it("returns 400 when first_name exceeds max length", async () => {
    const response = await PUT(
      makePutRequest({ first_name: "A".repeat(101) }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toContain("First name");
    expect(json.error).toMatch(/100/);
  });

  it("returns 400 when location exceeds max length", async () => {
    const response = await PUT(
      makePutRequest({ location: "L".repeat(201) }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toContain("Location");
  });

  it("returns 400 for unexpected body keys", async () => {
    const response = await PUT(
      makePutRequest({ first_name: "Jane", public_id: "hacked" }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toMatch(/unrecognized key/i);
  });

  it("returns 400 when a field has the wrong type", async () => {
    const response = await PUT(makePutRequest({ first_name: 123 }));
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toContain("First name");
  });

  it("accepts valid http and https URLs", async () => {
    const updatedProfile = { ...EXISTING_PROFILE };
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(EXISTING_PROFILE), ok(updatedProfile), ok(null)]),
    );

    const response = await PUT(
      makePutRequest({
        portfolio_url: "https://johndoe.dev",
        linkedin_url: "http://linkedin.com/in/johndoe",
      }),
    );
    expect(response.status).toBe(200);
  });

  it("accepts null or empty-string URLs (field cleared)", async () => {
    const updatedProfile = { ...EXISTING_PROFILE, portfolio_url: null };
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(EXISTING_PROFILE), ok(updatedProfile), ok(null)]),
    );

    const response = await PUT(makePutRequest({ portfolio_url: "" }));
    expect(response.status).toBe(200);
  });

  it("returns 400 when first or last name would be empty", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok({ ...EXISTING_PROFILE, first_name: "Jane", last_name: "Doe" }),
      ]),
    );

    const response = await PUT(
      makePutRequest({ first_name: "  ", last_name: "Doe" }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toContain("First name and last name");
  });

  it("saves collapse_about_you when every contact channel is already hidden", async () => {
    const hidden = {
      ...EXISTING_PROFILE,
      contact_email: null,
      phone: null,
      linkedin_url: null,
      default_show_email: false,
      default_show_phone: false,
      default_show_linkedin: false,
    };
    const updated = { ...hidden, collapse_about_you: false };
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(hidden), ok(updated), ok(null)]),
    );

    const response = await PUT(
      makePutRequest({ collapse_about_you: false }),
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data.collapse_about_you).toBe(false);
  });

  it("returns 400 when defaults hide email and phone with LinkedIn unset", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(EXISTING_PROFILE)]),
    );

    const response = await PUT(
      makePutRequest({
        default_show_email: false,
        default_show_phone: false,
        default_show_linkedin: false,
        linkedin_url: null,
        phone: null,
      }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toMatch(/visible contact method/i);
  });

  it("returns 400 when the upsert fails", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(EXISTING_PROFILE),
        dbError("Upsert failed"),
      ]),
    );

    const response = await PUT(makePutRequest({ first_name: "X" }));
    expect(response.status).toBe(400);
  });

  it("returns 429 when the rate limit is exceeded", async () => {
    mockCheckRateLimit.mockReturnValue({
      success: false,
      remaining: 0,
      resetAt: Date.now() + 30_000,
    });

    const response = await PUT(makePutRequest({ first_name: "X" }));
    expect(response.status).toBe(429);
  });

  it("returns 401 when not authenticated", async () => {
    mockWithAuth.mockResolvedValue(authUnauthorized());

    const response = await PUT(makePutRequest({ first_name: "X" }));
    expect(response.status).toBe(401);
    const json = await response.json();
    expect(json.error).toBe("Unauthorized");
  });

  it("returns 500 when an unexpected error is thrown after auth", async () => {
    mockCreateClient.mockRejectedValue(new Error("client boom"));

    const response = await PUT(makePutRequest({ first_name: "X" }));
    expect(response.status).toBe(500);
    const json = await response.json();
    expect(json.error).toBe("Failed to update profile");
  });

  it("calls deleteProfilePicture and folder purge after a successful picture URL change (F9-037)", async () => {
    const oldUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    const newUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.png";
    const existingWithPicture = {
      ...EXISTING_PROFILE,
      profile_picture_url: oldUrl,
    };
    const updatedProfile = {
      ...existingWithPicture,
      profile_picture_url: newUrl,
    };
    mockDeleteProfilePicture.mockResolvedValue({ ok: true });
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(existingWithPicture),
        ok(updatedProfile),
        // Re-read before Storage cleanup — still current.
        ok({ profile_picture_url: newUrl }),
      ]),
    );

    const response = await PUT(
      makePutRequest({
        profile_picture_url: newUrl,
      }),
    );

    expect(response.status).toBe(200);
    expect(mockDeleteProfilePicture).toHaveBeenCalledWith(
      expect.anything(),
      oldUrl,
    );
    expect(mockRemoveOther).toHaveBeenCalledWith(
      expect.anything(),
      "user-123",
      "user-123/avatar.png",
    );
  });

  it("does not folder-purge when the picture URL is unchanged (non-picture save)", async () => {
    const pictureUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    const existingWithPicture = {
      ...EXISTING_PROFILE,
      profile_picture_url: pictureUrl,
    };
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(existingWithPicture),
        ok({ ...existingWithPicture, location: "Oslo" }),
      ]),
    );

    const response = await PUT(makePutRequest({ location: "Oslo" }));
    expect(response.status).toBe(200);
    expect(mockTryAcquirePictureSlot).not.toHaveBeenCalled();
    expect(mockDeleteProfilePicture).not.toHaveBeenCalled();
    expect(mockRemoveOther).not.toHaveBeenCalled();
  });

  it("skips Storage cleanup when a concurrent PUT already committed a different URL", async () => {
    const oldUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    const thisRequestUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.png";
    const otherRequestUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.webp";
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok({ ...EXISTING_PROFILE, profile_picture_url: oldUrl }),
        ok({ ...EXISTING_PROFILE, profile_picture_url: thisRequestUrl }),
        // Another overlapping save won after our upsert.
        ok({ profile_picture_url: otherRequestUrl }),
      ]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: thisRequestUrl }),
    );
    expect(response.status).toBe(200);
    expect(mockDeleteProfilePicture).not.toHaveBeenCalled();
    expect(mockRemoveOther).not.toHaveBeenCalled();
    expect(mockReleasePictureSlot).toHaveBeenCalledWith("user-123");
  });

  it("returns 429 when another picture-changing PUT is already in flight", async () => {
    mockTryAcquirePictureSlot.mockReturnValue(false);
    const newUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.png";
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([ok(EXISTING_PROFILE)]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: newUrl }),
    );
    expect(response.status).toBe(429);
    const json = await response.json();
    expect(json.error).toMatch(/concurrent profile picture/i);
    expect(mockReleasePictureSlot).not.toHaveBeenCalled();
  });

  it("skips cleanup with a warning when re-read returns a PostgREST error", async () => {
    const oldUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    const newUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.png";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok({ ...EXISTING_PROFILE, profile_picture_url: oldUrl }),
        ok({ ...EXISTING_PROFILE, profile_picture_url: newUrl }),
        dbError("connection reset"),
      ]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: newUrl }),
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.warnings?.[0]).toMatch(/could not verify/i);
    expect(mockDeleteProfilePicture).not.toHaveBeenCalled();
    expect(mockRemoveOther).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("skips cleanup with a warning when clearing and re-read errors (does not treat null as current)", async () => {
    const oldUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok({ ...EXISTING_PROFILE, profile_picture_url: oldUrl }),
        ok({ ...EXISTING_PROFILE, profile_picture_url: null }),
        dbError("timeout"),
      ]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: null }),
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.warnings?.[0]).toMatch(/could not verify/i);
    expect(mockDeleteProfilePicture).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("returns 200 with a warning when picture cleanup throws after upsert", async () => {
    const newUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.png";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const reReadChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockRejectedValue(new Error("network down")),
    };
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(EXISTING_PROFILE),
        ok({ ...EXISTING_PROFILE, profile_picture_url: newUrl }),
        reReadChain as never,
      ]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: newUrl }),
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toMatchObject({ profile_picture_url: newUrl });
    expect(json.warnings?.[0]).toMatch(/failed during profile picture storage cleanup/i);
    expect(mockDeleteProfilePicture).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("returns warnings when deleting the previous picture fails", async () => {
    const oldUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg";
    const newUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.png";
    mockDeleteProfilePicture.mockResolvedValue({ ok: false });
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok({ ...EXISTING_PROFILE, profile_picture_url: oldUrl }),
        ok({ ...EXISTING_PROFILE, profile_picture_url: newUrl }),
        ok({ profile_picture_url: newUrl }),
      ]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: newUrl }),
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.warnings?.[0]).toMatch(/failed to delete/i);
  });

  it("returns warnings when folder purge after commit fails (F9-037)", async () => {
    const newUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.png";
    mockRemoveOther.mockResolvedValue({ ok: false });
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(EXISTING_PROFILE),
        ok({ ...EXISTING_PROFILE, profile_picture_url: newUrl }),
        ok({ profile_picture_url: newUrl }),
      ]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: newUrl }),
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.warnings?.[0]).toMatch(/could not remove older/i);
    expect(mockRemoveOther).toHaveBeenCalledWith(
      expect.anything(),
      "user-123",
      "user-123/avatar.png",
    );
  });

  it("returns 400 when profile_picture_url is not an owned storage URL", async () => {
    const response = await PUT(
      makePutRequest({
        profile_picture_url: "https://cdn.example.com/hotlink.jpg",
      }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toMatch(/profile picture/i);
  });

  it("returns 400 when profile_picture_url has our path shape on a foreign origin (C2-008)", async () => {
    const response = await PUT(
      makePutRequest({
        profile_picture_url:
          "https://evil.example/storage/v1/object/public/profile-pictures/user-123/avatar.jpg",
      }),
    );
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toMatch(/profile picture/i);
  });

  it("returns 400 when profile_picture_url belongs to another user", async () => {
    const response = await PUT(
      makePutRequest({
        profile_picture_url:
          "https://abc.supabase.co/storage/v1/object/public/profile-pictures/other-user/x.jpg",
      }),
    );
    expect(response.status).toBe(400);
  });

  it("accepts a profile_picture_url under the current user's folder", async () => {
    const ownedUrl =
      "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/abc.jpg";
    const updatedProfile = {
      ...EXISTING_PROFILE,
      profile_picture_url: ownedUrl,
    };
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(EXISTING_PROFILE),
        ok(updatedProfile),
        ok({ profile_picture_url: ownedUrl }),
      ]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: ownedUrl }),
    );
    expect(response.status).toBe(200);
  });

  it("allows clearing profile_picture_url with null", async () => {
    const existingWithPicture = {
      ...EXISTING_PROFILE,
      profile_picture_url:
        "https://abc.supabase.co/storage/v1/object/public/profile-pictures/user-123/avatar.jpg",
    };
    const updatedProfile = {
      ...existingWithPicture,
      profile_picture_url: null,
    };
    mockDeleteProfilePicture.mockResolvedValue({ ok: true });
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok(existingWithPicture),
        ok(updatedProfile),
        ok({ profile_picture_url: null }),
      ]),
    );

    const response = await PUT(
      makePutRequest({ profile_picture_url: null }),
    );
    expect(response.status).toBe(200);
    expect(mockDeleteProfilePicture).toHaveBeenCalledOnce();
    expect(mockRemoveOther).not.toHaveBeenCalled();
  });
});
