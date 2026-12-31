import { getVersion } from "@tauri-apps/api/app";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCw,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { APP_FALLBACK_VERSION } from "../../lib/changelog";
import { formatBytes } from "../../lib/format";
import { isTauriRuntime } from "../../lib/ipc/client";
import { useSweepStore } from "../../store/useSweepStore";

export interface UpdateModalProps {
  open: boolean;
  onClose: () => void;
}

function formatReleaseDate(dateStr?: string): string | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function UpdateModal({ open, onClose }: UpdateModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const updatePhase = useSweepStore((s) => s.updatePhase);
  const availableUpdate = useSweepStore((s) => s.availableUpdate);
  const updateProgress = useSweepStore((s) => s.updateProgress);
  const updateError = useSweepStore((s) => s.updateError);
  const checkForUpdates = useSweepStore((s) => s.checkForUpdates);
  const installAvailableUpdate = useSweepStore(
    (s) => s.installAvailableUpdate,
  );
  const relaunchToApplyUpdate = useSweepStore((s) => s.relaunchToApplyUpdate);

  const [runtimeVersion, setRuntimeVersion] =
    useState<string>(APP_FALLBACK_VERSION);

  useEffect(() => {
    if (!isTauriRuntime()) return;

    let cancelled = false;
    void getVersion()
      .then((v) => {
        if (!cancelled && v.trim()) {
          setRuntimeVersion(v.trim());
        }
      })
      .catch(() => {
        // Fall back to bundled manifest version
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Synchronize native <dialog> top-layer modal state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          // jsdom fallback where HTMLDialogElement.prototype.showModal is unimplemented
          dialog.setAttribute("open", "");
        }
      }
    } else if (dialog.open || dialog.hasAttribute("open")) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
      dialog.returnValue = "";
    }
  }, [open]);

  const isDownloading = updatePhase === "downloading";
  const currentVersion = (
    availableUpdate?.currentVersion ?? runtimeVersion
  ).replace(/^v/i, "");
  const formattedDate = formatReleaseDate(availableUpdate?.date);

  const handleClose = () => {
    if (isDownloading) return;
    onClose();
  };

  const handleDialogCancel = (event: React.SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    if (!isDownloading) {
      onClose();
    }
  };

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    if (open && !isDownloading) {
      onClose();
    }
  };

  if (!open) {
    return null;
  }

  const heading =
    updatePhase === "checking"
      ? "Checking for Updates…"
      : updatePhase === "up-to-date"
        ? "You're Up to Date"
        : updatePhase === "available"
          ? "Update Available"
          : updatePhase === "downloading"
            ? "Downloading Update…"
            : updatePhase === "ready"
              ? "Update Ready to Install"
              : updatePhase === "error"
                ? "Update Check Failed"
                : "Software Updates";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={handleDialogCancel}
      onClose={handleDialogClose}
      onClick={(event) => {
        if (event.target === dialogRef.current && !isDownloading) {
          onClose();
        }
      }}
      className="mac-dialog"
    >
      <div className="flex max-h-[calc(100vh-48px)] w-[480px] max-w-full flex-col overflow-hidden rounded-2xl border border-black/[0.12] bg-white/95 text-neutral-900 shadow-2xl backdrop-blur-2xl dark:border-white/[0.14] dark:bg-neutral-900/95 dark:text-neutral-100">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.07] px-5 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-500/10 text-blue-600 dark:border-blue-400/25 dark:bg-blue-400/15 dark:text-blue-300">
              {updatePhase === "up-to-date" || updatePhase === "ready" ? (
                <CheckCircle2
                  className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : updatePhase === "error" ? (
                <AlertTriangle
                  className="h-5 w-5 text-red-600 dark:text-red-400"
                  aria-hidden="true"
                />
              ) : updatePhase === "available" ? (
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              ) : (
                <RefreshCw
                  className={`h-5 w-5 ${
                    updatePhase === "checking" || isDownloading
                      ? "animate-spin"
                      : ""
                  }`}
                  aria-hidden="true"
                />
              )}
            </div>
            <div>
              <h2
                id={titleId}
                className="text-[15px] font-semibold tracking-tight text-neutral-900 dark:text-neutral-100"
              >
                {heading}
              </h2>
              <p className="mt-0.5 text-[12px] text-neutral-600 dark:text-neutral-400">
                Mac Sweep Apple Silicon updates via GitHub Releases
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isDownloading}
            aria-label="Close Updates dialog"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-black/[0.06] hover:text-neutral-900 disabled:cursor-not-allowed disabled:opacity-40 dark:text-neutral-400 dark:hover:bg-white/[0.08] dark:hover:text-neutral-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="mac-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4 text-[12.5px]">
          {updatePhase === "checking" && (
            <div className="flex items-center gap-3 py-3 text-neutral-600 dark:text-neutral-300">
              <RefreshCw
                className="h-4 w-4 shrink-0 animate-spin text-blue-600 dark:text-blue-400"
                aria-hidden="true"
              />
              <span>
                Contacting GitHub Releases for the latest signed version…
              </span>
            </div>
          )}

          {updatePhase === "up-to-date" && (
            <p className="py-2 leading-relaxed text-neutral-600 dark:text-neutral-300">
              Mac Sweep{" "}
              <span className="font-mac-mono font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
                v{currentVersion}
              </span>{" "}
              is currently the newest version available.
            </p>
          )}

          {updatePhase === "available" && availableUpdate && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.08] bg-black/[0.02] px-3 py-2 dark:border-white/[0.09] dark:bg-white/[0.03]">
                <div className="flex items-center gap-2 font-mac-mono text-[12px] tabular-nums">
                  <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-neutral-700 dark:bg-white/[0.1] dark:text-neutral-300">
                    v{currentVersion}
                  </span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-neutral-400"
                    aria-hidden="true"
                  />
                  <span className="rounded-full border border-blue-500/25 bg-blue-500/12 px-2 py-0.5 font-semibold text-blue-700 dark:border-blue-400/30 dark:bg-blue-400/15 dark:text-blue-300">
                    v{availableUpdate.version}
                  </span>
                </div>
                {formattedDate && (
                  <span className="shrink-0 text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">
                    {formattedDate}
                  </span>
                )}
              </div>

              {availableUpdate.body && availableUpdate.body.trim().length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Release Notes
                  </div>
                  <div className="mac-scroll max-h-52 overflow-y-auto whitespace-pre-wrap rounded-xl border border-black/[0.08] bg-black/[0.02] p-3 text-[12px] leading-relaxed text-neutral-700 dark:border-white/[0.09] dark:bg-white/[0.03] dark:text-neutral-300">
                    {availableUpdate.body.trim()}
                  </div>
                </div>
              )}
            </div>
          )}

          {updatePhase === "downloading" && (
            <div className="space-y-2.5 py-2">
              <div className="flex items-center justify-between text-[12px] text-neutral-700 dark:text-neutral-300">
                <span>
                  {availableUpdate
                    ? `Downloading Mac Sweep v${availableUpdate.version}…`
                    : "Downloading update package…"}
                </span>
                {updateProgress.percent !== null && (
                  <span className="font-mac-mono font-semibold tabular-nums">
                    {updateProgress.percent}%
                  </span>
                )}
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.1]">
                {updateProgress.percent !== null ? (
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-150 ease-out dark:bg-blue-500"
                    style={{ width: `${updateProgress.percent}%` }}
                  />
                ) : (
                  <div className="h-full w-2/3 animate-pulse rounded-full bg-blue-500/80" />
                )}
              </div>
              <div className="text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">
                {updateProgress.totalBytes
                  ? `${formatBytes(updateProgress.downloadedBytes)} / ${formatBytes(updateProgress.totalBytes)}`
                  : `${formatBytes(updateProgress.downloadedBytes)} downloaded`}
              </div>
            </div>
          )}

          {updatePhase === "ready" && (
            <div className="space-y-1.5 py-2 leading-relaxed text-neutral-600 dark:text-neutral-300">
              <p>
                {availableUpdate ? (
                  <>
                    Mac Sweep{" "}
                    <span className="font-mac-mono font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
                      v{availableUpdate.version}
                    </span>{" "}
                    has been verified and installed.
                  </>
                ) : (
                  "The update has been verified and installed."
                )}
              </p>
              <p className="text-neutral-500 dark:text-neutral-400">
                Restart Mac Sweep now to start using the new version.
              </p>
            </div>
          )}

          {updatePhase === "error" && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/25 bg-red-500/[0.08] p-3 text-[12px] leading-relaxed text-red-900 dark:border-red-400/25 dark:bg-red-500/[0.12] dark:text-red-100"
            >
              {updateError ??
                "An unexpected error occurred while updating Mac Sweep."}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-black/[0.07] bg-black/[0.02] px-5 py-3 dark:border-white/[0.08] dark:bg-white/[0.02]">
          {updatePhase === "checking" && (
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex h-8 items-center justify-center rounded-lg border border-black/[0.1] bg-white px-3.5 text-[12.5px] font-medium text-neutral-700 transition-colors hover:bg-black/[0.04] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.1]"
            >
              Close
            </button>
          )}

          {updatePhase === "up-to-date" && (
            <>
              <button
                type="button"
                onClick={() => void checkForUpdates({ silent: false })}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12.5px] font-medium text-neutral-700 transition-colors hover:bg-black/[0.04] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.1]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Check Again</span>
              </button>
              <button
                type="button"
                autoFocus
                onClick={handleClose}
                className="inline-flex h-8 items-center justify-center rounded-lg bg-blue-600 px-4 text-[12.5px] font-medium text-white shadow-xs transition-colors hover:bg-blue-700 active:bg-blue-800 dark:bg-blue-500 dark:hover:bg-blue-400"
              >
                Close
              </button>
            </>
          )}

          {updatePhase === "available" && (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex h-8 items-center justify-center rounded-lg border border-black/[0.1] bg-white px-3.5 text-[12.5px] font-medium text-neutral-700 transition-colors hover:bg-black/[0.04] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.1]"
              >
                Later
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => void installAvailableUpdate()}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 text-[12.5px] font-medium text-white shadow-xs transition-colors hover:bg-blue-700 active:bg-blue-800 dark:bg-blue-500 dark:hover:bg-blue-400"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download &amp; Install</span>
              </button>
            </>
          )}

          {updatePhase === "downloading" && (
            <button
              type="button"
              disabled
              className="inline-flex h-8 cursor-not-allowed items-center justify-center gap-1.5 rounded-lg bg-blue-600/70 px-4 text-[12.5px] font-medium text-white"
            >
              <RefreshCw
                className="h-3.5 w-3.5 animate-spin"
                aria-hidden="true"
              />
              <span>Installing…</span>
            </button>
          )}

          {updatePhase === "ready" && (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex h-8 items-center justify-center rounded-lg border border-black/[0.1] bg-white px-3.5 text-[12.5px] font-medium text-neutral-700 transition-colors hover:bg-black/[0.04] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.1]"
              >
                Restart Later
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => void relaunchToApplyUpdate()}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-[12.5px] font-medium text-white shadow-xs transition-colors hover:bg-emerald-700 active:bg-emerald-800 dark:bg-emerald-500 dark:hover:bg-emerald-400"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restart Now</span>
              </button>
            </>
          )}

          {updatePhase === "error" && (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex h-8 items-center justify-center rounded-lg border border-black/[0.1] bg-white px-3.5 text-[12.5px] font-medium text-neutral-700 transition-colors hover:bg-black/[0.04] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.1]"
              >
                Close
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => void checkForUpdates({ silent: false })}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 text-[12.5px] font-medium text-white shadow-xs transition-colors hover:bg-blue-700 active:bg-blue-800 dark:bg-blue-500 dark:hover:bg-blue-400"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Try Again</span>
              </button>
            </>
          )}

          {updatePhase === "idle" && (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex h-8 items-center justify-center rounded-lg border border-black/[0.1] bg-white px-3.5 text-[12.5px] font-medium text-neutral-700 transition-colors hover:bg-black/[0.04] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.1]"
              >
                Close
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => void checkForUpdates({ silent: false })}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 text-[12.5px] font-medium text-white shadow-xs transition-colors hover:bg-blue-700 active:bg-blue-800 dark:bg-blue-500 dark:hover:bg-blue-400"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Check for Updates</span>
              </button>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
