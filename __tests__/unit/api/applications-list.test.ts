/**
 * Tests for GET /api/applications — paginated dashboard list.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { authOk, authUnauthorized } from "../../helpers/auth-mock";

const {
  mockWithAuth,
  mockCreateClient,
  mockCheckRateLimit,
  mockCheckCvObjectExists,
} = vi.hoisted(() => ({
  mockWithAuth: vi.fn(),
  mockCreateClient: vi.fn(),
  mockCheckRateLimit: vi.fn(),
  mockCheckCvObjectExists: vi.fn().mockResolvedValue(true),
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
  deleteCvIfOurs: vi.fn(),
  deleteApplicationCvIfTailored: vi.fn(),
  checkCvObjectExists: mockCheckCvObjectExists,
  isOwnedTailoredCvUrl: vi.fn().mockReturnValue(true),
}));
vi.mock("@/lib/auth/ensure-public-id", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/auth/ensure-public-id")>();
  return {
    ...actual,
    ensureProfilePublicId: vi.fn().mockResolvedValue("k7x2m9ab"),
  };
});

import { GET } from "@/app/api/applications/route";
import {
  APPLICATION_LIST_DEFAULT_LIMIT,
  APPLICATION_LIST_MAX_LIMIT,
  APPLICATION_LIST_SELECT,
} from "@/lib/types/application";
import {
  ok,
  okWithCount,
  dbError,
  makeSupabaseClient,
} from "../../helpers/supabase-mock";

const MOCK_USER = { id: "user-abc" };

const LIST_ITEM = {
  id: "app-1",
  slug: "acme-engineer",
  company: "Acme",
  role: "Engineer",
  status: "active",
  archived_at: null,
  view_count: 2,
  download_count: 1,
  created_at: "2026-07-01T12:00:00.000Z",
  last_viewed_at: null,
  cv_url: "https://r2.example.com/cv.pdf",
  video_url: "https://youtube.com/watch?v=abc",
  first_name: "Ada",
  last_name: "Lovelace",
  cv_type: "tailored",
  primary_cv_id: null,
};

const DEFAULT_PROFILE = {
  public_id: "k7x2m9ab",
  profile_picture_url: null as string | null,
};

function mockListClient(
  listChain: ReturnType<typeof okWithCount>,
  profile: {
    public_id?: string | null;
    profile_picture_url?: string | null;
  } = DEFAULT_PROFILE,
) {
  mockCreateClient.mockResolvedValue(
    makeSupabaseClient([listChain, ok(profile)]),
  );
}

function makeGetRequest(query = ""): NextRequest {
  const url = query
    ? `http://localhost/api/applications?${query}`
    : "http://localhost/api/applications";
  return new NextRequest(url, { method: "GET" });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockWithAuth.mockResolvedValue(authOk(MOCK_USER));
  mockCheckRateLimit.mockReturnValue({
    success: true,
    remaining: 59,
    resetAt: Date.now() + 60_000,
  });
});

describe("GET /api/applications", () => {
  it("returns a page with default limit and meta.total", async () => {
    const chain = okWithCount([LIST_ITEM], 21);
    mockListClient(chain);

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toEqual([
      {
        ...LIST_ITEM,
        public_id: "k7x2m9ab",
        cv_exists: true,
        profile_picture_missing: false,
      },
    ]);
    expect(json.meta).toEqual({
      limit: APPLICATION_LIST_DEFAULT_LIMIT,
      offset: 0,
      total: 21,
    });
    expect(chain.range).toHaveBeenCalledWith(0, APPLICATION_LIST_DEFAULT_LIMIT - 1);
  });

  it("sets cv_exists:true when existence is unknown (non-R2 URL)", async () => {
    mockCheckCvObjectExists.mockResolvedValue(undefined);
    mockListClient(okWithCount([LIST_ITEM], 1));

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data[0].cv_exists).toBe(true);
  });

  it("sets cv_exists:false when HeadObject confirms the R2 object is missing", async () => {
    mockCheckCvObjectExists.mockResolvedValue(false);
    mockListClient(okWithCount([LIST_ITEM], 1));

    const response = await GET(makeGetRequest());
    const json = await response.json();
    expect(json.data[0].cv_exists).toBe(false);
  });

  it("omits cv_exists when the application has no cv_url yet", async () => {
    mockListClient(
      okWithCount([{ ...LIST_ITEM, status: "draft", cv_url: null }], 1),
    );

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data[0]).not.toHaveProperty("cv_exists");
  });

  it("returns email, phone, and LinkedIn so a complete draft can publish from its card", async () => {
    const chain = okWithCount(
      [
        {
          ...LIST_ITEM,
          status: "draft",
          email: "ada@example.com",
          phone: null,
          linkedin_url: null,
        },
      ],
      1,
    );
    mockListClient(chain);

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(200);
    const json = await response.json();
    // Pin the projection text itself — comparing select() only to the same
    // constant would still pass if contact columns were dropped from it.
    expect(APPLICATION_LIST_SELECT).toContain("email, phone, linkedin_url");
    expect(chain.select).toHaveBeenCalledWith(APPLICATION_LIST_SELECT, {
      count: "exact",
    });
    expect(json.data[0].email).toBe("ada@example.com");
    expect(json.data[0].phone).toBeNull();
    expect(json.data[0].linkedin_url).toBeNull();
  });

  it("sets profile_picture_missing:true when show is on and the profile has no picture", async () => {
    mockListClient(
      okWithCount([{ ...LIST_ITEM, show_profile_picture: true }], 1),
      { public_id: "k7x2m9ab", profile_picture_url: null },
    );

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data[0].profile_picture_missing).toBe(true);
    expect(json.data[0]).not.toHaveProperty("show_profile_picture");
  });

  it("sets profile_picture_missing:false when show is on and a live picture exists", async () => {
    mockListClient(
      okWithCount([{ ...LIST_ITEM, show_profile_picture: true }], 1),
      {
        public_id: "k7x2m9ab",
        profile_picture_url:
          "https://example.supabase.co/storage/v1/object/public/profile-pictures/user/avatar.jpg",
      },
    );

    const response = await GET(makeGetRequest());
    const json = await response.json();
    expect(json.data[0].profile_picture_missing).toBe(false);
  });

  it("returns 500 when the profile lookup fails", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        okWithCount([LIST_ITEM], 1),
        dbError("profile boom"),
      ]),
    );

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(500);
    const json = await response.json();
    expect(json.error).toBe("profile boom");
  });

  it("returns null public_id when none can be resolved (does not coerce to empty string)", async () => {
    mockListClient(okWithCount([LIST_ITEM], 1), {
      public_id: null,
      profile_picture_url: null,
    });

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data[0].public_id).toBeNull();
  });

  it("respects limit and offset query params", async () => {
    const chain = okWithCount([LIST_ITEM], 50);
    mockListClient(chain);

    const response = await GET(makeGetRequest("limit=10&offset=20"));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.meta).toEqual({ limit: 10, offset: 20, total: 50 });
    expect(chain.range).toHaveBeenCalledWith(20, 29);
  });

  it("caps limit at APPLICATION_LIST_MAX_LIMIT", async () => {
    const chain = okWithCount([], 0);
    mockListClient(chain);

    const response = await GET(makeGetRequest("limit=999"));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.meta.limit).toBe(APPLICATION_LIST_MAX_LIMIT);
    expect(chain.range).toHaveBeenCalledWith(
      0,
      APPLICATION_LIST_MAX_LIMIT - 1,
    );
  });

  it("applies search filter when q is present", async () => {
    const chain = okWithCount([LIST_ITEM], 1);
    mockListClient(chain);

    const response = await GET(makeGetRequest("q=Acme"));
    expect(response.status).toBe(200);
    expect(chain.or).toHaveBeenCalledWith(
      'company.ilike."%Acme%",role.ilike."%Acme%",slug.ilike."%Acme%"',
    );
  });

  it("filters by status when status=active|draft|archived (F19-044)", async () => {
    const chain = okWithCount([LIST_ITEM], 1);
    mockListClient(chain);

    const response = await GET(makeGetRequest("status=active&limit=1"));
    expect(response.status).toBe(200);
    expect(chain.eq).toHaveBeenCalledWith("user_id", MOCK_USER.id);
    expect(chain.eq).toHaveBeenCalledWith("status", "active");
  });

  it("ignores invalid status query values", async () => {
    const chain = okWithCount([LIST_ITEM], 1);
    mockListClient(chain);

    const response = await GET(makeGetRequest("status=nope"));
    expect(response.status).toBe(200);
    expect(chain.eq).toHaveBeenCalledWith("user_id", MOCK_USER.id);
    expect(chain.eq).not.toHaveBeenCalledWith("status", "nope");
  });

  it("strips quotes and reserved filter chars from q before the or filter", async () => {
    const chain = okWithCount([LIST_ITEM], 1);
    mockListClient(chain);

    const q = new URLSearchParams({ q: '"Acme":Corp' }).toString();
    const response = await GET(makeGetRequest(q));
    expect(response.status).toBe(200);
    expect(chain.or).toHaveBeenCalledWith(
      'company.ilike."%Acme Corp%",role.ilike."%Acme Corp%",slug.ilike."%Acme Corp%"',
    );
  });

  it("strips * from q so it cannot act as an ilike % wildcard", async () => {
    const chain = okWithCount([LIST_ITEM], 1);
    mockListClient(chain);

    const q = new URLSearchParams({ q: "Acme*Corp" }).toString();
    const response = await GET(makeGetRequest(q));
    expect(response.status).toBe(200);
    expect(chain.or).toHaveBeenCalledWith(
      'company.ilike."%Acme Corp%",role.ilike."%Acme Corp%",slug.ilike."%Acme Corp%"',
    );
  });

  it("keeps apostrophes in q so names like O'Brien still match", async () => {
    const chain = okWithCount([LIST_ITEM], 1);
    mockListClient(chain);

    const q = new URLSearchParams({ q: "O'Brien" }).toString();
    const response = await GET(makeGetRequest(q));
    expect(response.status).toBe(200);
    expect(chain.or).toHaveBeenCalledWith(
      `company.ilike."%O'Brien%",role.ilike."%O'Brien%",slug.ilike."%O'Brien%"`,
    );
  });

  it("skips the search filter when q is only reserved characters", async () => {
    const chain = okWithCount([LIST_ITEM], 1);
    mockListClient(chain);

    const q = new URLSearchParams({ q: '":.()*"' }).toString();
    const response = await GET(makeGetRequest(q));
    expect(response.status).toBe(200);
    expect(chain.or).not.toHaveBeenCalled();
  });

  it("returns 401 when unauthenticated", async () => {
    mockWithAuth.mockResolvedValue(authUnauthorized());
    const response = await GET(makeGetRequest());
    expect(response.status).toBe(401);
  });

  it("returns 429 when rate limited", async () => {
    mockCheckRateLimit.mockReturnValue({
      success: false,
      remaining: 0,
      resetAt: Date.now() + 30_000,
    });
    const response = await GET(makeGetRequest());
    expect(response.status).toBe(429);
  });

  it("returns 500 when the query fails", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([dbError("boom")]),
    );
    const response = await GET(makeGetRequest());
    expect(response.status).toBe(500);
    const json = await response.json();
    expect(json.error).toBe("boom");
  });
});
