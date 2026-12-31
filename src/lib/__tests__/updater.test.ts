import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type DownloadEvent =
  | { event: "Started"; data: { contentLength?: number } }
  | { event: "Progress"; data: { chunkLength: number } }
  | { event: "Finished" };

const mockCheck = vi.fn();
const mockRelaunch = vi.fn(async () => {});

vi.mock("@tauri-apps/plugin-updater", () => ({
  check: () => mockCheck(),
}));

vi.mock("@tauri-apps/plugin-process", () => ({
  relaunch: () => mockRelaunch(),
}));

import {
  checkForAppUpdate,
  clearPendingUpdate,
  downloadAndInstallAppUpdate,
  formatUpdateError,
  relaunchApp,
  type UpdateDownloadProgress,
} from "../updater";

function enableTauriRuntime() {
  (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
}

function disableTauriRuntime() {
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
}

describe("updater helpers", () => {
  beforeEach(() => {
    mockCheck.mockReset();
    mockRelaunch.mockReset();
    mockRelaunch.mockResolvedValue(undefined);
    enableTauriRuntime();
  });

  afterEach(async () => {
    await clearPendingUpdate();
    disableTauriRuntime();
  });

  it("formats common updater errors into clear user-facing messages", () => {
    expect(formatUpdateError(new Error("Missing updater pubkey"))).toContain(
      "missing updater public key",
    );
    expect(formatUpdateError(new Error("invalid base64 key"))).toContain(
      "missing updater public key",
    );
    expect(
      formatUpdateError(new Error("minisign verification failed")),
    ).toContain("signature did not match");
    expect(formatUpdateError(new Error("HTTP 404 latest.json"))).toContain(
      "latest.json",
    );
    expect(formatUpdateError(new Error("429 rate limit exceeded"))).toContain(
      "rate limit",
    );
    expect(
      formatUpdateError(new Error("error sending request: connection reset")),
    ).toContain("Unable to reach GitHub Releases");
    expect(formatUpdateError(new Error("Something unexpected"))).toBe(
      "Something unexpected",
    );
  });

  it("rejects checkForAppUpdate and relaunchApp outside Tauri runtime", async () => {
    disableTauriRuntime();

    await expect(checkForAppUpdate()).rejects.toThrow(
      "In-app updates are only available in the macOS desktop app.",
    );
    await expect(relaunchApp()).rejects.toThrow(
      "In-app updates are only available in the macOS desktop app.",
    );
    expect(mockCheck).not.toHaveBeenCalled();
    expect(mockRelaunch).not.toHaveBeenCalled();
  });

  it("returns null when already up to date", async () => {
    mockCheck.mockResolvedValueOnce(null);

    const result = await checkForAppUpdate();
    expect(result).toBeNull();
    expect(mockCheck).toHaveBeenCalledTimes(1);
  });

  it("downloads, tracks progress, installs, and closes pending updates", async () => {
    const closeMock = vi.fn(async () => {});
    const downloadAndInstallMock = vi.fn(
      async (onEvent: (event: DownloadEvent) => void) => {
        onEvent({ event: "Started", data: { contentLength: 1000 } });
        onEvent({ event: "Progress", data: { chunkLength: 400 } });
        onEvent({ event: "Progress", data: { chunkLength: 600 } });
        onEvent({ event: "Finished" });
      },
    );

    mockCheck.mockResolvedValueOnce({
      version: "0.3.0",
      currentVersion: "0.2.0",
      date: "2026-12-31T00:00:00Z",
      body: "Added macOS release DMG pipeline.",
      downloadAndInstall: downloadAndInstallMock,
      close: closeMock,
    });

    const info = await checkForAppUpdate();
    expect(info).toEqual({
      version: "0.3.0",
      currentVersion: "0.2.0",
      date: "2026-12-31T00:00:00Z",
      body: "Added macOS release DMG pipeline.",
    });

    const progressUpdates: UpdateDownloadProgress[] = [];
    await downloadAndInstallAppUpdate((progress) => {
      progressUpdates.push(progress);
    });

    expect(downloadAndInstallMock).toHaveBeenCalledTimes(1);
    expect(closeMock).toHaveBeenCalledTimes(1);
    expect(progressUpdates).toEqual([
      { downloadedBytes: 0, totalBytes: 1000, percent: 0 },
      { downloadedBytes: 400, totalBytes: 1000, percent: 40 },
      { downloadedBytes: 1000, totalBytes: 1000, percent: 100 },
      { downloadedBytes: 1000, totalBytes: 1000, percent: 100 },
    ]);

    await expect(downloadAndInstallAppUpdate(() => {})).rejects.toThrow(
      "No pending update is available to install",
    );
  });

  it("closes an older pending update before storing a newly checked update", async () => {
    const firstClose = vi.fn(async () => {});
    const secondClose = vi.fn(async () => {});

    mockCheck
      .mockResolvedValueOnce({
        version: "0.3.0",
        currentVersion: "0.2.0",
        close: firstClose,
      })
      .mockResolvedValueOnce({
        version: "0.3.1",
        currentVersion: "0.2.0",
        close: secondClose,
      });

    await checkForAppUpdate();
    expect(firstClose).not.toHaveBeenCalled();

    const second = await checkForAppUpdate();
    expect(firstClose).toHaveBeenCalledTimes(1);
    expect(second?.version).toBe("0.3.1");

    await clearPendingUpdate();
    expect(secondClose).toHaveBeenCalledTimes(1);
  });

  it("delegates relaunchApp to @tauri-apps/plugin-process", async () => {
    await relaunchApp();
    expect(mockRelaunch).toHaveBeenCalledTimes(1);
  });
});
