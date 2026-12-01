"use client";

import { ADMIN_FIELDSET_CLASS } from "@/components/admin/admin-chrome";
import {
  ApplicationFormFieldRow,
  FIELD_IDLE_TIP,
  FIELD_READY_TIP,
} from "@/components/forms/ApplicationFormSinglePageLayout";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Button from "@/components/ui/Button";
import Switch from "@/components/ui/Switch";
import PrimaryCvLibraryModal from "@/components/forms/PrimaryCvLibraryModal";
import TailoredCvModal from "@/components/forms/TailoredCvModal";
import { getCvDownloadFilenamePreview } from "@/lib/utils/cv-filename";
import type { ApplicationCvType } from "@/lib/types/application";
import type { PrimaryCv } from "@/lib/types/primary-cv";
import { useEffect, useRef, useState } from "react";

function CvFilenamePreview({
  name,
  previewUrl,
}: {
  name: string;
  previewUrl?: string | null;
}) {
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <span className="min-w-0 truncate text-sm text-[var(--ink)]" title={name}>
        {name}
      </span>
      {previewUrl ? (
        <a
          href={previewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 text-sm font-medium text-[var(--ink)] underline decoration-[var(--ink)]/30 underline-offset-2 hover:decoration-[var(--ink)]"
        >
          Preview
        </a>
      ) : null}
    </div>
  );
}

interface CvSourceFieldProps {
  /** Create form vs edit form — controls the "Current" summary. */
  isEdit: boolean;
  /** Saved / initial CV filename (not the in-progress selection). */
  currentFilename: string | null;
  currentType: ApplicationCvType | null;
  currentUrl: string;
  cvUrlExists?: boolean;
  /** Resolves false when storage still has no file. */
  onRetryCvCheck?: () => Promise<boolean | void>;

  mode: ApplicationCvType;
  primaryCvs: PrimaryCv[];
  primaryCvsLoading: boolean;
  selectedPrimaryId: string | null;
  /** In-progress tailored upload (not saved yet). */
  pendingFile: File | null;
  error?: string;

  onSelectPrimary: (primaryId: string) => void;
  onSwitchToTailored: () => void;
  onSwitchToPrimary: () => void;
  onPendingFileChange: (file: File | null) => void | Promise<void>;
  /** When set, users can manage the primary library from this form (modal). */
  onPrimaryLibraryChange?: (items: PrimaryCv[]) => void;

  switchToPrimaryConfirmOpen: boolean;
  onConfirmSwitchToPrimary: () => void;
  onCancelSwitchToPrimary: () => void;

  slug: string;
  /** Candidate names for the generated download filename preview. */
  firstName?: string | null;
  lastName?: string | null;
  /** When true, recruiters download with the original PDF name. */
  useOriginalCvFilename?: boolean;
  onUseOriginalCvFilenameChange?: (useOriginal: boolean) => void;
  /** True while tailored CV is uploading on Save (F8-051 / F8-055). */
  uploading?: boolean;
  /** True while the selected PDF content digest is still computing. */
  preparing?: boolean;
  /** Disable file choose/remove for the full Save lifecycle (not only upload). */
  disabled?: boolean;
  /**
   * `checklist` is one Résumé row: Use library résumé / Upload one for this role,
   * plus the download-name result row.
   */
  variant?: "default" | "checklist";
}

/**
 * Single CV section: current summary (edit), change source (radios), download name.
 */
export default function CvSourceField({
  isEdit,
  currentFilename,
  currentType,
  currentUrl,
  cvUrlExists = true,
  onRetryCvCheck,
  mode,
  primaryCvs,
  primaryCvsLoading,
  selectedPrimaryId,
  pendingFile,
  error,
  onSelectPrimary,
  onSwitchToTailored,
  onSwitchToPrimary,
  onPendingFileChange,
  onPrimaryLibraryChange,
  switchToPrimaryConfirmOpen,
  onConfirmSwitchToPrimary,
  onCancelSwitchToPrimary,
  slug,
  firstName,
  lastName,
  useOriginalCvFilename = false,
  onUseOriginalCvFilenameChange,
  uploading = false,
  preparing = false,
  disabled = false,
  variant = "default",
}: CvSourceFieldProps) {
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [tailoredModalOpen, setTailoredModalOpen] = useState(false);
  const [checkingCv, setCheckingCv] = useState(false);
  const [cvRecheckNote, setCvRecheckNote] = useState<string | null>(null);
  const chooseTailoredTriggerRef = useRef<HTMLButtonElement>(null);
  const selectedPrimary = primaryCvs.find((cv) => cv.id === selectedPrimaryId);
  const hasPrimaryCvs = primaryCvs.length > 0;
  const canManageLibrary = typeof onPrimaryLibraryChange === "function";
  /** Create-only lock while library loads (F15-049); edit keeps saved cv_type. */
  const lockCvSourceWhileLoading = !isEdit && primaryCvsLoading;
  const sourceLocked = disabled || lockCvSourceWhileLoading;

  const hasSavedTailored =
    isEdit &&
    currentType === "tailored" &&
    Boolean(currentUrl.trim() || currentFilename);
  const hasCvSelection =
    mode === "primary"
      ? Boolean(selectedPrimaryId)
      : Boolean(pendingFile) || hasSavedTailored;
  const generatedPreview = getCvDownloadFilenamePreview({
    slug,
    firstName,
    lastName,
  });
  const originalName =
    mode === "primary"
      ? selectedPrimary?.filename?.trim() || null
      : pendingFile?.name?.trim() ||
        (hasSavedTailored ? currentFilename?.trim() || null : null);
  const usingOriginal = Boolean(useOriginalCvFilename && originalName);
  const downloadName = usingOriginal
    ? originalName!
    : generatedPreview.filename;
  const downloadNameLooksIncomplete = !usingOriginal && !generatedPreview.isComplete;
  const canUseOriginalName = Boolean(originalName);
  const tailoredSummary =
    pendingFile?.name ||
    (hasSavedTailored ? currentFilename || "Saved PDF for this role" : null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(
    null,
  );
  useEffect(() => {
    if (!pendingFile) {
      setPendingPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setPendingPreviewUrl((prev) => {
      if (prev && prev !== url) URL.revokeObjectURL(prev);
      return url;
    });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [pendingFile]);

  const activeCvPreviewUrl =
    mode === "primary"
      ? selectedPrimary?.url?.trim() || null
      : pendingPreviewUrl ||
        (hasSavedTailored && cvUrlExists !== false
          ? currentUrl.trim() || null
          : null);
  const activeCvFilename =
    mode === "primary"
      ? selectedPrimary?.label?.trim() ||
        selectedPrimary?.filename?.trim() ||
        null
      : tailoredSummary;

  const downloadNameControl = hasCvSelection ? (
    <div className="flex items-center gap-3">
      <div
        id="application-cv-download-name"
        className={`min-w-0 flex-1 truncate rounded-xl border-0 bg-[var(--white)] px-3.5 py-1.5 ring-1 ring-inset ring-[var(--ink)]/15 sm:text-sm sm:leading-6 ${
          downloadNameLooksIncomplete
            ? "text-[var(--muted)]"
            : "text-[var(--ink)]"
        }`}
        aria-live="polite"
        title={downloadName}
      >
        {downloadName}
      </div>
      <label className="flex shrink-0 items-center gap-2 text-sm text-[var(--muted)]">
        <span className="hidden sm:inline">Original name</span>
        <Switch
          checked={useOriginalCvFilename && canUseOriginalName}
          disabled={disabled || !canUseOriginalName || !onUseOriginalCvFilenameChange}
          onCheckedChange={(checked) =>
            onUseOriginalCvFilenameChange?.(checked)
          }
          aria-label="Use original file name"
        />
      </label>
    </div>
  ) : null;

  /** Radio only switches mode — the PDF dialog opens from Choose a PDF / Manage. */
  const selectTailored = () => {
    if (sourceLocked) return;
    onSwitchToTailored();
  };

  const openTailoredPicker = () => {
    if (sourceLocked) return;
    if (mode !== "tailored") {
      onSwitchToTailored();
    }
    setTailoredModalOpen(true);
  };

  const libraryModal = canManageLibrary ? (
    <PrimaryCvLibraryModal
      open={libraryModalOpen}
      onClose={() => setLibraryModalOpen(false)}
      onLibraryChange={onPrimaryLibraryChange!}
      initialItems={primaryCvsLoading ? undefined : primaryCvs}
      selectedPrimaryId={mode === "primary" ? selectedPrimaryId : null}
      onSelectPrimary={(id) => {
        const replacingSavedTailored =
          mode === "tailored" &&
          isEdit &&
          currentType === "tailored" &&
          Boolean(currentUrl.trim()) &&
          !pendingFile;
        if (replacingSavedTailored) {
          setLibraryModalOpen(false);
        }
        onSelectPrimary(id);
      }}
    />
  ) : null;

  const tailoredModal = (
    <TailoredCvModal
      open={tailoredModalOpen}
      onClose={() => setTailoredModalOpen(false)}
      pendingFile={pendingFile}
      onPendingFileChange={onPendingFileChange}
      savedUrl={hasSavedTailored ? currentUrl : undefined}
      cvUrlExists={cvUrlExists}
      uploading={uploading}
      preparing={preparing}
      disabled={disabled}
      error={error}
      returnFocusRef={chooseTailoredTriggerRef}
    />
  );

  const tailoredPicker = (
    <div className="space-y-2">
      {mode === "tailored" && tailoredSummary ? (
        <CvFilenamePreview
          name={tailoredSummary}
          previewUrl={activeCvPreviewUrl}
        />
      ) : mode === "tailored" ? (
        <p className="text-sm text-[var(--muted)]">No file chosen</p>
      ) : null}
      <Button
        ref={chooseTailoredTriggerRef}
        type="button"
        variant="secondary"
        disabled={sourceLocked}
        onClick={openTailoredPicker}
      >
        {mode === "tailored" && tailoredSummary ? "Manage" : "Choose a PDF"}
      </Button>
    </div>
  );

  const switchConfirm = (
    <ConfirmDialog
      open={switchToPrimaryConfirmOpen}
      title="Replace tailored résumé with a library résumé?"
      message="Saving with a library résumé will remove this application’s tailored PDF from storage. Your profile résumé library is unchanged."
      confirmLabel="Choose a library résumé"
      cancelLabel="Keep tailored résumé"
      onConfirm={onConfirmSwitchToPrimary}
      onCancel={onCancelSwitchToPrimary}
    />
  );

  if (variant === "checklist") {
    const radioClass = `flex items-start gap-2.5 ${
      sourceLocked ? "cursor-not-allowed opacity-60" : "cursor-pointer"
    }`;
    return (
      <>
        <ApplicationFormFieldRow
          id="application-row-cv"
          label="File"
          tip={hasCvSelection ? FIELD_READY_TIP : FIELD_IDLE_TIP}
          tipTone={hasCvSelection ? "ready" : "idle"}
          align="top"
          hint="Choose one."
        >
          <div className="space-y-3">
            {lockCvSourceWhileLoading ? (
              <p className="text-sm text-[var(--muted)]" role="status">
                Loading your résumé library…
              </p>
            ) : null}

            <label className={radioClass}>
              <input
                type="radio"
                name="application-cv-source"
                className="mt-1 h-4 w-4 border-[var(--ink)]/30 text-[var(--ink)] focus:ring-[var(--ink)]"
                checked={mode === "primary"}
                disabled={sourceLocked || (!hasPrimaryCvs && !canManageLibrary)}
                onChange={() => onSwitchToPrimary()}
              />
              <span className="min-w-0 flex-1 space-y-2">
                <span className="block text-sm font-medium text-[var(--ink)]">
                  Use library résumé
                </span>
                {lockCvSourceWhileLoading ? null : !hasPrimaryCvs ? (
                  <div className="space-y-2">
                    <p className="text-sm leading-5 text-[var(--ink)]/80">
                      No résumés in your library yet.
                    </p>
                    {canManageLibrary ? (
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={disabled}
                        onClick={() => setLibraryModalOpen(true)}
                      >
                        Manage library
                      </Button>
                    ) : null}
                  </div>
                ) : mode === "primary" && activeCvFilename ? (
                  <div className="space-y-2">
                    <CvFilenamePreview
                      name={activeCvFilename}
                      previewUrl={activeCvPreviewUrl}
                    />
                    {canManageLibrary ? (
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={disabled}
                        onClick={() => setLibraryModalOpen(true)}
                      >
                        Manage library
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </span>
            </label>

            <label className={radioClass}>
              <input
                type="radio"
                name="application-cv-source"
                className="mt-1 h-4 w-4 border-[var(--ink)]/30 text-[var(--ink)] focus:ring-[var(--ink)]"
                checked={mode === "tailored"}
                disabled={sourceLocked}
                onChange={selectTailored}
              />
              <span className="min-w-0 flex-1 space-y-2">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-[var(--ink)]">
                    Upload one for this role
                  </span>
                  <span
                    className="rounded-md bg-[var(--paper)] px-1.5 py-0.5 text-xs font-semibold tracking-wide text-[var(--ink)]"
                    title="Pro plan — per-role uploads are a paid unlock"
                  >
                    Pro
                  </span>
                </span>
                <span className="block text-sm leading-5 text-[var(--ink)]/80">
                  Replaces the library résumé on this application only.
                </span>
                {mode === "tailored" ? tailoredPicker : null}
              </span>
            </label>

            {error ? (
              <p
                className="text-sm text-[var(--status-danger-fg)]"
                role="alert"
              >
                {error}
              </p>
            ) : null}
          </div>
        </ApplicationFormFieldRow>
        {hasCvSelection ? (
          <ApplicationFormFieldRow
            id="application-row-download-as"
            label="Recruiters download it as"
            layout="result"
            hint="Built from your name, company, and role. Turn on Original name to keep the PDF’s filename."
            tip={FIELD_READY_TIP}
            tipTone="ready"
          >
            {downloadNameControl}
          </ApplicationFormFieldRow>
        ) : null}
        {switchConfirm}
        {libraryModal}
        {tailoredModal}
      </>
    );
  }

  return (
    <fieldset className={`space-y-4 sm:space-y-5 ${ADMIN_FIELDSET_CLASS}`}>
      <legend className="text-base font-semibold text-[var(--ink)]">
        Résumé
      </legend>

      {/* Current (edit) */}
      {isEdit && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-[var(--ink)]">Current</p>
          {currentUrl.trim() || currentFilename ? (
            <div className="rounded-xl bg-[var(--white)] px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {currentType && (
                  <span className="shrink-0 rounded border border-[var(--ink)]/15 px-1.5 py-0.5 text-xs text-[var(--muted)]">
                    {currentType === "primary" ? "Primary library" : "Tailored"}
                  </span>
                )}
                {cvUrlExists !== false && currentUrl.trim() ? (
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 truncate text-sm font-medium text-[var(--ink)] hover:underline"
                  >
                    {currentFilename?.trim() || "Résumé.pdf"}
                  </a>
                ) : (
                  <span className="min-w-0 truncate text-sm font-medium text-[var(--ink)]">
                    {currentFilename?.trim() || "Résumé.pdf"}
                  </span>
                )}
              </div>
              {cvUrlExists === false && (
                <div
                  role="alert"
                  className="mt-2 rounded-xl border border-[var(--status-warning-fg)]/25 bg-[var(--status-warning-bg)] px-3 py-2 text-sm text-[var(--status-warning-fg)]"
                >
                  <p className="font-semibold">Résumé file missing</p>
                  <p className="mt-0.5 text-[var(--status-warning-fg)]">
                    The file is no longer in storage. Choose a library résumé or
                    upload a new tailored PDF below.
                  </p>
                  {onRetryCvCheck && (
                    <div className="mt-2">
                      <button
                        type="button"
                        disabled={checkingCv}
                        aria-busy={checkingCv}
                        onClick={() => {
                          void (async () => {
                            setCheckingCv(true);
                            setCvRecheckNote(null);
                            try {
                              const found = await onRetryCvCheck();
                              if (found === false) {
                                setCvRecheckNote(
                                  "Checked just now. The file is still not in storage.",
                                );
                              }
                            } catch {
                              setCvRecheckNote(
                                "Could not check storage. Try again.",
                              );
                            } finally {
                              setCheckingCv(false);
                            }
                          })();
                        }}
                        className="rounded-full bg-[var(--ink)] px-3 py-1.5 text-xs font-medium text-[var(--white)] hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {checkingCv ? "Checking…" : "Check again"}
                      </button>
                      {cvRecheckNote ? (
                        <p className="mt-2 text-xs" role="status">
                          {cvRecheckNote}
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-[var(--muted)]">
              No résumé on this application yet.
            </p>
          )}
        </div>
      )}

      {/* Change résumé */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-[var(--ink)]">
            {isEdit ? "Change résumé" : "Choose a résumé"}
          </p>
          {canManageLibrary && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setLibraryModalOpen(true)}
              disabled={disabled}
            >
              Manage
            </Button>
          )}
        </div>
        {!isEdit && (
          <p className="text-sm text-[var(--muted)]">
            Prefer a library résumé so you can reuse it across applications.
          </p>
        )}

        <div className="space-y-3">
          {/* F15-049: on create only, lock source radios until the library finishes
              loading so a mid-load choice cannot be overwritten. Edit keeps the
              saved cv_type, so locking there only blocks switching. */}
          {lockCvSourceWhileLoading && (
            <p className="text-xs text-[var(--muted)]" role="status">
              Loading your résumé library…
            </p>
          )}
          <label
            className={`flex items-start gap-2.5 ${
              sourceLocked
                ? "cursor-not-allowed opacity-60"
                : "cursor-pointer"
            }`}
          >
            <input
              type="radio"
              name="cvSource"
              className="mt-1 h-4 w-4 border-[var(--ink)]/30 text-[var(--ink)] focus:ring-[var(--ink)]"
              checked={mode === "primary"}
              disabled={sourceLocked || !hasPrimaryCvs}
              onChange={() => onSwitchToPrimary()}
            />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-[var(--ink)]">
                {isEdit && currentType === "tailored"
                  ? "Replace with a library résumé"
                  : isEdit && currentType === "primary"
                    ? "Use a different library résumé"
                    : "Use a library résumé"}
              </span>
              {!hasPrimaryCvs && !primaryCvsLoading && (
                <span className="mt-0.5 block text-xs text-[var(--muted)]">
                  No library résumés yet.
                  {canManageLibrary ? (
                    <>
                      {" "}
                      <button
                        type="button"
                        onClick={() => setLibraryModalOpen(true)}
                        disabled={disabled}
                        className="font-medium text-[var(--ink)] hover:opacity-80 disabled:opacity-50"
                      >
                        Upload one to your library
                      </button>
                    </>
                  ) : null}
                </span>
              )}
            </span>
          </label>

          {mode === "primary" && (
            <div className="ml-6 space-y-2">
              {primaryCvsLoading ? (
                <p className="text-sm text-[var(--muted)]">
                  Loading library résumés…
                </p>
              ) : hasPrimaryCvs ? (
                <>
                  <label className="block text-sm text-[var(--muted)]">
                    Choose from your library
                  </label>
                  <select
                    className="w-full rounded-xl border-0 bg-[var(--white)] px-3 py-2 text-sm text-[var(--ink)] shadow-sm outline-none ring-1 ring-inset ring-[var(--ink)]/15 focus:ring-2 focus:ring-inset focus:ring-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-50"
                    value={selectedPrimaryId ?? ""}
                    disabled={disabled}
                    onChange={(e) => onSelectPrimary(e.target.value)}
                  >
                    <option value="" disabled>
                      Select…
                    </option>
                    {primaryCvs.map((cv) => (
                      <option key={cv.id} value={cv.id}>
                        {cv.label?.trim() || cv.filename}
                      </option>
                    ))}
                  </select>
                  {selectedPrimary && (
                    <CvFilenamePreview
                      name={
                        selectedPrimary.label?.trim() ||
                        selectedPrimary.filename
                      }
                      previewUrl={selectedPrimary.url}
                    />
                  )}
                </>
              ) : canManageLibrary ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setLibraryModalOpen(true)}
                  disabled={disabled}
                >
                  Upload library résumé
                </Button>
              ) : null}
            </div>
          )}

          <label
            className={`flex items-start gap-2.5 ${
              sourceLocked
                ? "cursor-not-allowed opacity-60"
                : "cursor-pointer"
            }`}
          >
            <input
              type="radio"
              name="cvSource"
              className="mt-1 h-4 w-4 border-[var(--ink)]/30 text-[var(--ink)] focus:ring-[var(--ink)]"
              checked={mode === "tailored"}
              disabled={sourceLocked}
              onChange={selectTailored}
            />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-[var(--ink)]">
                Upload a different résumé
              </span>
              <span className="mt-0.5 block text-xs text-[var(--muted)]">
                Tailored files are removed from storage when you delete this
                application or switch back to a library résumé.
              </span>
            </span>
          </label>

          {mode === "tailored" ? (
            <div className="ml-6">{tailoredPicker}</div>
          ) : null}
        </div>

        {error && (
          <p className="text-sm text-[var(--status-danger-fg)]" role="alert">
            {error}
          </p>
        )}
      </div>

      {hasCvSelection ? (
        <div className="space-y-3 border-t border-[var(--ink)]/10 pt-4">
          <div>
            <p className="text-sm font-medium text-[var(--ink)]">
              Recruiters download it as
            </p>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Built from your name, company, and role. Turn on Original name to
              keep the PDF’s filename.
            </p>
          </div>
          {downloadNameControl}
        </div>
      ) : null}

      {switchConfirm}
      {libraryModal}
      {tailoredModal}
    </fieldset>
  );
}
