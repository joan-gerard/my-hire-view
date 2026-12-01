"use client";

import {
  ADMIN_PANEL_CLASS,
  ADMIN_PRIMARY_CLASS,
  ADMIN_SECONDARY_CLASS,
} from "@/components/admin/admin-chrome";
import ExternalLinkButton from "@/components/ui/ExternalLinkButton";
import { LogoBlack } from "@/components/ui/Logo";
import { getCvDownloadFilenameOrFallback } from "@/lib/utils/cv-filename";
import { useState } from "react";
import { BriefcaseIcon, BuildingIcon, LinkedInIcon } from "../admin/icons";

interface ApplicationPageHeaderProps {
  company: string;
  role: string;
  firstName?: string | null;
  lastName?: string | null;
  location?: string | null;
  email?: string | null;
  phone?: string | null;
  portfolioUrl?: string | null;
  linkedinUrl?: string | null;
  /** Profile picture URL when the candidate chose to show it. When null/empty, no avatar is shown. */
  profileImageUrl?: string | null;
  /** When provided, shows a "Watch Video Pitch" button that calls this on click. */
  onWatchVideo?: () => void;
  /** CV URL for the View CV and Download CV buttons. */
  cvUrl?: string | null;
  /** When provided, a download is recorded (once per session) when the user clicks Download CV. Owner downloads are not counted. */
  publicId?: string;
  slug?: string;
  /** Original uploaded CV filename. Used for download when useOriginalCvFilename is true. */
  cvFilename?: string | null;
  /** When true (default), download uses cvFilename; when false, uses generated `{Name}-{Slug}.pdf`. */
  useOriginalCvFilename?: boolean;
}

/** Records a CV download (once per session). Owner downloads are not counted. */
function recordDownloadCount(publicId: string, slug: string): void {
  if (typeof window === "undefined") return;
  const storageKey = `download_tracked_${publicId}_${slug}`;
  if (sessionStorage.getItem(storageKey)) return;
  fetch(`/api/applications/${publicId}/${slug}/download`, { method: "POST" })
    .then((response) => {
      if (response.ok) sessionStorage.setItem(storageKey, "true");
    })
    .catch((err) => console.error("Failed to track download:", err));
}

function nonEmpty(value: string | null | undefined): value is string {
  return value != null && String(value).trim() !== "";
}

/** Digits (and optional leading +) for `tel:` — null when nothing dialable remains. */
function phoneTelHref(value: string): string | null {
  const dial = value.trim().replace(/[^\d+]/g, "");
  if (!/\d/.test(dial)) return null;
  return `tel:${dial}`;
}

/**
 * Header for the public application page (/view/[publicId]/[slug]). Shows company, role,
 * and an optional candidate block (name, contact, portfolio/LinkedIn) only
 * when the candidate has provided that data. Layout stays balanced whether
 * optional fields are present or not.
 */
export default function ApplicationPageHeader({
  company,
  role,
  firstName,
  lastName,
  location,
  email,
  phone,
  portfolioUrl,
  linkedinUrl,
  profileImageUrl,
  onWatchVideo,
  cvUrl,
  publicId,
  slug,
  cvFilename,
  useOriginalCvFilename = true,
}: ApplicationPageHeaderProps) {
  const [downloading, setDownloading] = useState(false);
  const hasProfileImage =
    profileImageUrl != null && String(profileImageUrl).trim() !== "";
  const displayName = [firstName, lastName].filter(nonEmpty).join(" ").trim();
  const hasLocation = nonEmpty(location);
  const hasEmail = nonEmpty(email);
  const phoneDisplay = nonEmpty(phone) ? phone.trim() : "";
  const phoneTel = phoneDisplay ? phoneTelHref(phoneDisplay) : null;
  const hasPhone = Boolean(phoneDisplay);
  const hasContact = hasLocation || hasEmail || hasPhone;
  const hasPortfolio = nonEmpty(portfolioUrl);
  const hasLinkedIn = nonEmpty(linkedinUrl);
  const hasLinks = hasPortfolio || hasLinkedIn;
  const hasCv = nonEmpty(cvUrl);

  const handleViewFile = () => {
    if (cvUrl) window.open(cvUrl, "_blank");
  };

  const handleDownload = async () => {
    if (typeof window === "undefined" || !cvUrl) return;
    setDownloading(true);
    try {
      if (publicId && slug) recordDownloadCount(publicId, slug);
      const response = await fetch(cvUrl, { mode: "cors" });
      if (!response.ok) throw new Error("Failed to fetch PDF");
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download =
        useOriginalCvFilename && cvFilename
          ? cvFilename
          : getCvDownloadFilenameOrFallback({
              slug: slug ?? undefined,
              firstName,
              lastName,
            });
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Download failed:", err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <header className="px-2 pt-5 sm:px-6 sm:pt-6 lg:px-8">
      <div className="mb-4">
        <LogoBlack />
      </div>

      <div className="mx-auto max-w-6xl">
        {/* Primary: name + Portfolio/LinkedIn + profile picture */}
        <div
          className={`flex flex-col-reverse gap-6 ${ADMIN_PANEL_CLASS} p-4 sm:flex-row sm:items-stretch sm:justify-between sm:gap-8 sm:p-6 lg:p-8`}
        >
          {hasProfileImage && (
            <div className="flex shrink-0 items-center justify-start sm:justify-end">
              <div
                className="h-28 w-28 overflow-hidden rounded-full bg-[var(--white)] ring-2 ring-[var(--ink)]/10 sm:h-36 sm:w-36"
                aria-hidden
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={profileImageUrl!.trim()}
                  alt=""
                  className="h-full w-full object-cover"
                  width={144}
                  height={144}
                  decoding="async"
                />
              </div>
            </div>
          )}

          <div className="flex w-full flex-col justify-between gap-6 py-2">
            <div className="space-y-2">
              <h1 className="font-heading text-xl font-semibold tracking-[-0.03em] text-[var(--ink)] sm:text-5xl">
                {displayName}
              </h1>
              {hasContact ? (
                <div className="flex flex-col gap-1 text-sm text-[var(--ink)]/80 sm:text-base">
                  {hasLocation ? <p>{location!.trim()}</p> : null}
                  {hasEmail ? (
                    <p>
                      <a
                        href={`mailto:${email!.trim()}`}
                        className="underline decoration-[var(--ink)]/25 underline-offset-2 hover:decoration-[var(--ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
                      >
                        {email!.trim()}
                      </a>
                    </p>
                  ) : null}
                  {hasPhone ? (
                    <p>
                      {phoneTel ? (
                        <a
                          href={phoneTel}
                          className="underline decoration-[var(--ink)]/25 underline-offset-2 hover:decoration-[var(--ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
                        >
                          {phoneDisplay}
                        </a>
                      ) : (
                        phoneDisplay
                      )}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
            {hasLinks && (
              <div className="flex flex-wrap items-center gap-2">
                {hasLinkedIn && (
                  <ExternalLinkButton
                    href={linkedinUrl!.trim()}
                    variant="linkedin"
                  >
                    <LinkedInIcon className="shrink-0" />
                  </ExternalLinkButton>
                )}
                {hasPortfolio && (
                  <ExternalLinkButton
                    href={portfolioUrl!.trim()}
                    variant="portfolio"
                  >
                    Portfolio
                  </ExternalLinkButton>
                )}
              </div>
            )}
          </div>

          <div className="flex items-end justify-end">
            {onWatchVideo && (
              <button
                type="button"
                onClick={onWatchVideo}
                className={`${ADMIN_PRIMARY_CLASS} px-4 py-2.5`}
                aria-label="Watch video pitch"
              >
                <svg
                  className="h-5 w-5 shrink-0"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
                Watch Video Pitch
              </button>
            )}
          </div>
        </div>

        {/* Job (company + role) and optional candidate info */}
        <div
          className={`mt-3 flex flex-wrap items-center justify-between gap-4 ${ADMIN_PANEL_CLASS} p-4 sm:p-6 lg:p-8`}
          aria-label="Job and candidate details"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xl text-[var(--ink)]/80 sm:gap-y-1 sm:text-2xl">
            <span className="inline-flex items-center gap-2">
              <BuildingIcon className="h-5 w-5 shrink-0 text-[var(--muted)] sm:h-6 sm:w-6" />
              <span className="truncate">{company}</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <BriefcaseIcon className="h-5 w-5 shrink-0 text-[var(--muted)] sm:h-6 sm:w-6" />
              <span className="truncate">{role}</span>
            </span>
          </div>
          {hasCv && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleViewFile}
                className={`${ADMIN_SECONDARY_CLASS} px-4 py-2 font-semibold`}
              >
                View CV
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className={`${ADMIN_PRIMARY_CLASS} px-4 py-2`}
              >
                {downloading ? "Downloading…" : "Download CV"}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
