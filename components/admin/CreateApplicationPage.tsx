"use client";

/**
 * Create application — one-page form on `/admin/new`.
 */

import AdminPageSkeleton from "@/components/admin/AdminPageSkeleton";
import { ArrowRightIcon } from "@/components/admin/icons";
import ApplicationForm from "@/components/forms/ApplicationForm";
import { namesFromUserMetadata } from "@/lib/auth/ensure-profile";
import { publicIdFromUserMetadata } from "@/lib/auth/ensure-public-id";
import { createClient } from "@/lib/supabase/client";
import type { ApplicationFormData } from "@/lib/types/application";
import type { Profile } from "@/lib/types/profile";
import { createApplicationDraftStorageKey } from "@/lib/utils/create-application-draft";
import { notifyOnboardingChecklistChanged } from "@/lib/utils/onboarding-checklist-sync";
import {
  hasContactValue,
  resolveApplicationContactEmail,
} from "@/lib/utils/profile-contact";
import { validateSlugFormat } from "@/lib/utils/slug-generate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export default function CreateApplicationPage() {
  const router = useRouter();
  const isSubmittingRef = useRef(false);
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [metaNames, setMetaNames] = useState<{
    first_name: string;
    last_name: string;
  } | null>(null);
  const [publicId, setPublicId] = useState<string | null>(null);
  /** Stable auth id for draft scoping — never a shared fallback (F15-045). */
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (cancelled) return;
        if (user?.id) {
          setAuthUserId(user.id);
        }
        if (user?.email) {
          setAccountEmail(user.email);
        }

        const res = await fetch("/api/profile", { credentials: "include" });
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (res.ok && json.data) {
          setProfile(json.data);
          if (typeof json.data.public_id === "string") {
            setPublicId(json.data.public_id);
          }
          if (
            typeof json.data.user_id === "string" &&
            json.data.user_id.trim()
          ) {
            setAuthUserId(json.data.user_id);
          }
          return;
        }

        // No profiles row yet — seed names and public id from Auth user_metadata.
        if (user) {
          setMetaNames(namesFromUserMetadata(user));
          const pid = publicIdFromUserMetadata(user);
          if (pid) setPublicId(pid);
        }
      } finally {
        if (!cancelled) setProfileLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (
    data: ApplicationFormData,
    options?: { navigate?: boolean },
  ): Promise<{ id?: string } | void> => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    const shouldNavigate = options?.navigate !== false;
    try {
      setLoading(true);

      const slugBody = {
        company: data.company,
        role: data.role,
        slugSegmentOrder: data.slugSegmentOrder ?? "company_role",
      };

      async function reserveSlugFromRole(): Promise<string> {
        const slugResponse = await fetch("/api/slug", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(slugBody),
        });
        if (!slugResponse.ok) {
          const errJson: { error?: string } = await slugResponse
            .json()
            .catch(() => ({}));
          throw new Error(errJson.error || "Failed to generate slug");
        }
        const { slug: generated } = await slugResponse.json();
        if (typeof generated !== "string" || !generated.trim()) {
          throw new Error("Failed to generate slug");
        }
        return generated.trim();
      }

      async function confirmPreviewedSlug(trimmed: string): Promise<string> {
        const format = validateSlugFormat(trimmed);
        if (!format.ok) {
          return reserveSlugFromRole();
        }
        const validateRes = await fetch("/api/slug/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ slug: trimmed }),
        });
        const validateJson: { ok?: boolean; error?: string } = await validateRes
          .json()
          .catch(() => ({}));
        if (validateRes.ok && validateJson.ok === true) {
          return trimmed;
        }
        throw new Error(validateJson.error || "Failed to generate slug");
      }

      let finalSlug: string;

      if (data.slugManuallyEdited === true) {
        // Manual create: never silently swap to a derived slug (F14-048).
        const trimmed = data.slug.trim();
        const format = validateSlugFormat(trimmed);
        if (!format.ok) {
          throw new Error(format.error);
        }
        const validateRes = await fetch("/api/slug/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ slug: trimmed }),
        });
        const validateJson: { ok?: boolean; error?: string } = await validateRes
          .json()
          .catch(() => ({}));
        if (!(validateRes.ok && validateJson.ok === true)) {
          throw new Error(
            validateJson.error ||
              "This slug is not available. Change it before saving.",
          );
        }
        finalSlug = trimmed;
      } else {
        // Auto: keep the previewed slug (same derivation as the live form), after a
        // final uniqueness check.
        finalSlug = await confirmPreviewedSlug(data.slug.trim());
      }

      const { slugManuallyEdited, ...dataForApi } = data;
      void slugManuallyEdited;
      const publishNow = data.status === "active";

      const response = await fetch("/api/applications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...dataForApi,
          slug: finalSlug,
          // Save Draft → draft then edit. Publish → go live immediately.
          status: publishNow ? "active" : "draft",
        }),
      });

      if (!response.ok) {
        const { error } = await response.json();
        throw new Error(error || "Failed to create application");
      }

      notifyOnboardingChecklistChanged();

      const json: {
        data?: { id?: string; slug?: string };
        public_id?: string;
      } = await response.json().catch(() => ({}));
      const createdId =
        typeof json.data?.id === "string" ? json.data.id.trim() : "";
      const createdSlug =
        typeof json.data?.slug === "string" ? json.data.slug.trim() : "";
      const responsePublicId =
        typeof json.public_id === "string" ? json.public_id.trim() : "";
      const sharePublicId = responsePublicId || publicId;

      if (publishNow) {
        if (!shouldNavigate) {
          return createdId ? { id: createdId } : undefined;
        }
        if (sharePublicId && createdSlug) {
          router.push(`/view/${sharePublicId}/${createdSlug}`);
        } else {
          router.push("/admin");
        }
        return;
      }

      if (!shouldNavigate) {
        return createdId ? { id: createdId } : undefined;
      }

      if (createdId) {
        router.push(`/admin/edit/${createdId}`);
      } else {
        router.push("/admin");
      }
    } catch (err) {
      alert(
        err instanceof Error ? err.message : "Failed to create application",
      );
      // Re-throw so ApplicationForm keeps the local draft after a failed create.
      throw err instanceof Error
        ? err
        : new Error("Failed to create application");
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const hasSavedProfile = Boolean(profile);
  const resolvedEmail = resolveApplicationContactEmail(profile, accountEmail);
  // Nudge is for location / links / picture only. Do not gate on email or
  // phone — signed-in users always have a contact email via account fallback.
  const profileNeedsOptionalFields =
    hasSavedProfile &&
    !profile?.location?.trim() &&
    !profile?.portfolio_url?.trim() &&
    !profile?.linkedin_url?.trim() &&
    !profile?.profile_picture_url?.trim();
  const showProfileNudge =
    !profileLoading && (!hasSavedProfile || profileNeedsOptionalFields);
  const draftStorageKey = authUserId
    ? createApplicationDraftStorageKey(authUserId)
    : null;
  const locationValue = profile?.location ?? "";
  const portfolioValue = profile?.portfolio_url ?? "";
  const linkedinValue = profile?.linkedin_url ?? "";
  const phoneValue = profile?.phone ?? "";
  const emailValue = resolvedEmail ?? "";
  const hasPicture = Boolean(profile?.profile_picture_url?.trim());
  const initialData: Partial<ApplicationFormData> = {
    company: "",
    role: "",
    slug: "",
    cv_url: "",
    video_url: "",
    first_name: profile?.first_name ?? metaNames?.first_name ?? "",
    last_name: profile?.last_name ?? metaNames?.last_name ?? "",
    email: emailValue,
    phone: phoneValue,
    location: locationValue,
    portfolio_url: portfolioValue,
    linkedin_url: linkedinValue,
    show_profile_picture:
      profile?.default_show_profile_picture !== false && hasPicture,
  };

  if (profileLoading) {
    return <AdminPageSkeleton variant="create" />;
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      {showProfileNudge && (
        <p
          className="flex items-start gap-2 rounded-xl border border-[var(--ink)]/10 bg-[var(--status-wash-active)] px-4 py-3 text-sm text-[var(--ink)]"
          role="status"
        >
          <span className="min-w-0 flex-1">
            {hasSavedProfile
              ? "Add location, links, or a picture on your profile so this page can offer them."
              : "Complete your profile to add location, links, and a picture. Your name from signup is shown below until then."}
          </span>
          <Link
            href="/admin/profile"
            className="mt-0.5 inline-flex shrink-0 cursor-pointer rounded-lg p-0.5 text-[var(--ink)] hover:bg-[var(--ink)]/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
            aria-label="Go to profile"
            title="Go to profile"
          >
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </p>
      )}
      <ApplicationForm
        initialData={initialData}
        onSubmit={handleSubmit}
        loading={loading}
        submitLabel="Save Draft"
        profilePictureUrl={profile?.profile_picture_url ?? null}
        profilePictureVersion={profile?.updated_at ?? null}
        initialInclude={{
          first_name: true,
          last_name: true,
          email:
            profile?.default_show_email !== false &&
            hasContactValue(emailValue),
          phone:
            profile?.default_show_phone !== false &&
            hasContactValue(phoneValue),
          location:
            profile?.default_show_location !== false &&
            hasContactValue(locationValue),
          linkedin_url:
            profile?.default_show_linkedin !== false &&
            hasContactValue(linkedinValue),
          portfolio_url:
            profile?.default_show_portfolio !== false &&
            hasContactValue(portfolioValue),
        }}
        publicId={publicId ?? undefined}
        resolveSlugOnCreate
        persistDraftKey={draftStorageKey ?? undefined}
        collapseAboutYou={profile?.collapse_about_you !== false}
      />
    </div>
  );
}
