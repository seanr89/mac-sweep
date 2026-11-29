# Changelog

All notable changes to Mac Sweep will be documented in this file.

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
