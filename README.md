# Tavre

**English** · [简体中文](README.zh-CN.md)

**A spatial browser workspace for your Chrome / Chromium New Tab.**

Arrange bookmarks and built-in widgets on a liquid-glass Canvas, switch workspaces cleanly, search with the keyboard, launch from the Dock or Bookmark Library, and sync across devices via WebDAV — local-first, no Tavre account, and zero external network requests out of the box.

[Chrome Web Store](https://chromewebstore.google.com/detail/lfnjampjcgghgpapnlpigogekklmdmpg) · [Live Web Demo](https://fomoxx.github.io/tavre/) · [Changelog](CHANGELOG.md)

![Tavre workspace preview](docs/screenshots/workspace.png)

## Why Tavre

- **Account-free WebDAV sync**: Sync workspaces, pinned bookmarks, preferences, widgets, translation services, and theme directly to your own WebDAV server (`tavre-sync/`) with causal conflict history and deletion tombstones.
- **One canonical layout, any screen**: Continuous scaling (`100%` down to `80%`) adapts across both width and height before deriving a temporary single-screen packed layout, without ever overwriting your saved coordinates.
- **Zero-network privacy default**: Ships with **Default Icons** (bundled icons or letter monograms), local wallpapers, zero static `host_permissions`, and no telemetry.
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

Run `node scripts/standalone.mjs` to create `releases/tavre.html`, a self-contained demo you can open offline. Browser bookmarks, real tabs and WebDAV require the extension.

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
- **Reorder cards** by dragging one onto another. Neighbors shift in reading order. Cards in separate groups exchange places. Press Esc to cancel or Ctrl/Cmd+Z to undo the whole move.
- **Move across workspaces** by dragging a Canvas tile or widget onto a workspace name. Hover to preview the destination. Drag from Search or the Dock to copy a link.
- **Organize a batch** with the tab counter or `> organize`. Drag down the selection circles and reverse to trim the range. Click a group count to collect a site or folder. Choose a workspace or press its number to place up to 48 items. Duplicates stay at the source. The last 20 transfers or tile moves can be undone in this tab with Ctrl/Cmd+Z.
- **Send from Search** with Alt+Enter and a workspace number. Drag a tile or Dock shortcut onto **+** to start a space. Use Alt+1–9 to switch from the desktop, drag the workspace names to reorder them, or use Shift+arrows on a focused name.
- **File a bookmark** by dragging it onto a library folder. Undo restores the original position. In Settings, search by an option name to jump to its section.
- **Open Tabs Island, Deduplicate & Sweep**: The top-center Dual-Capsule Dynamic Island pairs workspaces with a live tabs pill that counts open tabs and flags duplicates (`· N dup`). Expand it to switch, close, pin, or drag open tabs onto the Canvas, close duplicate tabs in one click, or **Sweep into workspace** (collecting open window tabs into a WebDAV-syncable staging workspace without polluting Chrome bookmark folders, optionally closing them to free RAM).
- Sweep saves up to 48 distinct pages per workspace, subject to available space. Overflow stays open. Tavre checks tab identity again after saving and skips tabs that changed pages or windows or became pinned.
- **Contextual Staging Bar & Smart Resume**: Swept staging workspaces display a floating contextual bar below Search for 1-click **Open unopened** (automatically skipping tabs already open) or **Keep workspace** promotion, plus workspace right-click access; standalone temporary links can be saved directly to Chrome bookmarks from their tile menu.
- **Unified Command Bar**: Centered Search searches open tabs (switch on Enter), workspaces, standalone temporary workspace links (with cross-workspace **Locate**), and bookmarks (with folder path & local Chinese pinyin/word initial matching), or type `>` to run built-in actions (`> sweep`, `> dedupe`, `> sync`, `> theme`, etc.).
- Each desktop bookmark uses a fixed `2×1` card with a title and domain. Built-in widgets use `2×1` or `2×2` spans.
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

- **Settings → Appearance → New tab elements** includes a live preview and independent switches for the Tavre logo, wallpaper button, and action bar. WebDAV syncs these preferences and wallpaper selection. The Dock has its own switch in **Settings → General**.
- When updating from 4.4 or earlier, populated desks without a wallpaper preference use Mist.
- **Orbital dawn** is the default for new installations. Click **Explore Earth** or type `>earth` in Search. With Orbital dawn, you can also double-click empty desktop space. Drag to rotate, scroll or pinch to zoom, click a city or press `/` to find one, and press Esc to return.
- Star a starting city, then pick another to see their great-circle route and approximate distance. Scrub up to 12 hours in either direction on the timeline. Gold ticks mark daylight. Click the time offset to return to the present. Previewing another time leaves your clock and focus session untouched. WebDAV syncs the starting city and wallpaper preferences.
- The globe calculates the Sun’s position from the device clock without using location services. Clouds, terrain and city lights come from [bundled historical observations](public/orbit/CREDITS.txt). The desktop updates daylight every minute. English frames Europe including Ukraine, Chinese frames China, and Japanese frames Japan. The explorer starts in Berlin, Shanghai, or Tokyo respectively unless you star another city. WebGL 2 loads only when you enter the explorer. City search and time comparison also work without 3D graphics.
- Use the bottom-right quiet view button to hide the workspace, then press Esc to return. Use the bottom right to mix soundscapes or start a focus session. Playback and running timers stay on this device.
- Choose **Orbital dawn** or **Mist** in **Settings → Appearance**. Former workspace landscapes now display Orbital dawn. Other retired presets and local photos display Mist. Existing photos remain in local storage.
- **Favicon providers**: Defaults to **Default Icons** (bundled icons or offline letter monograms). Optionally switch to **Google Favicon** or **favicon.im** in **Settings → General** (loaded directly from the chosen provider, and cached locally in IndexedDB `tavre-favicons` when origin permission is granted; skipped for `localhost`, `.local`, and private IPs).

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
| **Fresh install default** | **None**                                   | Out of the box                                       | Zero external requests (bundled icons, monograms and local wallpapers)                |
| External Favicon Provider | `www.google.com` / `favicon.im`            | Only if switched away from **Default Icons**         | Bookmark origin / hostname (skipped for `localhost`, `.local`, private IPs)           |
| World Time online search  | `geocoding-api.open-meteo.com`             | Only when typing ≥ 2 chars in World Time city search | Search query string & UI language                                                     |
| WebDAV Sync               | User-configured WebDAV host                | Only when configured (manual test/sync or Auto Sync) | Per-device plaintext JSON in `tavre-sync/device-<id>.json` (excluding `webdavConfig`) |
| Translation               | User-configured OpenAI-compatible endpoint | Only when clicking Translate or Test Connection      | Selected text, target languages, system prompt, and configured API key                |

> Both the extension and the static web demo (`npm run build:demo`) use offline **Default Icons** on first launch. You can change the provider in **Settings → General**.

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
