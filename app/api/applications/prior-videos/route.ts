import { withAuth } from "@/lib/api/with-auth";
import {
  checkRateLimit,
  DEFAULT_API_RATE_LIMIT,
  rateLimit429,
} from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

/**
 * How many recent applications (with a video) to offer for “reuse a video”.
 * Kept small so create/edit stays cheap — no dashboard list or R2 HeadObject.
 */
export const PRIOR_APPLICATION_VIDEOS_LIMIT = 5;

export type PriorApplicationVideo = {
  id: string;
  company: string;
  role: string;
  video_url: string;
};

/**
 * Lightweight prior YouTube URLs for the create/edit reuse dropdown.
 * Selects only id / company / role / video_url — no profile lookup, no R2.
 */
export async function GET(request: NextRequest) {
  const rate = await checkRateLimit(request, DEFAULT_API_RATE_LIMIT);
  if (!rate.success) return rateLimit429(rate);

  const auth = await withAuth();
  if (!auth.ok) return auth.response;
  const { user } = auth;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("applications")
      .select("id, company, role, video_url")
      .eq("user_id", user.id)
      .not("video_url", "is", null)
      .neq("video_url", "")
      .order("created_at", { ascending: false })
      .limit(PRIOR_APPLICATION_VIDEOS_LIMIT);

    if (error) {
      console.error("GET /api/applications/prior-videos:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const items: PriorApplicationVideo[] = [];
    for (const row of data ?? []) {
      const videoUrl =
        typeof row.video_url === "string" ? row.video_url.trim() : "";
      if (!videoUrl) continue;
      items.push({
        id: row.id,
        company: typeof row.company === "string" ? row.company : "",
        role: typeof row.role === "string" ? row.role : "",
        video_url: videoUrl,
      });
    }

    return NextResponse.json({ data: items });
  } catch (err) {
    console.error("GET /api/applications/prior-videos:", err);
    return NextResponse.json(
      { error: "Failed to fetch prior videos" },
      { status: 500 },
    );
  }
}
