# Changelog

All notable changes to Tavre are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [4.4.1] - 2026-12-09

### Changed & Fixed

- Updated the synthetic showcase dataset and Web Store visuals with everyday mainstream sites (`5-sync-customization.png` highlighting Appearance wallpapers and self-hosted WebDAV sync).
- Rewrote trilingual Chrome Web Store listing overviews (`docs/store-listing.md`) for concise, history-free onboarding.
- Made the top Dual-Capsule Island geometry check in `tests/e2e/workspace.spec.js` sample both capsules in the same frame after layout settles.
- Centered the Canvas stage on wide monitors (`>= 1200px`) with full-viewport aligned grid lines, and clamped the centered Search bar vertically so it never collides with lower rows on `1080p` / 4K displays.
- Aligned Canvas fallback monogram letters with the Dock (`title || domain`) and enabled `favicon.im` colorful icons by default in the standalone static Web Demo (`build:demo`) while keeping Chrome extension installs on offline **Default Icons**.
- Updated repository metadata, security advisory links, and the Settings → About feedback link to `fomoxx/tavre`.

## [4.4.0] - 2026-12-07

### Changed & Added

- **Rebrand to Tavre**: Updated product identity, Chrome Web Store trilingual `_locales/{en,zh_CN,ja}/messages.json` titles & descriptions (`default_locale: 'en'`), release packaging (`releases/tavre-4.4.0.zip`), and documentation.
- **Live Desk (`tabs` awareness)**:
  - **Strict Live Presence**: Canvas tiles, Dock icons, and Search results show a subtle green Live Dot when their exact normalized URL (`normalizeStrictTabUrl`, never colliding subpaths or distinct queries/SPA hash routes) is open; clicking focuses that open tab instead of creating duplicates (`Cmd/Ctrl + Click` opens a new tab).
  - **Top-Center Dual-Capsule Dynamic Island**: Paired the workspace switcher and Open Tabs pill at top-center (`42px` matched pill height, FLIP spring rebalancing, rolling count / duplicate chip transitions, pulsing indicators, refreshed 24×24 folder-import icon, and origin-anchored Dynamic Island popover). Supports interactive filtering, dragging open tabs to Canvas, one-click **Close duplicates**, and **Sweep into workspace** (with optional tab closing to free memory).
  - **Staging Workspaces, Contextual Bar & Smart Resume**: Swept workspaces preserve `isStaging` metadata without polluting Chrome bookmark folders, remain WebDAV-syncable, surface a contextual floating pill bar under Search (**Open unopened** / **Keep workspace**), and expose **Open unopened links** / **Promote to regular workspace** in the workspace menu. Standalone temporary tiles can be saved to Chrome bookmarks from the tile menu, keep a grayed-out disabled `Edit` menu entry with a Liquid Glass hover explanation, and preserve DOM persistence across workspace switches (`createBookmarkIndex` + persistent `WorkspaceBoard`).
- **Unified Command Bar**: Centered Search now indexes live open tabs, workspaces, standalone workspace links (with cross-workspace Locate), and bookmarks (with folder-path tokens and dependency-free local `Intl.Collator` Chinese pinyin / English word initial matching), plus `>` command execution (`sweep`, `dedupe`, `sync`, `theme`, `translate`, `library`, `import-folder`, `settings`).

## [4.3.0] - 2026-12-03

### Added

- **Default Icons monogram mode (now default)**: Added a third favicon provider option (`Default Icons`) that renders clean circular letter monograms purely offline with zero external network requests. Users can switch to Google Favicon or `favicon.im` at any time.
- **Discoverable Bookmark Folder → Workspace import**:
  - Dedicated folder-import trigger in the top workspace switcher (`FolderImportDialog.vue`), workspace tab menu, blank-canvas context menu, Bookmark Library landing banner, and inline folder row actions.
  - Imports up to 48 unique HTTP(S) bookmarks into a dedicated workspace while avoiding Search's reserved cells and disambiguating duplicate names.
- **Dual-mode wallpaper presets & local upload**: Five curated light/dark ambient presets (Default, Fjord, Dune, Sage, Prism) plus local image upload stored in IndexedDB (`tavre-wallpapers`) with blur and dim sliders.
- **OpenAI-compatible translation**: Configure any custom OpenAI Chat Completions endpoint (`baseUrl`, model name, optional API key) and editable system prompt (`{{sourceLang}}`, `{{targetLang}}`).
- **Local JSON backup with secret toggle**: Export and import workspaces and settings (`tavre-backup` v1), with translation API keys excluded by default and an explicit opt-in switch to include plaintext translation API keys. WebDAV credentials are never exported.
- **Static web demo (`npm run build:demo`)**: Deployable standalone web build backed by synthetic demo fixtures and `localStorage`, plus GitHub Pages deployment workflow.

### Improved & Hardened

- **WebDAV bidirectional sync**: Per-device files in `tavre-sync/device-<id>.json`, causal version vectors, atomic workspace LWW, deletion tombstones, conflict history capped cleanly at 20 entries (`MAX_CONFLICT_HISTORY`), and race-free manual trigger coalescing during in-flight background syncs.
- **Modular settings UI**: Organized settings into 7 focused sidebar tabs (`General`, `Appearance`, `Widgets`, `Translate`, `WebDAV Sync`, `Backup`, `About`) via `AppearanceSettings.vue`, `WallpaperSettings.vue`, `LocalBackupCard.vue`, and `WebDavSyncSettings.vue`.
- **Custom glass UI controls**: Replaced all remaining native `<select>` dropdowns in Bookmark Library and Widget configuration with `GlassSelect` and hid Bookmark Library scrollbars cleanly while keeping full scrolling.
- **Minimal MV3 permissions**: Removed all static `host_permissions`; retained `storage`, `bookmarks`, `alarms`, and per-origin `optional_host_permissions` (`["https://*/*", "http://*/*"]`).
- **Pre-open-source cleanup**: Removed residual legacy references and scratch files, tightened Web Demo guards on Chrome bookmark mutations, added `format:check`, Prettier ignore rules, community templates, `SECURITY.md`, bilingual `README.zh-CN.md`, and expanded `docs/webdav-sync.md`.
