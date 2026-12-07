"use client";

import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Button from "@/components/ui/Button";
import {
  ADMIN_ICON_SECONDARY_CLASS,
  ADMIN_PANEL_CLASS,
} from "@/components/admin/admin-chrome";
import AdminTooltip from "@/components/admin/AdminTooltip";
import {
  EllipsisIcon,
  ExternalLinkIcon,
  TrashIcon,
} from "@/components/admin/icons";
import PrimaryCvUsedByPreview from "@/components/forms/PrimaryCvUsedByPreview";
import type { PrimaryCv, PrimaryCvApplicationPreview } from "@/lib/types/primary-cv";
import {
  PRIMARY_CV_MAX_PER_USER,
  primaryCvDeleteConfirmLabel,
  primaryCvDeleteConfirmMessage,
  primaryCvPostDeleteStatusMessage,
} from "@/lib/types/primary-cv";
import { notifyOnboardingChecklistChanged } from "@/lib/utils/onboarding-checklist-sync";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";

export type PrimaryCvLibrarySectionProps = {
  /** Called whenever the library list is refreshed after load/upload/delete. */
  onLibraryChange?: (items: PrimaryCv[]) => void;
  /**
   * Omit the outer card chrome (for embedding in a modal).
   * Delete always confirms (inline here so we do not nest native dialogs).
   */
  embedded?: boolean;
  /**
   * True while an upload or delete request is in flight (not initial load).
   * Manage library uses this to block Escape / backdrop / Done until finished.
   */
  onMutationBusyChange?: (busy: boolean) => void;
  /**
   * Known library from the parent form. When set (including `[]`), skip the
   * initial Loading… flash and still refresh in the background.
   */
  initialItems?: PrimaryCv[];
  /** Currently selected primary for this application (Manage library modal). */
  selectedId?: string | null;
  /** Choose a primary for this application from the modal list. */
  onSelect?: (id: string) => void;
};

type PendingDelete = {
  cv: PrimaryCv;
  applicationsCount: number;
  usedBy: PrimaryCvApplicationPreview[];
};

function PrimaryCvRowMenu({
  url,
  disabled,
  onDelete,
  triggerRef,
}: {
  url: string;
  disabled: boolean;
  onDelete: () => void;
  /** Used to restore focus after an inline delete confirm is cancelled. */
  triggerRef?: Ref<HTMLButtonElement>;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const assignTriggerRef = (node: HTMLButtonElement | null) => {
    buttonRef.current = node;
    if (!triggerRef) return;
    if (typeof triggerRef === "function") {
      triggerRef(node);
    } else {
      triggerRef.current = node;
    }
  };

  const closeMenu = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) {
      queueMicrotask(() => {
        buttonRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function menuItems(root: HTMLElement): HTMLElement[] {
      return [
        ...root.querySelectorAll<HTMLElement>(
          '[role="menuitem"]:not(:disabled)',
        ),
      ];
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
        return;
      }
      if (
        event.key !== "ArrowDown" &&
        event.key !== "ArrowUp" &&
        event.key !== "Home" &&
        event.key !== "End"
      ) {
        return;
      }
      const root = menuRef.current;
      if (!root?.contains(document.activeElement)) return;
      const items = menuItems(root);
      if (items.length === 0) return;
      event.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLElement);
      let next = 0;
      if (event.key === "ArrowDown") {
        next = current < 0 ? 0 : (current + 1) % items.length;
      } else if (event.key === "ArrowUp") {
        next =
          current < 0 ? items.length - 1 : (current - 1 + items.length) % items.length;
      } else if (event.key === "End") {
        next = items.length - 1;
      }
      items[next]?.focus();
    }

    function handleFocusOut(event: FocusEvent) {
      const next = event.relatedTarget as Node | null;
      // Safari reports no next target on mousedown inside the menu, which
      // closed it before View or Delete received the click. Outside clicks
      // are handled by handleClickOutside.
      if (!next || menuRef.current?.contains(next)) return;
      setOpen(false);
    }

    const firstItem = menuRef.current?.querySelector<HTMLElement>(
      '[role="menuitem"]:not(:disabled)',
    );
    firstItem?.focus();

    document.addEventListener("click", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    const root = menuRef.current;
    root?.addEventListener("focusout", handleFocusOut);
    return () => {
      document.removeEventListener("click", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      root?.removeEventListener("focusout", handleFocusOut);
    };
  }, [open, closeMenu]);

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <AdminTooltip label="More options">
        <button
          ref={assignTriggerRef}
          type="button"
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          className={ADMIN_ICON_SECONDARY_CLASS}
          aria-label="More options"
          aria-expanded={open}
          aria-haspopup="menu"
        >
          <EllipsisIcon className="h-4 w-4" />
        </button>
      </AdminTooltip>
      {open ? (
        <div
          className="absolute right-0 top-full z-50 mt-1 w-40 rounded-xl border border-[var(--ink)]/10 bg-[var(--white)] py-1 shadow-lg"
          role="menu"
        >
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--ink)]/[0.04]"
            role="menuitem"
            tabIndex={-1}
            onClick={() => setOpen(false)}
          >
            <ExternalLinkIcon className="h-4 w-4" />
            View
          </a>
          <button
            type="button"
            className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)] disabled:opacity-40"
            role="menuitem"
            tabIndex={-1}
            disabled={disabled}
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          >
            <TrashIcon className="h-4 w-4" />
            Delete
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Native radios share one name. A fieldset names the group without putting
 * radiogroup on a list (list items are not radio children).
 */
function LibraryResumeList({
  selectable,
  className,
  children,
}: {
  selectable: boolean;
  className: string;
  children: ReactNode;
}) {
  const list = <ul className={className}>{children}</ul>;
  if (!selectable) return list;
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="sr-only">Library résumés for this application</legend>
      {list}
    </fieldset>
  );
}

/**
 * Upload and manage up to 5 primary CVs (profile page or application-form modal).
 */
export default function PrimaryCvLibrarySection({
  onLibraryChange,
  embedded = false,
  onMutationBusyChange,
  initialItems,
  selectedId = null,
  onSelect,
}: PrimaryCvLibrarySectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const onLibraryChangeRef = useRef(onLibraryChange);
  onLibraryChangeRef.current = onLibraryChange;
  const onMutationBusyChangeRef = useRef(onMutationBusyChange);
  onMutationBusyChangeRef.current = onMutationBusyChange;
  /** Serializes upload vs delete so a later `load()` cannot wipe the other op's UI. */
  const opLockRef = useRef<"idle" | "upload" | "delete">("idle");
  /** Bumped on every `load()` so a slower in-flight GET cannot apply stale items. */
  const loadGenerationRef = useRef(0);
  /** False after unmount — blocks mutation follow-up `load()` / parent callbacks. */
  const mountedRef = useRef(true);
  const seededFromParent = initialItems !== undefined;
  const [items, setItems] = useState<PrimaryCv[]>(() => initialItems ?? []);
  const [loading, setLoading] = useState(!seededFromParent);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  /** Focus lands here when an embedded delete confirm opens (V21). */
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  /** Row "More options" triggers — restore focus here when cancel closes confirm. */
  const rowMenuTriggerRefs = useRef(new Map<string, HTMLButtonElement>());
  const deleteTitleId = useId();
  const deleteDescId = useId();

  useEffect(() => {
    if (!embedded || !pendingDelete) return;
    deleteCancelRef.current?.focus();
  }, [embedded, pendingDelete]);

  const applyItems = useCallback((next: PrimaryCv[]) => {
    if (!mountedRef.current) return;
    setItems(next);
    onLibraryChangeRef.current?.(next);
  }, []);

  const load = useCallback(async (): Promise<boolean> => {
    if (!mountedRef.current) return false;
    const generation = ++loadGenerationRef.current;
    try {
      setError(null);
      const res = await fetch("/api/profile/primary-cvs", {
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));
      if (
        !mountedRef.current ||
        generation !== loadGenerationRef.current
      ) {
        return false;
      }
      if (!res.ok) {
        setError(json.error ?? "Failed to load résumé library");
        return false;
      }
      applyItems((json.data as PrimaryCv[]) ?? []);
      return true;
    } catch {
      if (
        !mountedRef.current ||
        generation !== loadGenerationRef.current
      ) {
        return false;
      }
      setError("Failed to load résumé library");
      return false;
    } finally {
      if (
        mountedRef.current &&
        generation === loadGenerationRef.current
      ) {
        setLoading(false);
      }
    }
  }, [applyItems]);

  useEffect(() => {
    mountedRef.current = true;
    void load();
    return () => {
      mountedRef.current = false;
      // Invalidate in-flight GETs so an unmounted Manage-library instance cannot
      // call onLibraryChange after a newer modal upload (close/reopen race).
      loadGenerationRef.current += 1;
      onMutationBusyChangeRef.current?.(false);
    };
  }, [load]);

  useEffect(() => {
    onMutationBusyChangeRef.current?.(uploading || deleting);
  }, [uploading, deleting]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type !== "application/pdf") {
      setError("Only PDF files are allowed.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError("File size must be less than 3MB.");
      return;
    }
    if (loading || opLockRef.current !== "idle") return;
    opLockRef.current = "upload";
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/profile/primary-cvs", {
        method: "POST",
        body: fd,
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));
      if (!mountedRef.current) return;
      if (!res.ok) {
        setError(json.error ?? "Upload failed");
        return;
      }
      await load();
      notifyOnboardingChecklistChanged();
    } catch {
      if (mountedRef.current) {
        setError("Upload failed");
      }
    } finally {
      opLockRef.current = "idle";
      if (mountedRef.current) {
        setUploading(false);
      }
    }
  };

  const performDelete = async (cv: PrimaryCv): Promise<boolean> => {
    if (opLockRef.current !== "idle") return false;
    opLockRef.current = "delete";
    setError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/profile/primary-cvs?id=${cv.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));
      if (!mountedRef.current) return false;
      if (!res.ok) {
        setError(json.error ?? "Failed to delete library résumé");
        return false;
      }
      const affected = Number(json.applications_affected ?? 0);
      // `load()` clears `error` at start; restore still-referenced warning after
      // refresh (including when refresh fails so the user still sees the risk).
      const refreshed = await load();
      notifyOnboardingChecklistChanged();
      if (!mountedRef.current) return false;
      const status = primaryCvPostDeleteStatusMessage({
        applicationsAffected: affected,
        refreshed,
      });
      if (status) {
        setError(status);
      }
      return true;
    } catch {
      if (mountedRef.current) {
        setError("Failed to delete library résumé");
      }
      return false;
    } finally {
      opLockRef.current = "idle";
      if (mountedRef.current) {
        setDeleting(false);
      }
    }
  };

  const requestDelete = (cv: PrimaryCv) => {
    if (loading || opLockRef.current !== "idle") return;
    const applicationsCount = Math.max(0, cv.applications_count ?? 0);
    setPendingDelete({
      cv,
      applicationsCount,
      usedBy: cv.used_by ?? [],
    });
  };

  const cancelPendingDelete = () => {
    if (deleting) return;
    const cvId = pendingDelete?.cv.id;
    setPendingDelete(null);
    if (!cvId) return;
    queueMicrotask(() => {
      rowMenuTriggerRefs.current.get(cvId)?.focus();
    });
  };

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    const { cv } = pendingDelete;
    const ok = await performDelete(cv);
    if (ok && mountedRef.current) {
      setPendingDelete(null);
    }
  };

  const atLimit = items.length >= PRIMARY_CV_MAX_PER_USER;
  const libraryBusy = loading || uploading || deleting;
  const deleteMessage = pendingDelete
    ? primaryCvDeleteConfirmMessage(pendingDelete.applicationsCount)
    : "";
  const deleteConfirmLabel = pendingDelete
    ? primaryCvDeleteConfirmLabel(pendingDelete.applicationsCount)
    : "Delete";

  const body = (
    <>
      {!embedded && (
        <>
          <h2 className="font-heading text-base font-semibold tracking-[-0.02em] text-[var(--ink)]">
            Résumé library
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Upload up to {PRIMARY_CV_MAX_PER_USER} résumé PDFs to reuse on new
            applications. Deleting a library résumé removes it from storage;
            applications that still pointed at it will show a missing-résumé
            warning on the dashboard.
          </p>
        </>
      )}

      {error && (
        <p
          className={`${embedded ? "mt-0" : "mt-3"} rounded-xl border border-[var(--status-warning-fg)]/20 bg-[var(--status-warning-bg)] p-3 text-sm text-[var(--status-warning-fg)]`}
          role="status"
        >
          {error}
        </p>
      )}

      {loading ? (
        <p
          className={`${embedded && !error ? "mt-0" : "mt-4"} text-sm text-[var(--muted)]`}
        >
          Loading…
        </p>
      ) : items.length === 0 ? (
        <p
          className={`${embedded && !error ? "mt-0" : "mt-4"} text-sm text-[var(--muted)]`}
        >
          No library résumés yet.
        </p>
      ) : (
        <LibraryResumeList
          selectable={Boolean(onSelect)}
          className={`${embedded && !error ? "mt-0" : "mt-4"} space-y-2`}
        >
          {items.map((cv) => {
            const title = cv.label?.trim() || cv.filename;
            const selected = Boolean(onSelect) && selectedId === cv.id;
            const confirmingThis =
              embedded && pendingDelete?.cv.id === cv.id;
            const rowClass = `flex min-h-11 items-center gap-2.5 rounded-xl border px-3 py-2 ${
              confirmingThis
                ? "border-[var(--status-warning-fg)]/30 bg-[var(--status-warning-bg)]"
                : selected
                  ? "border-[var(--ink)]/20 bg-[var(--paper)]"
                  : "border-[var(--ink)]/10 bg-[var(--white)]"
            }`;
            const rowBusy = libraryBusy || pendingDelete !== null;
            const applicationsCount = Math.max(0, cv.applications_count ?? 0);
            const usageLabel =
              applicationsCount === 1
                ? "Used by 1 application"
                : `Used by ${applicationsCount} applications`;

            return (
              <li key={cv.id} className="space-y-2">
                <div className={rowClass}>
                  {onSelect ? (
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                      <input
                        type="radio"
                        name="primary-cv-library-select"
                        value={cv.id}
                        checked={selected}
                        disabled={rowBusy}
                        onChange={() => onSelect(cv.id)}
                        className="size-4 shrink-0 accent-[var(--ink)]"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-[var(--ink)]">
                          {title}
                        </span>
                        {cv.label?.trim() ? (
                          <span className="block truncate text-xs text-[var(--muted)]">
                            {cv.filename}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  ) : (
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[var(--ink)]">
                        {title}
                      </p>
                      {cv.label?.trim() ? (
                        <p className="truncate text-xs text-[var(--muted)]">
                          {cv.filename}
                        </p>
                      ) : null}
                    </div>
                  )}
                  <span
                    className="shrink-0 tabular-nums text-sm text-[var(--muted)]"
                    title={usageLabel}
                  >
                    <span className="sr-only">{usageLabel}</span>
                    <span aria-hidden="true">{applicationsCount}</span>
                  </span>
                  <PrimaryCvRowMenu
                    url={cv.url}
                    disabled={rowBusy}
                    onDelete={() => requestDelete(cv)}
                    triggerRef={(node) => {
                      if (node) {
                        rowMenuTriggerRefs.current.set(cv.id, node);
                      } else {
                        rowMenuTriggerRefs.current.delete(cv.id);
                      }
                    }}
                  />
                </div>
                {confirmingThis && pendingDelete ? (
                  <div
                    className="space-y-3 rounded-xl border border-[var(--status-warning-fg)]/25 bg-[var(--status-warning-bg)] p-3"
                    role="alertdialog"
                    aria-labelledby={deleteTitleId}
                    aria-describedby={deleteDescId}
                  >
                    <h3
                      id={deleteTitleId}
                      className="font-heading text-sm font-semibold tracking-[-0.02em] text-[var(--status-warning-fg)]"
                    >
                      Delete library résumé?
                    </h3>
                    <p
                      id={deleteDescId}
                      className="text-sm text-[var(--status-warning-fg)]"
                    >
                      {deleteMessage}
                    </p>
                    {pendingDelete.applicationsCount > 0 ? (
                      <PrimaryCvUsedByPreview
                        applications={pendingDelete.usedBy}
                        totalCount={pendingDelete.applicationsCount}
                        tone="warning"
                      />
                    ) : null}
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        ref={deleteCancelRef}
                        type="button"
                        variant="secondary"
                        disabled={deleting}
                        onClick={cancelPendingDelete}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        loading={deleting}
                        loadingLabel="Deleting…"
                        onClick={() => void confirmDelete()}
                      >
                        {deleteConfirmLabel}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </LibraryResumeList>
      )}

      <div className="mt-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={(e) => void handleUpload(e)}
        />
        <Button
          type="button"
          variant="secondary"
          disabled={libraryBusy || atLimit || pendingDelete !== null}
          onClick={() => fileInputRef.current?.click()}
          title={
            loading
              ? "Wait for the library to finish loading"
              : atLimit
                ? `Limit of ${PRIMARY_CV_MAX_PER_USER} library résumés reached`
                : undefined
          }
        >
          {uploading ? "Uploading…" : "Upload library résumé"}
        </Button>
        {atLimit && (
          <p className="mt-2 text-xs text-[var(--muted)]">
            Limit of {PRIMARY_CV_MAX_PER_USER} reached. Delete one to upload
            another.
          </p>
        )}
      </div>

      {!embedded && (
        <ConfirmDialog
          open={pendingDelete !== null}
          title="Delete library résumé?"
          message={deleteMessage}
          confirmLabel={deleteConfirmLabel}
          cancelLabel="Cancel"
          confirming={deleting}
          confirmLoadingLabel="Deleting…"
          confirmVariant="danger"
          onConfirm={() => void confirmDelete()}
          onCancel={cancelPendingDelete}
        >
          {pendingDelete && pendingDelete.applicationsCount > 0 ? (
            <PrimaryCvUsedByPreview
              applications={pendingDelete.usedBy}
              totalCount={pendingDelete.applicationsCount}
            />
          ) : null}
        </ConfirmDialog>
      )}
    </>
  );

  if (embedded) {
    return <div className="space-y-0">{body}</div>;
  }

  return (
    <section className={`${ADMIN_PANEL_CLASS} p-5 sm:p-6`}>
      {body}
    </section>
  );
}
