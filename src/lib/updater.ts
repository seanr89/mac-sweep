import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { isTauriRuntime } from "./ipc/client";

export type UpdatePhase =
  | "idle"
  | "checking"
  | "up-to-date"
  | "available"
  | "downloading"
  | "ready"
  | "error";

export interface AvailableUpdateInfo {
  version: string;
  currentVersion: string;
  date?: string;
  body?: string;
}

export interface UpdateDownloadProgress {
  downloadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
}

const DESKTOP_ONLY_ERROR =
  "In-app updates are only available in the macOS desktop app.";

let pendingUpdate: Update | null = null;

export function formatUpdateError(err: unknown): string {
  const raw =
    err instanceof Error ? err.message : String(err ?? "Unknown error");
  const lower = raw.toLowerCase();

  if (
    lower.includes("pubkey") ||
    lower.includes("public key") ||
    lower.includes("missing updater") ||
    lower.includes("invalid base64") ||
    (lower.includes("empty") && lower.includes("key"))
  ) {
    return "Auto-updates are not configured for this build (missing updater public key).";
  }

  if (
    lower.includes("signature") ||
    lower.includes("minisign") ||
    lower.includes("invalid sig") ||
    lower.includes("verification failed")
  ) {
    return "Update verification failed: the downloaded archive signature did not match the trusted public key.";
  }

  if (
    lower.includes("404") ||
    lower.includes("not found") ||
    lower.includes("latest.json")
  ) {
    return "No published update manifest (latest.json) was found on GitHub Releases.";
  }

  if (
    lower.includes("403") ||
    lower.includes("429") ||
    lower.includes("rate limit")
  ) {
    return "GitHub rate limit reached while checking for updates. Please try again later.";
  }

  if (
    lower.includes("network") ||
    lower.includes("offline") ||
    lower.includes("dns") ||
    lower.includes("failed to send") ||
    lower.includes("connection") ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("error sending request")
  ) {
    return "Unable to reach GitHub Releases. Check your internet connection and try again.";
  }

  return raw;
}

export async function clearPendingUpdate(): Promise<void> {
  if (!pendingUpdate) return;
  const previous = pendingUpdate;
  pendingUpdate = null;
  try {
    await previous.close();
  } catch {
    // Ignore close errors for already-released updater resources.
  }
}

export async function checkForAppUpdate(): Promise<AvailableUpdateInfo | null> {
  if (!isTauriRuntime()) {
    throw new Error(DESKTOP_ONLY_ERROR);
  }

  await clearPendingUpdate();

  const update = await check();
  if (!update) {
    return null;
  }

  pendingUpdate = update;
  return {
    version: update.version,
    currentVersion: update.currentVersion,
    date: update.date,
    body: update.body,
  };
}

export async function downloadAndInstallAppUpdate(
  onProgress: (progress: UpdateDownloadProgress) => void,
): Promise<void> {
  if (!pendingUpdate) {
    throw new Error(
      "No pending update is available to install. Please check for updates again.",
    );
  }

  const update = pendingUpdate;
  let downloadedBytes = 0;
  let totalBytes: number | null = null;

  try {
    await update.downloadAndInstall((event) => {
      if (event.event === "Started") {
        downloadedBytes = 0;
        totalBytes = event.data.contentLength ?? null;
        onProgress({
          downloadedBytes,
          totalBytes,
          percent: totalBytes && totalBytes > 0 ? 0 : null,
        });
      } else if (event.event === "Progress") {
        downloadedBytes += event.data.chunkLength;
        const percent =
          totalBytes && totalBytes > 0
            ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
            : null;
        onProgress({ downloadedBytes, totalBytes, percent });
      } else if (event.event === "Finished") {
        onProgress({
          downloadedBytes,
          totalBytes,
          percent: 100,
        });
      }
    });
  } finally {
    pendingUpdate = null;
    try {
      await update.close();
    } catch {
      // Ignore close errors after installation attempt.
    }
  }
}

export async function relaunchApp(): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error(DESKTOP_ONLY_ERROR);
  }
  await relaunch();
}
