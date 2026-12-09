# Tavre

**English** · [简体中文](README.zh-CN.md)

**A spatial browser workspace for your Chrome / Chromium New Tab.**

Arrange bookmarks and built-in widgets on a liquid-glass Canvas, switch workspaces cleanly, search with the keyboard, launch from the Dock or Bookmark Library, and sync across devices via WebDAV — local-first, no Tavre account, and zero external network requests out of the box.

[Chrome Web Store](https://chromewebstore.google.com/detail/lfnjampjcgghgpapnlpigogekklmdmpg) · [Live Web Demo](https://fomoxx.github.io/tavre/) · [Changelog](CHANGELOG.md)

![Tavre workspace preview](docs/screenshots/workspace.png)

## Why Tavre

- **Account-free WebDAV sync**: Sync workspaces, pinned bookmarks, preferences, widgets, translation services, and theme directly to your own WebDAV server (`tavre-sync/`) with causal conflict history and deletion tombstones.
- **One canonical layout, any screen**: Continuous scaling (`100%` down to `80%`) adapts across both width and height before deriving a temporary single-screen packed layout, without ever overwriting your saved coordinates.
- **Zero-network privacy default**: Ships with **Default Icons** (local circular letter monograms), curated CSS wallpapers, zero static `host_permissions`, and no telemetry.
- **Liquid Glass craft**: Unified translucent surfaces (`src/newtab/style/glass.less`), optional Chromium backdrop rim refraction, `prefers-reduced-motion` / `prefers-reduced-transparency` / `prefers-contrast: more` support, and trilingual UI (EN · 中文 · 日本語).

> Target runtime: **Chrome / Chromium Manifest V3** browsers (`chrome.bookmarks`, `chrome.tabs`, `chrome.storage.local` with `TRUSTED_CONTEXTS`, `chrome.alarms`, `optional_host_permissions`).

## Install and develop

- **Install from Chrome Web Store (recommended)**: [Get Tavre on the Chrome Web Store](https://chromewebstore.google.com/detail/lfnjampjcgghgpapnlpigogekklmdmpg)
- **Try in your browser**: [Open the Live Web Demo](https://fomoxx.github.io/tavre/) (synthetic bookmarks and workspaces, `localStorage`-backed)

To develop or build from source, use Node 20.19+ (Node 22 recommended) and npm:

```sh
npm install
npm run dev
```

Open `http://localhost:5173/newtab.html` to explore the interactive demo with synthetic bookmarks and workspaces (`localStorage`-backed).

- **Load as a Chrome / Chromium extension**:

  ```sh
  npm run build
  ```

  Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `build/`.

- **Build static web demo**:

  ```sh
  npm run build:demo
  ```

  Creates a standalone static bundle in `dist-demo/` (also deployed via `.github/workflows/deploy-demo.yml`).

## Core features

### Canvas, Dock & Live Tabs (A Living Browser Desk)

- **Live Presence**: Canvas tiles and bottom Dock icons show a subtle green Live Dot when their exact normalized URL (`normalizeStrictTabUrl` — never matching subpaths or different queries) is already open in a browser window. Clicking switches to that existing tab instead of spawning duplicates (`Cmd/Ctrl + Click` forces a new tab).
- **Open Tabs Island, Deduplicate & Sweep**: The top-center Dual-Capsule Dynamic Island pairs workspaces with a live tabs pill that counts open tabs and flags duplicates (`· N dup`). Expand it to switch, close, pin, or drag open tabs onto the Canvas, close duplicate tabs in one click, or **Sweep into workspace** (collecting open window tabs into a WebDAV-syncable staging workspace without polluting Chrome bookmark folders, optionally closing them to free RAM).
- **Contextual Staging Bar & Smart Resume**: Swept staging workspaces display a floating contextual bar below Search for 1-click **Open unopened** (automatically skipping tabs already open) or **Keep workspace** promotion, plus workspace right-click access; standalone temporary links can be saved directly to Chrome bookmarks from their tile menu.
- **Unified Command Bar**: Centered Search searches open tabs (switch on Enter), workspaces, standalone temporary workspace links (with cross-workspace **Locate**), and bookmarks (with folder path & local Chinese pinyin/word initial matching), or type `>` to run built-in actions (`> sweep`, `> dedupe`, `> sync`, `> theme`, etc.).
- Bookmarks can sit as `1×1` icon tiles or `2×1` wide cards; built-in widgets use `2×1` or `2×2` spans.
- The bottom Dock adapts smoothly to narrow viewports with zero horizontal scrollbars; extra pinned items live in a `+N` overflow popover.

### Built-in widgets

Add widgets from **Settings → Widgets** onto the canonical grid and right-click to configure or resize:

- **World Time**: Live clock for any city worldwide with automatic DST, instant offline catalog, and optional Open-Meteo Geocoding search.
- **Timestamp**: Live 10-digit (s) or 13-digit (ms) Unix clock with one-click copy and `2×2` bidirectional converter.
- **Countdown**: Timezone-aware wall-clock countdown with once / daily / weekly / monthly / yearly schedules.

### Discoverable folder-to-workspace import

Convert any bookmark folder (up to 48 unique HTTP/HTTPS links, respecting reserved Search cells) into its own Canvas workspace from multiple surfaces:

- Click the folder-import button beside `+` in the top workspace switcher (`FolderImportDialog`).
- Right-click any workspace tab or blank area of the Canvas → **Import as workspace**.
- Open **All Bookmarks** (Bookmark Library) and use the top import bar, folder landing banner, or inline `Import` button on any folder row.

### Wallpapers & Default Icons

- **Wallpapers**: In **Settings → Appearance**, choose one of five dual-mode ambient presets (Default, Fjord, Dune, Sage, Prism) or upload a local image stored privately in IndexedDB (`tavre-wallpapers`), with blur (`0–24px`) and dim (`0–50%`) sliders. No remote wallpaper URLs are used.
- **Favicon providers**: Defaults to **Default Icons** (offline letter monograms). Optionally switch to **Google Favicon** or **favicon.im** in **Settings → General** (loaded directly from the chosen provider, and cached locally in IndexedDB `tavre-favicons` when origin permission is granted; skipped for `localhost`, `.local`, and private IPs).

### Translation

Configure any OpenAI-compatible Chat Completions endpoint (`baseUrl`, model name, optional API key, and an editable system prompt with `{{sourceLang}}` and `{{targetLang}}`) in **Settings → Translate**. Open the translator anytime from the Dock.

### Local JSON backup

Export or import workspaces and settings in **Settings → Backup** (`tavre-backup` v1):

- Uses the `WEBDAV_SYNC_KEYS` allowlist; **WebDAV credentials (`webdavConfig` / `webdavSyncState`) are never exported or imported**.
- Translation API keys are **excluded by default** (safe for sharing configs). An explicit opt-in toggle (**Include translation API keys**) lets you include plaintext translation keys when creating a personal full backup.

### Keyboard shortcuts

- `/` or `s`: Focus Search
- `↑` / `↓` + `Enter`: Navigate and open search results
- `?`: Open Settings
- `Ctrl/Cmd + ← / →`: Switch workspaces
- `Esc`: Clear search or close the active menu, dialog, or drawer

## Privacy, WebDAV sync & external requests

Tavre collects zero analytics and creates no accounts. Local data stays in `chrome.storage.local` (`TRUSTED_CONTEXTS`), plus IndexedDB (`tavre-wallpapers`, `tavre-favicons`).

### External network requests

| Feature                   | Destination                                | When it runs                                         | Data sent                                                                             |
| ------------------------- | ------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Fresh install default** | **None**                                   | Out of the box                                       | Zero external requests (Default Icons monogram mode + local CSS presets)              |
| External Favicon Provider | `www.google.com` / `favicon.im`            | Only if switched away from **Default Icons**         | Bookmark origin / hostname (skipped for `localhost`, `.local`, private IPs)           |
| World Time online search  | `geocoding-api.open-meteo.com`             | Only when typing ≥ 2 chars in World Time city search | Search query string & UI language                                                     |
| WebDAV Sync               | User-configured WebDAV host                | Only when configured (manual test/sync or Auto Sync) | Per-device plaintext JSON in `tavre-sync/device-<id>.json` (excluding `webdavConfig`) |
| Translation               | User-configured OpenAI-compatible endpoint | Only when clicking Translate or Test Connection      | Selected text, target languages, system prompt, and configured API key                |

> **Web Demo vs. Extension Default**: Fresh Chrome extension installs default to offline **Default Icons** with zero external requests. The standalone static Web Demo (`npm run build:demo`) defaults to `favicon.im` so showcase icons render in color out of the box (changeable in **Settings → General**).

> **WebDAV Plaintext Notice**: Your WebDAV login credentials (`host`, `username`, `password`) never leave your device in sync files, **but** synced JSON payloads written to your WebDAV server are **plaintext JSON** and **include configured translation API keys** (`translationConfig`) for seamless multi-device use. Use an HTTPS WebDAV server you control and trust.

Extension permissions are `storage`, `bookmarks`, `alarms`, and `tabs` (used strictly locally for live open-tab awareness, duplicate cleanup, sweeping, and resuming tabs), with zero install-time `host_permissions` (`optional_host_permissions: ["https://*/*", "http://*/*"]` requested per origin only through user gestures).

## Verify and package

```sh
npm run format:check
npm run lint
npm test
npm run build
npm run build:demo
npm run test:e2e
npm run zip
```

Release archives are written to `releases/tavre-<version>.zip`. See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [CHANGELOG.md](CHANGELOG.md), [docs/canvas-workspace-plan.md](docs/canvas-workspace-plan.md), and [docs/webdav-sync.md](docs/webdav-sync.md).

Licensed under the [MIT License](LICENSE).
