import { withAuth } from "@/lib/api/with-auth";
import {
  ensureProfilePublicId,
  resolvePublicIdFromLoadedProfile,
} from "@/lib/auth/ensure-public-id";
import {
  checkRateLimit,
  DEFAULT_API_RATE_LIMIT,
  rateLimit429,
} from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import {
  APPLICATION_LIST_DEFAULT_LIMIT,
  APPLICATION_LIST_MAX_LIMIT,
  APPLICATION_LIST_SELECT,
  type ApplicationCvType,
  type ApplicationStatus,
} from "@/lib/types/application";
import {
  checkCvObjectExists,
  deleteApplicationCvIfTailored,
  getCvObjectKeyFromPublicUrl,
  isOwnedTailoredCvUrl,
  toCanonicalCvPublicUrl,
} from "@/lib/utils/cv-storage";
import { resolveApplicationContactEmail } from "@/lib/utils/profile-contact";
import {
  SLUG_COLLISION_USER_MESSAGE,
  validateSlugForApplication,
} from "@/lib/utils/slug";
import {
  applicationCreateSchema,
  applicationUpdateSchema,
  formatApplicationCreateZodError,
  formatApplicationUpdateZodError,
  formatPublishBlockersError,
  getApplicationPublishBlockers,
} from "@/lib/validation/application";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

/**
 * `false` only when storage confirms the object is gone. Unchecked
 * (`undefined`) must not block publish — same rule as the dashboard list.
 */
async function cvExistsForPublish(
  cvUrl: string | null | undefined,
): Promise<boolean | undefined> {
  if (!cvUrl?.trim()) return undefined;
  return checkCvObjectExists(cvUrl);
}

function parseLimit(raw: string | null): number {
  if (raw === null || raw === "") return APPLICATION_LIST_DEFAULT_LIMIT;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) return APPLICATION_LIST_DEFAULT_LIMIT;
  return Math.min(n, APPLICATION_LIST_MAX_LIMIT);
}

function parseOffset(raw: string | null): number {
  if (raw === null || raw === "") return 0;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

/** Strip characters that break PostgREST `or`/`ilike` filters; cap length. */
function normalizeListSearchQuery(raw: string | null): string | null {
  if (raw === null) return null;
  const cleaned = raw
    .trim()
    .slice(0, 100)
    // `%`/`_` are ILIKE wildcards; PostgREST also aliases `*` to `%` in
    // like/ilike. `"` ends quoted filter values. `,.:()` are reserved filter
    // chars; `\` is the escape prefix.
    .replace(/[%_*":,.()\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

export async function GET(request: NextRequest) {
  const rate = await checkRateLimit(request, DEFAULT_API_RATE_LIMIT);
  if (!rate.success) return rateLimit429(rate);

  const auth = await withAuth();
  if (!auth.ok) return auth.response;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const limit = parseLimit(searchParams.get("limit"));
    const offset = parseOffset(searchParams.get("offset"));
    const q = normalizeListSearchQuery(searchParams.get("q"));
    const statusRaw = searchParams.get("status");
    const statusFilter =
      statusRaw === "active" ||
      statusRaw === "draft" ||
      statusRaw === "archived"
        ? statusRaw
        : null;

    const supabase = await createClient();

    let query = supabase
      .from("applications")
      .select(APPLICATION_LIST_SELECT, { count: "exact" })
      .eq("user_id", user.id);

    if (statusFilter) {
      query = query.eq("status", statusFilter);
    }

    if (q) {
      const pattern = `%${q}%`;
      query = query.or(
        `company.ilike."${pattern}",role.ilike."${pattern}",slug.ilike."${pattern}"`,
      );
    }

    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error("GET /api/applications:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = data ?? [];
    const [{ data: profile, error: profileError }, existence] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("public_id, profile_picture_url")
          .eq("user_id", user.id)
          .maybeSingle(),
        Promise.all(rows.map((row) => checkCvObjectExists(row.cv_url))),
      ]);

    if (profileError) {
      console.error("GET /api/applications profile:", profileError);
      return NextResponse.json(
        { error: profileError.message },
        { status: 500 },
      );
    }

    const publicId = resolvePublicIdFromLoadedProfile(profile, user);
    const hasLiveProfilePicture = Boolean(
      typeof profile?.profile_picture_url === "string" &&
        profile.profile_picture_url.trim(),
    );

    const items = rows.map((row, i) => {
      const { show_profile_picture, ...listFields } = row;
      const hasCvUrl =
        typeof row.cv_url === "string" && row.cv_url.trim().length > 0;
      return {
        ...listFields,
        public_id: publicId,
        // Incomplete drafts may omit a résumé — that is not “CV missing”.
        // Only report existence when a URL is set (non-R2 / unchecked → true).
        ...(hasCvUrl ? { cv_exists: existence[i] ?? true } : {}),
        profile_picture_missing:
          show_profile_picture === true && !hasLiveProfilePicture,
      };
    });

    return NextResponse.json({
      data: items,
      meta: {
        limit,
        offset,
        total: count ?? 0,
      },
    });
  } catch (error) {
    console.error("GET /api/applications:", error);
    return NextResponse.json(
      { error: "Failed to fetch applications" },
      { status: 500 },
    );
  }
}

const EMPTY_PROFILE_SNAPSHOT = {
  first_name: null,
  last_name: null,
  location: null,
  portfolio_url: null,
  linkedin_url: null,
  email: null,
  phone: null,
  showEmail: false,
  showPhone: false,
} as const;

async function getProfileSnapshot(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  accountEmail: string | null | undefined,
) {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "first_name, last_name, location, portfolio_url, linkedin_url, contact_email, phone, default_show_email, default_show_phone",
    )
    .eq("user_id", userId)
    .single();

  // Missing or failed read must not publish the account email. Create trusts
  // the client body; omitted email/phone stay null until a profile loads.
  if (error || !data) {
    if (error && error.code !== "PGRST116") {
      console.error("getProfileSnapshot:", error);
    }
    return EMPTY_PROFILE_SNAPSHOT;
  }

  const email = resolveApplicationContactEmail(
    { contact_email: data.contact_email },
    accountEmail,
  );

  return {
    first_name: data.first_name ?? null,
    last_name: data.last_name ?? null,
    location: data.location ?? null,
    portfolio_url: data.portfolio_url ?? null,
    linkedin_url: data.linkedin_url ?? null,
    email,
    phone: data.phone?.trim() || null,
    /** Profile default for new applications; omit on a loaded row → treat as show. */
    showEmail: data.default_show_email !== false,
    showPhone: data.default_show_phone !== false,
  };
}

async function resolvePrimaryCvForUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  primaryCvId: string,
): Promise<{ url: string; filename: string } | null> {
  const { data } = await supabase
    .from("primary_cvs")
    .select("url, filename")
    .eq("id", primaryCvId)
    .eq("user_id", userId)
    .single();
  if (!data?.url) return null;
  return { url: data.url, filename: data.filename };
}

/**
 * Tailored CVs are one application ↔ one R2 object. Compares decoded object keys
 * so percent-encoded / query / fragment URL variants of the same object count as
 * in use.
 *
 * 1. Fast path: exact match on the canonical `cv_url` (aligned with the partial
 *    unique index for newly written rows).
 * 2. Legacy variants: keyset-paginate by `id` past PostgREST `max_rows`. Keyset
 *    avoids offset page-shift skips when rows are inserted/deleted mid-scan.
 */
async function isTailoredCvUrlInUse(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  cvUrl: string,
  excludeApplicationId?: string,
): Promise<{ inUse: boolean; error: string | null }> {
  const targetKey = getCvObjectKeyFromPublicUrl(cvUrl);
  if (!targetKey) {
    return { inUse: true, error: "Invalid tailored CV URL" };
  }

  const canonical = toCanonicalCvPublicUrl(cvUrl);
  if (canonical) {
    let exactQuery = supabase
      .from("applications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("cv_type", "tailored")
      .eq("cv_url", canonical);

    if (excludeApplicationId) {
      exactQuery = exactQuery.neq("id", excludeApplicationId);
    }

    const { count, error } = await exactQuery;
    if (error) {
      console.error("isTailoredCvUrlInUse exact:", error);
      return { inUse: true, error: error.message };
    }
    if ((count ?? 0) > 0) {
      return { inUse: true, error: null };
    }
  }

  // Request `.limit` may still be capped by a lower PostgREST `max_rows`.
  // Only an empty page means exhaustion — a short non-empty page must continue.
  const pageSize = 1000;
  let lastId: string | null = null;

  for (;;) {
    let query = supabase
      .from("applications")
      .select("id, cv_url")
      .eq("user_id", userId)
      .eq("cv_type", "tailored")
      .order("id", { ascending: true })
      .limit(pageSize);

    if (lastId) {
      query = query.gt("id", lastId);
    }

    if (excludeApplicationId) {
      query = query.neq("id", excludeApplicationId);
    }

    const { data, error } = await query;
    if (error) {
      console.error("isTailoredCvUrlInUse:", error);
      return { inUse: true, error: error.message };
    }

    const rows = data ?? [];
    if (rows.length === 0) {
      return { inUse: false, error: null };
    }

    const inUse = rows.some(
      (row) => getCvObjectKeyFromPublicUrl(row.cv_url) === targetKey,
    );
    if (inUse) return { inUse: true, error: null };

    const nextLastId = rows[rows.length - 1]?.id;
    if (typeof nextLastId !== "string" || nextLastId.length === 0) {
      return { inUse: false, error: null };
    }
    lastId = nextLastId;
  }
}

function invalidTailoredCvResponse() {
  return NextResponse.json(
    { error: "CV URL must be a tailored upload you created for this application" },
    { status: 400 },
  );
}

function tailoredCvInUseResponse() {
  return NextResponse.json(
    { error: "This tailored CV is already used by another application" },
    { status: 409 },
  );
}

/** Map Postgres unique violations to stable 409 responses (slug vs tailored cv_url). */
function applicationsUniqueViolationResponse(error: {
  code?: string;
  message?: string;
}): NextResponse | null {
  if (error.code !== "23505") return null;
  const message = error.message ?? "";
  if (
    message.includes("applications_user_id_tailored_cv_url_key") ||
    message.includes("tailored_cv_url")
  ) {
    return tailoredCvInUseResponse();
  }
  return NextResponse.json(
    { error: SLUG_COLLISION_USER_MESSAGE },
    { status: 409 },
  );
}

export async function POST(request: NextRequest) {
  const rate = await checkRateLimit(request, DEFAULT_API_RATE_LIMIT);
  if (!rate.success) return rateLimit429(rate);

  const auth = await withAuth();
  if (!auth.ok) return auth.response;
  const { user } = auth;

  try {
    const raw: unknown = await request.json();
    const parsed = applicationCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatApplicationCreateZodError(parsed.error) },
        { status: 400 },
      );
    }
    const body = parsed.data;

    // Same helper as POST /api/slug/validate — closes races between client
    // validate/reserve and this create. UNIQUE (user_id, slug) remains the
    // final backstop (mapped to 409 below).
    const slugCheck = await validateSlugForApplication(body.slug, user.id);
    if (!slugCheck.ok) {
      const status =
        slugCheck.error === SLUG_COLLISION_USER_MESSAGE ? 409 : 400;
      return NextResponse.json({ error: slugCheck.error }, { status });
    }

    const supabase = await createClient();
    const ensuredPublicId = await ensureProfilePublicId(supabase, user);
    const snapshot = await getProfileSnapshot(
      supabase,
      user.id,
      user.email,
    );

    const candidateFields = {
      first_name:
        body.first_name !== undefined ? body.first_name : snapshot.first_name,
      last_name:
        body.last_name !== undefined ? body.last_name : snapshot.last_name,
      location: body.location !== undefined ? body.location : snapshot.location,
      portfolio_url:
        body.portfolio_url !== undefined
          ? body.portfolio_url
          : snapshot.portfolio_url,
      linkedin_url:
        body.linkedin_url !== undefined
          ? body.linkedin_url
          : snapshot.linkedin_url,
      email:
        body.email !== undefined
          ? body.email
          : snapshot.showEmail
            ? snapshot.email
            : null,
      phone:
        body.phone !== undefined
          ? body.phone
          : snapshot.showPhone
            ? snapshot.phone
            : null,
    };

    const showProfilePicture = body.show_profile_picture === true;

    const cvType: ApplicationCvType =
      body.cv_type === "primary" ? "primary" : "tailored";
    let cvUrl: string | null =
      typeof body.cv_url === "string" && body.cv_url.trim()
        ? body.cv_url.trim()
        : null;
    let cvFilename = body.cv_filename ?? null;
    let primaryCvId: string | null = null;

    if (cvType === "primary") {
      if (!body.primary_cv_id) {
        return NextResponse.json(
          { error: "primary_cv_id is required when cv_type is primary" },
          { status: 400 },
        );
      }
      const primary = await resolvePrimaryCvForUser(
        supabase,
        user.id,
        body.primary_cv_id,
      );
      if (!primary) {
        return NextResponse.json(
          { error: "Primary CV not found" },
          { status: 400 },
        );
      }
      cvUrl = primary.url;
      cvFilename = primary.filename;
      primaryCvId = body.primary_cv_id;
    } else if (cvUrl) {
      const canonical = toCanonicalCvPublicUrl(cvUrl);
      if (!canonical || !isOwnedTailoredCvUrl(canonical, user.id)) {
        return invalidTailoredCvResponse();
      }
      cvUrl = canonical;
      const usage = await isTailoredCvUrlInUse(supabase, user.id, cvUrl);
      if (usage.error) {
        // Invalid URL after ownership check is a client error; DB failures → 500.
        const status = usage.error === "Invalid tailored CV URL" ? 400 : 500;
        return NextResponse.json({ error: usage.error }, { status });
      }
      if (usage.inUse) {
        return tailoredCvInUseResponse();
      }
    }

    // F16-050: create defaults to draft so candidates preview before publish.
    // Callers may still send status: "active" to publish immediately.
    const status: ApplicationStatus = body.status ?? "draft";
    const videoUrl = body.video_url ?? "";

    if (status === "active") {
      const blockers = getApplicationPublishBlockers({
        company: body.company,
        role: body.role,
        slug: body.slug,
        cv_url: cvUrl,
        video_url: videoUrl,
        first_name: candidateFields.first_name,
        last_name: candidateFields.last_name,
        cv_type: cvType,
        primary_cv_id: primaryCvId,
        email: candidateFields.email,
        phone: candidateFields.phone,
        linkedin_url: candidateFields.linkedin_url,
        cv_exists: await cvExistsForPublish(cvUrl),
      });
      if (blockers.length > 0) {
        return NextResponse.json(
          { error: formatPublishBlockersError(blockers) },
          { status: 400 },
        );
      }
    }

    const { data, error } = await supabase
      .from("applications")
      .insert({
        company: body.company,
        role: body.role,
        slug: body.slug,
        cv_url: cvUrl,
        video_url: videoUrl,
        user_id: user.id,
        status,
        archived_at: status === "archived" ? new Date().toISOString() : null,
        ...candidateFields,
        slug_segment_order: body.slugSegmentOrder ?? "company_role",
        cv_filename: cvFilename,
        use_original_cv_filename: body.use_original_cv_filename ?? true,
        show_profile_picture: showProfilePicture,
        cv_type: cvType,
        primary_cv_id: primaryCvId,
      })
      .select()
      .single();

    if (error) {
      // UNIQUE (user_id, slug) or tailored cv_url — race after pre-checks.
      const uniqueResponse = applicationsUniqueViolationResponse(error);
      if (uniqueResponse) return uniqueResponse;
      console.error("POST /api/applications:", error);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json(
      { data, public_id: ensuredPublicId },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/applications:", error);
    return NextResponse.json(
      { error: "Failed to create application" },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  const rate = await checkRateLimit(request, DEFAULT_API_RATE_LIMIT);
  if (!rate.success) return rateLimit429(rate);

  const auth = await withAuth();
  if (!auth.ok) return auth.response;
  const { user } = auth;

  try {
    const raw: unknown = await request.json();
    const parsed = applicationUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatApplicationUpdateZodError(parsed.error) },
        { status: 400 },
      );
    }
    const body = parsed.data;
    const { id } = body;

    if (body.slug !== undefined) {
      const slugCheck = await validateSlugForApplication(
        body.slug,
        user.id,
        id,
      );
      if (!slugCheck.ok) {
        const status =
          slugCheck.error === SLUG_COLLISION_USER_MESSAGE ? 409 : 400;
        return NextResponse.json({ error: slugCheck.error }, { status });
      }
    }

    const supabase = await createClient();

    const updatePayload: Record<string, unknown> = {};
    if (body.company !== undefined) updatePayload.company = body.company;
    if (body.role !== undefined) updatePayload.role = body.role;
    if (body.slug !== undefined) updatePayload.slug = body.slug;
    if (body.video_url !== undefined) updatePayload.video_url = body.video_url;
    if (body.first_name !== undefined) updatePayload.first_name = body.first_name;
    if (body.last_name !== undefined) updatePayload.last_name = body.last_name;
    if (body.location !== undefined) updatePayload.location = body.location;
    if (body.email !== undefined) updatePayload.email = body.email;
    if (body.phone !== undefined) updatePayload.phone = body.phone;
    if (body.portfolio_url !== undefined) {
      updatePayload.portfolio_url = body.portfolio_url;
    }
    if (body.linkedin_url !== undefined) {
      updatePayload.linkedin_url = body.linkedin_url;
    }
    if (body.use_original_cv_filename !== undefined) {
      updatePayload.use_original_cv_filename = body.use_original_cv_filename;
    }
    if (body.slugSegmentOrder !== undefined) {
      updatePayload.slug_segment_order = body.slugSegmentOrder;
    }
    if (body.show_profile_picture !== undefined) {
      updatePayload.show_profile_picture = body.show_profile_picture === true;
    }

    const { data: existing } = await supabase
      .from("applications")
      .select(
        "user_id, company, role, slug, cv_url, video_url, first_name, last_name, email, phone, linkedin_url, cv_type, primary_cv_id, status",
      )
      .eq("id", id)
      .single();

    if (!existing || existing.user_id !== user.id) {
      return NextResponse.json(
        { error: "Not found or unauthorized" },
        { status: 404 },
      );
    }

    if (body.status !== undefined) {
      updatePayload.status = body.status;
      if (body.status === "archived") {
        updatePayload.archived_at = new Date().toISOString();
      } else {
        updatePayload.archived_at = null;
      }
    }

    const cvSourceTouched =
      body.cv_type !== undefined ||
      body.primary_cv_id !== undefined ||
      body.cv_url !== undefined;

    /** Old tailored object to delete only after a successful DB update. */
    let previousCvToDelete: {
      url: string;
      cvType: ApplicationCvType;
    } | null = null;

    // Filename / download-name only — do not require primary_cv_id or re-resolve CV.
    if (body.cv_filename !== undefined && !cvSourceTouched) {
      updatePayload.cv_filename = body.cv_filename;
    } else if (cvSourceTouched) {
      let nextCvType: ApplicationCvType =
        (existing.cv_type as ApplicationCvType) ?? "tailored";

      if (body.cv_type !== undefined) {
        updatePayload.cv_type = body.cv_type;
        nextCvType = body.cv_type;
      }

      let nextCvUrl: string | null =
        typeof existing.cv_url === "string" && existing.cv_url.trim()
          ? existing.cv_url
          : null;

      if (nextCvType === "primary") {
        const primaryId =
          body.primary_cv_id ??
          (typeof existing.primary_cv_id === "string"
            ? existing.primary_cv_id
            : null);
        if (!primaryId) {
          return NextResponse.json(
            { error: "primary_cv_id is required when cv_type is primary" },
            { status: 400 },
          );
        }
        const primary = await resolvePrimaryCvForUser(
          supabase,
          user.id,
          primaryId,
        );
        if (!primary) {
          return NextResponse.json(
            { error: "Primary CV not found" },
            { status: 400 },
          );
        }
        nextCvUrl = primary.url;
        updatePayload.cv_url = primary.url;
        updatePayload.cv_filename =
          body.cv_filename !== undefined ? body.cv_filename : primary.filename;
        updatePayload.primary_cv_id = primaryId;
        updatePayload.cv_type = "primary";
      } else {
        if (body.cv_url !== undefined) {
          nextCvUrl =
            typeof body.cv_url === "string" && body.cv_url.trim()
              ? body.cv_url.trim()
              : null;
        }
        if (body.cv_filename !== undefined) {
          updatePayload.cv_filename = body.cv_filename;
        }
        updatePayload.primary_cv_id = null;
        updatePayload.cv_type = "tailored";

        if (nextCvUrl) {
          const canonical = toCanonicalCvPublicUrl(nextCvUrl);
          if (!canonical || !isOwnedTailoredCvUrl(canonical, user.id)) {
            return invalidTailoredCvResponse();
          }
          nextCvUrl = canonical;
          updatePayload.cv_url = canonical;

          const usage = await isTailoredCvUrlInUse(
            supabase,
            user.id,
            nextCvUrl,
            id,
          );
          if (usage.error) {
            const status =
              usage.error === "Invalid tailored CV URL" ? 400 : 500;
            return NextResponse.json({ error: usage.error }, { status });
          }
          if (usage.inUse) {
            return tailoredCvInUseResponse();
          }
        } else {
          updatePayload.cv_url = null;
        }
      }

      const previousKey = getCvObjectKeyFromPublicUrl(existing.cv_url);
      const nextKey = getCvObjectKeyFromPublicUrl(nextCvUrl);
      if (previousKey && previousKey !== nextKey) {
        previousCvToDelete = {
          url: existing.cv_url as string,
          cvType: (existing.cv_type as ApplicationCvType) ?? "tailored",
        };
      }
    }

    const resultingStatus =
      (updatePayload.status as ApplicationStatus | undefined) ??
      (existing.status as ApplicationStatus);
    if (resultingStatus === "active") {
      const merged = {
        company:
          (updatePayload.company as string | undefined) ?? existing.company,
        role: (updatePayload.role as string | undefined) ?? existing.role,
        slug: (updatePayload.slug as string | undefined) ?? existing.slug,
        cv_url:
          (updatePayload.cv_url as string | null | undefined) !== undefined
            ? (updatePayload.cv_url as string | null)
            : existing.cv_url,
        video_url:
          (updatePayload.video_url as string | undefined) ?? existing.video_url,
        first_name:
          (updatePayload.first_name as string | null | undefined) !== undefined
            ? (updatePayload.first_name as string | null)
            : existing.first_name,
        last_name:
          (updatePayload.last_name as string | null | undefined) !== undefined
            ? (updatePayload.last_name as string | null)
            : existing.last_name,
        cv_type:
          (updatePayload.cv_type as string | undefined) ?? existing.cv_type,
        primary_cv_id:
          (updatePayload.primary_cv_id as string | null | undefined) !==
          undefined
            ? (updatePayload.primary_cv_id as string | null)
            : existing.primary_cv_id,
        email:
          (updatePayload.email as string | null | undefined) !== undefined
            ? (updatePayload.email as string | null)
            : (existing.email as string | null),
        phone:
          (updatePayload.phone as string | null | undefined) !== undefined
            ? (updatePayload.phone as string | null)
            : (existing.phone as string | null),
        linkedin_url:
          (updatePayload.linkedin_url as string | null | undefined) !==
          undefined
            ? (updatePayload.linkedin_url as string | null)
            : (existing.linkedin_url as string | null),
      };
      const blockers = getApplicationPublishBlockers({
        ...merged,
        cv_exists: await cvExistsForPublish(merged.cv_url),
      });
      if (blockers.length > 0) {
        return NextResponse.json(
          { error: formatPublishBlockersError(blockers) },
          { status: 400 },
        );
      }
    }

    const { data, error } = await supabase
      .from("applications")
      .update(updatePayload)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      const uniqueResponse = applicationsUniqueViolationResponse(error);
      if (uniqueResponse) return uniqueResponse;
      console.error("PUT /api/applications:", error);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (previousCvToDelete) {
      // Best-effort: row already points at the new URL; do not fail the request
      // if the old tailored object cannot be removed.
      await deleteApplicationCvIfTailored(
        previousCvToDelete.url,
        previousCvToDelete.cvType,
        user.id,
        { onError: "log" },
      );
    }

    return NextResponse.json({ data });
  } catch (error) {
    console.error("PUT /api/applications:", error);
    return NextResponse.json(
      { error: "Failed to update application" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const rate = await checkRateLimit(request, DEFAULT_API_RATE_LIMIT);
  if (!rate.success) return rateLimit429(rate);

  const auth = await withAuth();
  if (!auth.ok) return auth.response;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const rawId = searchParams.get("id");

    if (!rawId) {
      return NextResponse.json(
        { error: "Application ID is required" },
        { status: 400 },
      );
    }

    const idParsed = z.uuid({ error: "Application ID must be a valid UUID" }).safeParse(
      rawId.trim(),
    );
    if (!idParsed.success) {
      return NextResponse.json(
        { error: "Application ID must be a valid UUID" },
        { status: 400 },
      );
    }
    const id = idParsed.data;

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("applications")
      .select("user_id, cv_url, cv_type")
      .eq("id", id)
      .single();

    if (!existing || existing.user_id !== user.id) {
      return NextResponse.json(
        { error: "Not found or unauthorized" },
        { status: 404 },
      );
    }

    try {
      await deleteApplicationCvIfTailored(
        existing.cv_url,
        existing.cv_type as ApplicationCvType,
        user.id,
      );
    } catch (error) {
      console.error("DELETE /api/applications R2 cleanup:", error);
      return NextResponse.json(
        { error: "Failed to delete CV file. Please try again." },
        { status: 500 },
      );
    }

    const { error } = await supabase.from("applications").delete().eq("id", id);

    if (error) {
      console.error("DELETE /api/applications:", error);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/applications:", error);
    return NextResponse.json(
      { error: "Failed to delete application" },
      { status: 500 },
    );
  }
}
