# Contributing to Tavre

Thank you for your interest in contributing to Tavre! Please read [the development standard](docs/canvas-workspace-plan.md) before changing product behavior so the Canvas-only architecture and minimal-permission guarantees remain intact.

## Setup and local workflow

Use Node 20.19+ (Node 22 recommended) and npm:

```sh
npm ci
npm run dev
npm run format:check
npm run lint
npm test
npx playwright install chromium
npm run build
npm run build:demo
npm run test:e2e
npm run zip
```

- `npm run dev` serves the isolated static preview with synthetic public bookmarks and demo workspaces (`src/newtab/bookmarks/demo.js`).
- `npm run build` outputs the Chromium Manifest V3 extension package to `build/`. Load `build/` via `chrome://extensions` → **Developer mode** → **Load unpacked** to test browser APIs (`chrome.bookmarks`, background WebDAV sync, optional host permissions).
- `npm run build:demo` builds the static web demo into `dist-demo/`.
- Development assets go to `.dev-build/` so `vite` never overwrites `build/`.

## Module boundaries

- **Workspace identity and state**: `src/newtab/workspace/workspace.js`, `useWorkspaces.js`.
- **Geometry and pointer inversion**: `src/newtab/workspace/layout.js` (derived scaled/packed coordinates are never persisted).
- **Schema normalization & folder/backup import-export**: `src/newtab/workspace/migration.js`, `importExport.js`, `FolderImportDialog.vue`.
- **Search, library & bookmark references**: `src/newtab/bookmarks/`.
- **Bottom Dock**: `src/newtab/dock/`.
- **Built-in widgets**: `src/newtab/widgets/` (stored inside canonical `workspaces[].items` with `kind: 'widget'`, default `2×1` `wide` or optional `2×2` `large`, synced via WebDAV `workspaces`).
- **Settings UI**: `src/newtab/settings/` (`GeneralSettings.vue`, `WallpaperSettings.vue`, `LocalBackupCard.vue`, `WebDavSyncSettings.vue`, `TranslationSettings.vue`, `WidgetsSettings.vue`, `AboutTab.vue`).
- **Storage, WebDAV sync & reconciliation**: `src/newtab/sync/` (`storage.js`, `policy.js`, `protocol.js`, `service.js`, `webdav.js`, `presentation.js`, `SyncStatus.vue`). Production mutations and sync alarms run in `src/background/index.js`; see [docs/webdav-sync.md](docs/webdav-sync.md).
- **Shared UI material, favicons & native glass controls**: `src/newtab/style/glass.less`, `shared/glassLens.js`, `shared/glassPointer.js`, `shared/glassTint.js`, `shared/wallpaper.js`, `shared/favicon.js`, `shared/BookmarkIcon.vue`, and `Glass*.vue`.

## Pull request guidelines

- Maintain English (`en`), Chinese (`zh`), and Japanese (`ja`) locale parity in `src/newtab/locales/index.js` for every user-facing string.
- Respect `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast: more`, and avoid horizontal scrolling on desktop or mobile viewports (tested at 360px / 390px).
- Never pair `:global(...)` with descendant selectors inside scoped Vue `<style>` blocks (enforced by `tests/glass.test.js`).
- Add deterministic unit or Playwright tests for geometry, sync, widgets, settings, or permission flows.
- Never commit API keys, WebDAV credentials, personal bookmark exports, browser profiles, `build/`, `dist-demo/`, or `releases/`.
