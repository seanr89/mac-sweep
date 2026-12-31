# mac-sweep

Native macOS disk-space visualization and safe cleanup desktop application built with Tauri v2, Rust (2021 Edition), React 19, TypeScript, Tailwind CSS v4, and 60fps HTML5 Canvas (`d3-hierarchy`).

## Download & Install (macOS Release DMG)

Pre-built **Apple Silicon (`aarch64` / M1–M4) macOS `.dmg`** installers are produced by the [Desktop Release Build](.github/workflows/release.yml) GitHub Actions workflow:

- **From GitHub Releases (recommended):** Open the latest release on the repository's **Releases** page and download `Mac Sweep_<version>_aarch64.dmg` (and optionally its `.sha256` checksum).
- **From GitHub Actions artifacts (manual / pre-release builds):** Run **Desktop Release Build** via `workflow_dispatch` and download the `Mac-Sweep-macOS-arm64-DMG` workflow artifact.

> **Note:** Only Apple Silicon (`aarch64-apple-darwin`) `.dmg` builds are built and stored by CI. Intel macOS, Linux, and Windows builds are disabled.

### Installing or Updating on Another Mac

1. Download `Mac Sweep_<version>_aarch64.dmg` (and optionally verify it):
   ```bash
   shasum -a 256 -c "Mac Sweep_"*.dmg.sha256
   ```
2. Open the `.dmg` and drag **Mac Sweep.app** into **Applications** (choose **Replace** when updating an existing installation).
3. **Full Disk Access:** For complete APFS disk analysis (including `~/Library/Safari`, `~/Library/Mail`, and protected caches), grant **Mac Sweep** access in **System Settings → Privacy & Security → Full Disk Access** (or click the in-app banner).
4. **Unsigned build note:** Until Apple code-signing and notarization secrets are configured in the repository, macOS Gatekeeper may block the first launch. Right-click **Mac Sweep.app** → **Open**, or clear the quarantine attribute:
   ```bash
   xattr -cr "/Applications/Mac Sweep.app"
   ```

> **Maintainer note (code signing & notarization):** `.github/workflows/release.yml` automatically uses the following optional GitHub Actions secrets when present and falls back to unsigned builds when omitted: `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, and `APPLE_TEAM_ID`.

## In-App Auto-Updates

Mac Sweep integrates Tauri v2's `tauri-plugin-updater` and `tauri-plugin-process` plugins to check for, verify, download, install, and relaunch new Apple Silicon releases directly from GitHub Releases (`latest.json`).

### For End Users

- Mac Sweep performs a non-blocking update check on startup. When a newer signed release is available, an **Update** pill appears in the title bar.
- You can check manually at any time via **Mac Sweep → Check for Updates…** in the menu bar or **About (info icon) → Check for Updates**.
- Updates display the target version, release notes, and download progress before prompting to **Restart Now** (or **Restart Later**).

### Maintainer Setup (Updater Signing Keys)

1. Generate a Tauri updater Ed25519 signing keypair locally (keep the private key out of git):
   ```bash
   pnpm tauri signer generate -w ~/.tauri/mac-sweep.key
   ```
2. Copy the entire contents of `~/.tauri/mac-sweep.key.pub` into `src-tauri/tauri.conf.json` under `plugins.updater.pubkey`.
3. Add the following GitHub Actions repository secrets (**Settings → Secrets and variables → Actions**):
   - `TAURI_SIGNING_PRIVATE_KEY`: contents of `~/.tauri/mac-sweep.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: password chosen when generating the key (if any)

Once `TAURI_SIGNING_PRIVATE_KEY` is configured, `.github/workflows/release.yml` automatically generates signed updater artifacts (`.app.tar.gz` + `.sig`) and uploads `latest.json` alongside the Apple Silicon `.dmg` to each GitHub Release. When the secret is absent, CI still builds and publishes the `.dmg` with `createUpdaterArtifacts` disabled.

Local release builds (`make release`, `make install`, `make update`) also automatically disable updater artifact signing when `TAURI_SIGNING_PRIVATE_KEY` is not set in your shell.

## Automated Versioning & Release Tagging

Merging Conventional Commits into `main` triggers [Automated Versioning & Changelog](.github/workflows/version.yml):

1. Runs `scripts/bump-version.mjs` to detect the next SemVer version (`BREAKING CHANGE` / `!` → major, `feat` → minor, otherwise patch), update `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, and `src-tauri/Cargo.lock`, and prepend the release notes to `CHANGELOG.md`.
2. Commits the release bump with `chore(release): vX.Y.Z [skip ci]`, creates and pushes the annotated tag `vX.Y.Z`, and invokes [Desktop Release Build](.github/workflows/release.yml) to build and publish the Apple Silicon `.dmg` release.
3. You can also trigger `.github/workflows/version.yml` manually via `workflow_dispatch` with an explicit `bump` (`auto`, `patch`, `minor`, `major`) or `version` override, or preview locally:
   ```bash
   pnpm run version:bump -- --dry-run
   ```

## Local macOS Installation & Updating

- **Initial install** (defaults to `~/Applications`, or pass `INSTALL_DIR=/Applications`):
  ```bash
  make install
  ```
- **Update an existing local installation** (rebuilds a fresh release bundle, auto-detects an existing `Mac Sweep.app` in `~/Applications` or `/Applications` unless `INSTALL_DIR` is specified, safely swaps the bundle, and prints previous and updated versions from `Info.plist`):
  ```bash
  make update
  ```
- **Update and relaunch** automatically after replacing the bundle:
  ```bash
  RELAUNCH=1 make update
  ```

## Quick Start (`Makefile`)

```bash
make deps          # Install frontend dependencies via pnpm
make dev           # Launch Mac Sweep in Tauri hot-reload dev mode
make build         # Build production frontend + debug Tauri binary
make release       # Build optimized macOS .app bundle into ./release/
make release-dmg   # Build both .app bundle and .dmg installer into ./release/
make run           # Run the staged executable directly from ./release/Mac Sweep.app/Contents/MacOS/mac-sweep
make run-app       # Open the staged ./release/Mac Sweep.app bundle via macOS LaunchServices
make install       # Copy staged Mac Sweep.app to ~/Applications (override with INSTALL_DIR=/Applications)
make update        # Rebuild Mac Sweep.app and safely replace an existing installation (RELAUNCH=1 to relaunch)
make check         # Run cargo fmt, cargo clippy -D warnings, and pnpm tsc --noEmit
make test          # Run Rust, Vitest, and script test suites
make clean         # Remove dist/, release/, and src-tauri/target/
```

Override the staged output location, target Applications folder, or relaunch behavior at any time:

```bash
make release RELEASE_DIR=./build/release
make run RELEASE_DIR=./build/release
make update INSTALL_DIR=/Applications
RELAUNCH=1 make update
```
