# Changelog

All notable changes to Mac Sweep will be documented in this file.

## [0.4.0] - 2027-01-02

### Features
- add pnpm workspace configuration for esbuild builds (c5e60c0)

## [0.3.0] - 2026-12-31

### Features
- **release**: add macOS DMG release pipeline, auto-tagging, and in-app updater (3a42098)

## [0.2.0](https://github.com/seanr89/mac-sweep/compare/v0.1.1...v0.2.0) (2026-12-01)


### Features

* **build:** add make update workflow for installed Mac Sweep.app ([59a0dd1](https://github.com/seanr89/mac-sweep/commit/59a0dd1069a449b969a14de944fdad5bf6bef6aa))
* **build:** add make update workflow for installed Mac Sweep.app ([2080070](https://github.com/seanr89/mac-sweep/commit/2080070f756640383fd2aa93100da6ed36709a29))

## [0.1.1](https://github.com/seanr89/mac-sweep/compare/v0.1.0...v0.1.1) (2026-11-29)


### Bug Fixes

* **release:** harden release-please automation and polish AboutModal ([3107c8f](https://github.com/seanr89/mac-sweep/commit/3107c8f24e4bffc07d787a43c20faaf162758a72))
* **release:** harden release-please automation and polish AboutModal ([8a38570](https://github.com/seanr89/mac-sweep/commit/8a385709fe2bb28fcb0c7b311e9e8bb9e79ff209))

## [0.1.0](https://github.com/seanr89/mac-sweep/releases/tag/v0.1.0) (2026-11-24)

### Features

* Parallel APFS filesystem scanner with physical block sizing, firmlink exclusions, hard-link deduplication, and Full Disk Access detection
* Interactive 60fps HTML5 Canvas Squarified Treemap and Zoomable Sunburst visualizations
* Virtualized directory explorer and Developer Artifact cleanup presets
* Safe Finder Trash deletion workflow with `ProtectedPathGuard` and instant arena updates
* Automated release versioning, bundled in-app changelog, and About screen

### Bug Fixes

* **cleanup:** use `NSFileManager.trashItemAtURL` and handle iCloud dataless trash failures
