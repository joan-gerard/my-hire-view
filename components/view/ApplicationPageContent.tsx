"use client";

import { ADMIN_PANEL_CLASS } from "@/components/admin/admin-chrome";
import PDFViewer from "@/components/pdf/PDFViewer";
import CvUnavailableWithRetry from "@/components/public/CvUnavailableWithRetry";
import VideoModal from "@/components/view/VideoModal";
import ViewTracker from "@/components/view/ViewTracker";
import type { PublicApplication } from "@/lib/types/application";

interface ApplicationPageContentProps {
  publicId: string;
  slug: string;
  application: PublicApplication;
  /** When omitted, a missing résumé does not offer Try again. */
  refetchApplication?: () => Promise<void>;
  isVideoModalOpen: boolean;
  onCloseVideoModal: () => void;
  /** When false, skip ViewTracker (owner draft preview — F16-050). Default true. */
  trackViews?: boolean;
}

/**
 * Main content area when viewing an application: resume PDF, optional
 * video pitch modal, and optional about section.
 */
export default function ApplicationPageContent({
  publicId,
  slug,
  application,
  refetchApplication,
  isVideoModalOpen,
  onCloseVideoModal,
  trackViews = true,
}: ApplicationPageContentProps) {
  return (
    <div className="pb-12">
      {trackViews ? <ViewTracker publicId={publicId} slug={slug} /> : null}
      <div className="space-y-12">
        <section className={`${ADMIN_PANEL_CLASS} overflow-hidden`}>
          {!application.cv_url?.trim() ? (
            <div className="px-6 py-16 text-center sm:px-8">
              <p className="text-base font-medium text-[var(--ink)]">
                Résumé not added yet
              </p>
              <p className="mt-2 text-sm text-[var(--muted)]">
                Add a CV on the application form before you publish.
              </p>
            </div>
          ) : application.cv_exists === false ? (
            <CvUnavailableWithRetry onRetry={refetchApplication} />
          ) : (
            <PDFViewer
              url={application.cv_url}
              publicId={publicId}
              slug={slug}
              cvFilename={application.cv_filename}
              useOriginalCvFilename={application.use_original_cv_filename}
            />
          )}
        </section>

        {isVideoModalOpen && (
          <VideoModal
            videoUrl={application.video_url}
            onClose={onCloseVideoModal}
          />
        )}
      </div>
    </div>
  );
}
