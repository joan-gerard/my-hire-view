'use client';

import { useState, useRef, useEffect } from 'react';
import { ADMIN_SECONDARY_CLASS } from '@/components/admin/admin-chrome';

interface FileUploadProps {
  /** Saved CV URL (from server). Shown when no pending file is selected. */
  value?: string;
  /** Called when user selects a file (not uploaded yet; upload happens on form submit). */
  pendingFile?: File | null;
  onPendingFileChange: (file: File | null) => void | Promise<void>;
  /** When false, hide the View link (e.g. CV missing in storage). When true or undefined, show View if value is set. Missing-file retry lives on CvSourceField. */
  cvUrlExists?: boolean;
  error?: string;
  /** Hide the top "Résumé (PDF)" label when nested in CvSourceField. */
  hideLabel?: boolean;
  /** Custom label for the file input affordance (accessibility / helper text). */
  chooseLabel?: string;
  /** True while the pending file is uploading on Save (F8-051 / F8-055). */
  uploading?: boolean;
  /** True while content digest for the selected file is still computing. */
  preparing?: boolean;
  /**
   * Disable choose/remove for the full Save lifecycle (validation + upload + final
   * save). Separate from `uploading` so the sublabel can still say “Saving…”.
   */
  disabled?: boolean;
}

const MAX_SIZE_BYTES = 3 * 1024 * 1024; // 3MB

export default function FileUpload({
  value,
  pendingFile,
  onPendingFileChange,
  cvUrlExists = true,
  error,
  hideLabel = false,
  chooseLabel = "Résumé (PDF)",
  uploading = false,
  preparing = false,
  disabled = false,
}: FileUploadProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const selectionLocked = disabled || uploading || preparing;

  // Create/revoke object URL for preview when pendingFile changes
  useEffect(() => {
    if (!pendingFile) {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    return () => URL.revokeObjectURL(url);
  }, [pendingFile]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Clear prior digest/selection errors first so a new pick (including
    // rejected type/size) does not keep showing “Couldn’t read that PDF”.
    setSelectionError(null);
    if (!file) {
      try {
        await onPendingFileChange(null);
      } catch {
        // Clear is best-effort.
      }
      return;
    }

    if (file.type !== 'application/pdf') {
      alert('Please upload a PDF file');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_SIZE_BYTES) {
      alert('File size must be less than 3MB');
      e.target.value = '';
      return;
    }

    try {
      await onPendingFileChange(file);
    } catch {
      setSelectionError(
        "Couldn’t read that PDF. Please choose the file again.",
      );
      e.target.value = '';
    }
  };

  const handleClearPending = () => {
    setSelectionError(null);
    void onPendingFileChange(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const openPicker = () => {
    if (selectionLocked) return;
    fileInputRef.current?.click();
  };

  const openPreview = () => {
    dialogRef.current?.showModal();
  };

  const closePreview = () => {
    dialogRef.current?.close();
  };

  const showPending = !!pendingFile;
  const showSaved = !showPending && !!value;
  const savedFileMissing = showSaved && !cvUrlExists;
  const canPreview = showPending && previewUrl;
  const statusLabel = showPending
    ? pendingFile!.name
    : savedFileMissing
      ? "Saved PDF is not in storage"
      : showSaved
        ? "Using the saved PDF for this role"
        : "No file chosen";

  return (
    <div>
      {!hideLabel && (
        <p className="block text-sm font-medium text-[var(--ink)]">
          {chooseLabel}
        </p>
      )}
      <div className={hideLabel ? "flex flex-col gap-2" : "mt-1 flex flex-col gap-2"}>
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            onChange={handleFileChange}
            aria-label={chooseLabel}
            disabled={selectionLocked}
            className="sr-only"
            tabIndex={-1}
          />
          <button
            type="button"
            onClick={openPicker}
            disabled={selectionLocked}
            className={ADMIN_SECONDARY_CLASS}
          >
            {chooseLabel}
          </button>
          <span
            className="min-w-0 truncate text-sm text-[var(--muted)]"
            aria-live="polite"
          >
            {statusLabel}
          </span>
          {showPending && (
            <button
              type="button"
              onClick={handleClearPending}
              disabled={selectionLocked}
              className="text-sm text-[var(--muted)] underline hover:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline"
            >
              Remove selection
            </button>
          )}
        </div>

        {showPending && pendingFile && (
          <div className="rounded border border-[var(--ink)]/10 bg-[var(--white)] p-3">
            <p className="text-sm font-medium text-[var(--ink)]">
              Selected: {pendingFile.name}
            </p>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {uploading
                ? "Uploading…"
                : preparing
                  ? "Preparing file…"
                  : disabled
                    ? "Saving…"
                    : "File will be uploaded when you save the application."}
            </p>
            {canPreview && (
              <button
                type="button"
                onClick={openPreview}
                className="mt-2 text-sm text-[var(--ink)] hover:opacity-80 hover:underline"
              >
                Preview PDF
              </button>
            )}
          </div>
        )}

        {canPreview && (
          <dialog
            ref={dialogRef}
            onCancel={closePreview}
            className="w-[90vw] max-w-4xl rounded-[28px] border border-[var(--ink)]/8 bg-[var(--white)] p-0 shadow-xl backdrop:bg-black/50"
          >
            <div className="flex items-center justify-between border-b border-[var(--ink)]/10 px-4 py-2">
              <span className="text-sm font-medium text-[var(--ink)]">
                Résumé preview
              </span>
              <button
                type="button"
                onClick={closePreview}
                className="rounded px-2 py-1 text-sm text-[var(--muted)] hover:bg-[var(--white)] hover:text-[var(--ink)]"
                aria-label="Close preview"
              >
                Close
              </button>
            </div>
            <div className="p-2">
              <iframe
                src={previewUrl!}
                title="Résumé preview"
                className="h-[70vh] w-full rounded border border-[var(--ink)]/10"
              />
            </div>
          </dialog>
        )}

        {showSaved && cvUrlExists && (
          <p className="text-sm text-[var(--muted)]">
            Résumé uploaded:{' '}
            <a
              href={value}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--ink)] hover:underline"
            >
              View
            </a>
          </p>
        )}
        {showSaved && !cvUrlExists && (
          <div
            role="alert"
            className="rounded-xl border border-[var(--status-warning-fg)]/25 bg-[var(--status-warning-bg)] px-3 py-2 text-sm text-[var(--status-warning-fg)]"
          >
            <p className="font-semibold">Résumé file not found in storage</p>
            <p className="mt-0.5 text-[var(--status-warning-fg)]">
              The file may have been removed from storage (e.g. Cloudflare R2).
              Please upload a new résumé below to replace it.
            </p>
          </div>
        )}
      </div>
      {error && (
        <p className="mt-1 text-sm text-[var(--status-danger-fg)]">{error}</p>
      )}
      {!error && selectionError && (
        <p className="mt-1 text-sm text-[var(--status-danger-fg)]" role="alert">
          {selectionError}
        </p>
      )}
    </div>
  );
}
