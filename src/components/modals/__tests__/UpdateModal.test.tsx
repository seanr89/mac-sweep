import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChangelogEntry } from "../../../lib/changelog";
import { useSweepStore } from "../../../store/useSweepStore";
import { TitleBar } from "../../layout/TitleBar";
import { AboutModal } from "../AboutModal";
import { UpdateModal } from "../UpdateModal";

vi.mock("@tauri-apps/api/app", () => ({
  getVersion: vi.fn(async () => "0.2.0"),
}));

vi.mock("@tauri-apps/plugin-opener", () => ({
  openUrl: vi.fn(async () => {}),
}));

const SAMPLE_ENTRIES: ChangelogEntry[] = [
  {
    version: "0.2.0",
    date: "2026-12-01",
    url: "https://github.com/seanr89/mac-sweep/releases/tag/v0.2.0",
    sections: [
      {
        title: "Features",
        items: ["Current release entry"],
      },
    ],
  },
];

afterEach(() => {
  cleanup();
  useSweepStore.getState().resetStore();
  vi.restoreAllMocks();
});

describe("UpdateModal", () => {
  it("renders checking state", () => {
    useSweepStore.setState({ updatePhase: "checking", updateModalOpen: true });

    render(<UpdateModal open onClose={vi.fn()} />);

    expect(
      screen.getByRole("heading", { name: /Checking for Updates/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Contacting GitHub Releases/i),
    ).toBeInTheDocument();
  });

  it("renders up-to-date state with Check Again action", () => {
    const checkSpy = vi
      .spyOn(useSweepStore.getState(), "checkForUpdates")
      .mockResolvedValue();
    useSweepStore.setState({ updatePhase: "up-to-date", updateModalOpen: true });

    render(<UpdateModal open onClose={vi.fn()} />);

    expect(
      screen.getByRole("heading", { name: /You're Up to Date/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Check Again/i }));
    expect(checkSpy).toHaveBeenCalledWith({ silent: false });
  });

  it("renders available update details and triggers Download & Install", () => {
    const installSpy = vi
      .spyOn(useSweepStore.getState(), "installAvailableUpdate")
      .mockResolvedValue();
    useSweepStore.setState({
      updatePhase: "available",
      updateModalOpen: true,
      availableUpdate: {
        version: "0.3.0",
        currentVersion: "0.2.0",
        date: "2026-12-31T00:00:00Z",
        body: "Signed Apple Silicon release notes.",
      },
    });

    render(<UpdateModal open onClose={vi.fn()} />);

    expect(
      screen.getByRole("heading", { name: /Update Available/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("v0.2.0")).toBeInTheDocument();
    expect(screen.getByText("v0.3.0")).toBeInTheDocument();
    expect(
      screen.getByText("Signed Apple Silicon release notes."),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Download & Install/i }),
    );
    expect(installSpy).toHaveBeenCalledTimes(1);
  });

  it("locks close button and backdrop click while downloading", () => {
    const onClose = vi.fn();
    useSweepStore.setState({
      updatePhase: "downloading",
      updateModalOpen: true,
      availableUpdate: {
        version: "0.3.0",
        currentVersion: "0.2.0",
      },
      updateProgress: {
        downloadedBytes: 512_000,
        totalBytes: 1_024_000,
        percent: 50,
      },
    });

    render(<UpdateModal open onClose={onClose} />);

    expect(screen.getByText("50%")).toBeInTheDocument();
    const closeBtn = screen.getByRole("button", {
      name: /Close Updates dialog/i,
    });
    expect(closeBtn).toBeDisabled();
    fireEvent.click(closeBtn);

    const dialog = document.querySelector("dialog");
    expect(dialog).not.toBeNull();
    fireEvent.click(dialog!);
    fireEvent(dialog!, new Event("cancel", { cancelable: true }));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("renders ready state with Restart Now and Restart Later actions", () => {
    const onClose = vi.fn();
    const relaunchSpy = vi
      .spyOn(useSweepStore.getState(), "relaunchToApplyUpdate")
      .mockResolvedValue();
    useSweepStore.setState({
      updatePhase: "ready",
      updateModalOpen: true,
      availableUpdate: {
        version: "0.3.0",
        currentVersion: "0.2.0",
      },
    });

    render(<UpdateModal open onClose={onClose} />);

    expect(
      screen.getByRole("heading", { name: /Update Ready to Install/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Restart Now/i }));
    expect(relaunchSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Restart Later/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders error state and allows retrying update check", () => {
    const checkSpy = vi
      .spyOn(useSweepStore.getState(), "checkForUpdates")
      .mockResolvedValue();
    useSweepStore.setState({
      updatePhase: "error",
      updateModalOpen: true,
      updateError: "Unable to reach GitHub Releases.",
    });

    render(<UpdateModal open onClose={vi.fn()} />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to reach GitHub Releases.",
    );

    fireEvent.click(screen.getByRole("button", { name: /Try Again/i }));
    expect(checkSpy).toHaveBeenCalledWith({ silent: false });
  });
});

describe("AboutModal & TitleBar update entry points", () => {
  it("closes AboutModal and triggers callback when clicking Check for Updates", () => {
    const onClose = vi.fn();
    const onCheckForUpdates = vi.fn();

    render(
      <AboutModal
        open
        onClose={onClose}
        version="0.2.0"
        entries={SAMPLE_ENTRIES}
        onCheckForUpdates={onCheckForUpdates}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Check for Updates/i }),
    );

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onCheckForUpdates).toHaveBeenCalledTimes(1);
  });

  it("shows Update pill in TitleBar for available and ready states and opens UpdateModal", () => {
    useSweepStore.setState({
      updatePhase: "available",
      availableUpdate: {
        version: "0.3.0",
        currentVersion: "0.2.0",
      },
    });

    const { rerender } = render(<TitleBar />);
    const updatePill = screen.getByRole("button", { name: /Update v0\.3\.0/i });
    fireEvent.click(updatePill);
    expect(useSweepStore.getState().updateModalOpen).toBe(true);

    useSweepStore.setState({
      updatePhase: "ready",
      updateModalOpen: false,
    });
    rerender(<TitleBar />);

    const restartPill = screen.getByRole("button", {
      name: /Restart to Update/i,
    });
    fireEvent.click(restartPill);
    expect(useSweepStore.getState().updateModalOpen).toBe(true);
  });
});
