/**
 * Tests for GET /api/applications/prior-videos — light reuse list for YouTube.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { authOk, authUnauthorized } from "../../helpers/auth-mock";
import { ok, dbError, makeSupabaseClient } from "../../helpers/supabase-mock";

const { mockWithAuth, mockCreateClient, mockCheckRateLimit } = vi.hoisted(
  () => ({
    mockWithAuth: vi.fn(),
    mockCreateClient: vi.fn(),
    mockCheckRateLimit: vi.fn(),
  }),
);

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

import {
  GET,
  PRIOR_APPLICATION_VIDEOS_LIMIT,
  PRIOR_APPLICATION_VIDEOS_SCAN_LIMIT,
} from "@/app/api/applications/prior-videos/route";

const MOCK_USER = { id: "user-abc" };

function makeGetRequest(): NextRequest {
  return new NextRequest("http://localhost/api/applications/prior-videos", {
    method: "GET",
  });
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

describe("GET /api/applications/prior-videos", () => {
  it("returns recent applications that have a video_url (no HeadObject path)", async () => {
    const chain = ok([
      {
        id: "app-1",
        company: "Acme",
        role: "Engineer",
        video_url: "https://youtu.be/abc123",
      },
      {
        id: "app-2",
        company: "Globex",
        role: "PM",
        video_url: "  https://www.youtube.com/watch?v=def456  ",
      },
    ]);
    mockCreateClient.mockResolvedValue(makeSupabaseClient([chain]));

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toEqual([
      {
        id: "app-1",
        company: "Acme",
        role: "Engineer",
        video_url: "https://youtu.be/abc123",
      },
      {
        id: "app-2",
        company: "Globex",
        role: "PM",
        video_url: "https://www.youtube.com/watch?v=def456",
      },
    ]);
    expect(chain.select).toHaveBeenCalledWith("id, company, role, video_url");
    expect(chain.eq).toHaveBeenCalledWith("user_id", MOCK_USER.id);
    expect(chain.not).toHaveBeenCalledWith("video_url", "is", null);
    expect(chain.neq).toHaveBeenCalledWith("video_url", "");
    expect(chain.order).toHaveBeenCalledWith("created_at", {
      ascending: false,
    });
    expect(chain.limit).toHaveBeenCalledWith(PRIOR_APPLICATION_VIDEOS_SCAN_LIMIT);
    expect(PRIOR_APPLICATION_VIDEOS_LIMIT).toBe(5);
    expect(PRIOR_APPLICATION_VIDEOS_SCAN_LIMIT).toBeGreaterThan(
      PRIOR_APPLICATION_VIDEOS_LIMIT,
    );
  });

  it("excludes the application being edited via excludeId", async () => {
    const chain = ok([
      {
        id: "app-2",
        company: "Globex",
        role: "PM",
        video_url: "https://youtu.be/def456",
      },
    ]);
    mockCreateClient.mockResolvedValue(makeSupabaseClient([chain]));

    const response = await GET(
      new NextRequest(
        "http://localhost/api/applications/prior-videos?excludeId=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        { method: "GET" },
      ),
    );
    expect(response.status).toBe(200);
    expect(chain.neq).toHaveBeenCalledWith(
      "id",
      "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    );
    expect(chain.limit).toHaveBeenCalledWith(PRIOR_APPLICATION_VIDEOS_SCAN_LIMIT);
  });

  it("drops non-YouTube URLs before slicing to five", async () => {
    const rows = [
      {
        id: "app-vimeo",
        company: "Vimeo Co",
        role: "Editor",
        video_url: "https://vimeo.com/123456",
      },
      ...Array.from({ length: 5 }, (_, index) => ({
        id: `app-yt-${index}`,
        company: "Acme",
        role: "Engineer",
        video_url: `https://youtu.be/abcdefghij${index}`,
      })),
    ];
    mockCreateClient.mockResolvedValue(makeSupabaseClient([ok(rows)]));

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toHaveLength(PRIOR_APPLICATION_VIDEOS_LIMIT);
    expect(json.data.map((row: { id: string }) => row.id)).toEqual([
      "app-yt-0",
      "app-yt-1",
      "app-yt-2",
      "app-yt-3",
      "app-yt-4",
    ]);
  });

  it("drops blank video_url rows after trim", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([
        ok([
          {
            id: "app-1",
            company: "Acme",
            role: "Engineer",
            video_url: "   ",
          },
        ]),
      ]),
    );

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: [] });
  });

  it("returns 401 when unauthenticated", async () => {
    mockWithAuth.mockResolvedValue(authUnauthorized());

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(401);
  });

  it("returns 500 when the query fails", async () => {
    mockCreateClient.mockResolvedValue(
      makeSupabaseClient([dbError("db down")]),
    );

    const response = await GET(makeGetRequest());
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: "db down" });
  });
});
